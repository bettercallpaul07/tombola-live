// Fixed server-side origin only. Never forward cookies, user headers or query strings.
const headers = {
  'Cache-Control': 'private, no-store',
  'Content-Type': 'application/json',
}
const error = (status) => Response.json({ error: status }, { status, headers })
export default {
  async fetch(req) {
    if (req.method !== 'POST') return error(405)
    if (!req.headers.get('content-type')?.startsWith('application/json'))
      return error(415)
    if (Number(req.headers.get('content-length')) > 256000) return error(413)
    let origin
    try {
      origin = new URL(process.env.LIVE_ORIGIN)
      if (
        origin.protocol !== 'https:' ||
        origin.username ||
        origin.password ||
        origin.hostname === new URL(req.url).hostname
      )
        return error(503)
    } catch {
      return error(503)
    }
    const payload = await req.arrayBuffer()
    if (payload.byteLength > 256000) return error(413)
    try {
      const response = await fetch(new URL('/api/live', origin), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        redirect: 'error',
        signal: AbortSignal.timeout(7500),
      })
      if (!response.headers.get('content-type')?.includes('application/json'))
        return error(502)
      return new Response(response.body, { status: response.status, headers })
    } catch {
      return error(502)
    }
  },
}
