import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { Script } from 'node:vm'
const require = createRequire(import.meta.url)
const files = [require.resolve('qrcode-generator'), 'web/app.js', 'web/live.js']
const script = (await Promise.all(files.map((f) => readFile(f, 'utf8')))).join(
  '\n;\n',
)
new Script(script)
const html = await readFile('web/index.html', 'utf8')
await mkdir('public', { recursive: true })
await Promise.all([
  writeFile('public/index.html', html),
  writeFile('public/app.js', script),
])
