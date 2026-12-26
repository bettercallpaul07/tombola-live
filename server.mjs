import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import api from './api/live.js'
const files = new Map([
  ['/', 'text/html'],
  ['/index.html', 'text/html'],
  ['/app.js', 'text/javascript'],
])
const port = Number(process.env.PORT || 3000)
createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname
    if (path === '/api/live') {
      const response = await api.fetch(
        new Request('http://localhost/api/live', {
          method: req.method,
          headers: req.headers,
          ...(req.method === 'POST'
            ? { body: Readable.toWeb(req), duplex: 'half' }
            : {}),
        }),
      )
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(new Uint8Array(await response.arrayBuffer()))
    } else if (files.has(path)) {
      const content = await readFile(
        path === '/app.js' ? 'public/app.js' : 'public/index.html',
      )
      res.writeHead(200, {
        'Content-Type': files.get(path) + '; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      res.end(content)
    } else {
      res.writeHead(404)
      res.end()
    }
  } catch {
    res.writeHead(500)
    res.end()
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
