import { live } from './live'
export default {
  async fetch(request: Request, env: { DB: D1Database }) {
    if (new URL(request.url).pathname !== '/api/live')
      return Response.json({}, { status: 404 })
    return live(request, env.DB)
  },
}
