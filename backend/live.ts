import { z } from 'zod'
const id = z.string().uuid()
const limit = 90
const index = z
  .number()
  .int()
  .min(0)
  .max(limit - 1)
const price = z.number().int().min(0).max(999999)

const game = z
  .object({
    names: z.array(z.string().max(24)).min(2).max(limit),
    cards: z.array(z.number().int().min(0).max(99)).min(2).max(limit),
    board: z
      .number()
      .int()
      .min(-1)
      .max(limit - 1),
    cardPrice: price.optional(),
    boardPrice: price.optional(),
    host: index.optional(),
    custom: z.boolean().optional(),
    active: z.boolean(),
    wins: z
      .array(
        z
          .array(index)
          .max(limit)
          .refine((a) => a.length === new Set(a).size),
      )
      .length(5),
    amounts: z
      .array(z.number().int().min(0).max(9000000000))
      .length(5)
      .nullable(),
    date: z.string().max(60).optional(),
    session: z.number().int().positive().optional(),
  })
  .refine((g) => {
    const n = g.names.length
    if (
      g.cards.length !== n ||
      g.board >= n ||
      (g.host ?? 0) >= n ||
      g.wins.some((w) => w.some((i) => i >= n))
    )
      return false
    if (!g.active) return true
    const total =
      (g.cardPrice ?? 100) * g.cards.reduce((a, b) => a + b, 0) +
      (g.board >= 0 ? (g.boardPrice ?? 600) : 0)
    return g.amounts !== null && g.amounts.reduce((a, b) => a + b, 0) === total
  })
const state = z.object({
  game,
  past: z.array(game).max(350),
  session: z.number().int().min(1).max(10000),
})
const query = z.object({
  room: id,
  version: z.number().int().min(-1),
  op: z.enum(['view', 'open', 'save', 'close', 'manage']),
  secret: id.optional(),
  data: state.optional(),
})
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  })
async function digest(key: string) {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(key),
  )
  return Array.from(new Uint8Array(buf), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
type Table = z.infer<typeof state>
function current(table: Table) {
  return {
    ...table,
    past: table.past.filter((g) => (g.session ?? 1) === table.session),
  }
}
export async function live(req: Request, db: D1Database) {
  if (
    req.method !== 'POST' ||
    !req.headers.get('content-type')?.startsWith('application/json')
  )
    return reply({}, 405)
  if (Number(req.headers.get('content-length')) > 256000) return reply({}, 413)
  const body = await req.text()
  if (body.length > 256000) return reply({}, 413)
  let payload
  try {
    payload = query.parse(JSON.parse(body))
  } catch {
    return reply({ error: 'invalid' }, 400)
  }
  const { room, op, version, secret, data } = payload
  const now = Date.now()
  if (op === 'view') {
    const row = await db
      .prepare(
        'SELECT version, CASE WHEN version > ? THEN state ELSE NULL END AS state FROM live_tables WHERE room = ? AND changed > ?',
      )
      .bind(version, room, now - 7 * 86400000)
      .first<{ version: number; state: string | null }>()
    if (!row) return reply({}, 404)
    return reply({
      version: row.version,
      data: row.state ? current(JSON.parse(row.state)) : undefined,
    })
  }
  if (!secret || room === secret) return reply({}, 403)
  const owner = await digest(secret)
  if (op === 'manage') {
    const row = await db
      .prepare(
        'SELECT version,state FROM live_tables WHERE room=? AND owner=? AND changed>?',
      )
      .bind(room, owner, now - 7 * 86400000)
      .first<{ version: number; state: string }>()
    if (!row) return reply({}, 403)
    return reply({
      version: row.version,
      data: row.version > version ? JSON.parse(row.state) : undefined,
    })
  }
  if (op === 'close') {
    const result = await db
      .prepare('DELETE FROM live_tables WHERE room=? AND owner=?')
      .bind(room, owner)
      .run()
    return reply({}, result.meta.changes ? 200 : 403)
  }
  if (!data) return reply({}, 400)
  // Retain closed sessions server-side. Only the manager can retrieve them.
  const active = current(data)
  let json = JSON.stringify(active)
  if (op === 'save') {
    const prior = await db
      .prepare('SELECT version,state FROM live_tables WHERE room=? AND owner=?')
      .bind(room, owner)
      .first<{ version: number; state: string }>()
    if (!prior) return reply({}, 403)
    const saved: Table = JSON.parse(prior.state)
    if (saved.session > active.session)
      return reply({ version: prior.version }, 409)
    const history = saved.past.filter((g) => (g.session ?? 1) < active.session)
    json = JSON.stringify({ ...active, past: [...active.past, ...history] })
  }
  if (op === 'open') {
    await db.batch([
      db
        .prepare(
          'DELETE FROM live_tables WHERE room IN (SELECT room FROM live_tables WHERE changed < ? LIMIT 50)',
        )
        .bind(now - 7 * 86400000),
      db
        .prepare(
          'INSERT OR IGNORE INTO live_tables(room,owner,version,changed,state) VALUES(?,?,1,?,?)',
        )
        .bind(room, owner, now, json),
    ])
  } else {
    const result = await db
      .prepare(
        'UPDATE live_tables SET state=?,version=version+1,changed=? WHERE room=? AND owner=? AND version=?',
      )
      .bind(json, now, room, owner, version)
      .run()
    if (result.meta.changes) return reply({ version: version + 1 })
  }
  const row = await db
    .prepare('SELECT version,state FROM live_tables WHERE room=? AND owner=?')
    .bind(room, owner)
    .first<{ version: number; state: string }>()
  if (!row) return reply({}, 403)
  if (op === 'save' && row.state !== json)
    return reply({ version: row.version }, 409)
  return reply({ version: row.version, data: JSON.parse(row.state) })
}
