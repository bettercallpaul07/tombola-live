import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { live } from '../backend/live.ts'
import gateway from '../api/live.js'
const sql = new DatabaseSync(':memory:')
sql.exec(readFileSync('backend/schema.sql', 'utf8'))
const db = {
  prepare(s) {
    const stmt = sql.prepare(s)
    return {
      bind(...params) {
        return {
          first: () => stmt.get(...params),
          run: () => ({ meta: stmt.run(...params) }),
        }
      },
    }
  },
  batch: (a) => a.map((x) => x.run()),
}
const room = crypto.randomUUID(),
  secret = crypto.randomUUID()
const post = (body) =>
  new Request('https://frontend.test/api/live', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
const call = async (op, version, data, code = 200, token = secret) => {
  const r = await live(
    post({
      op,
      room,
      secret: op === 'view' ? undefined : token,
      version,
      data,
    }),
    db,
  )
  assert.equal(r.status, code)
  return r.json()
}
const game = {
  names: ['A', 'B', 'C', 'D', 'E', 'F'],
  cards: [0, 1, 1, 1, 1, 1],
  board: 0,
  active: false,
  wins: [[], [], [], [], []],
  amounts: null,
}
const past = [
  {
    ...game,
    session: 1,
    active: true,
    amounts: [50, 100, 200, 300, 450],
    wins: [[0], [1], [2, 4], [3], [5]],
  },
]
const first = { game, past, session: 1 },
  clean = { game, past: [], session: 2 }
test('Diretta, permessi, conflitti, archivio e chiusura', async () => {
  assert.equal((await call('open', -1, first)).version, 1)
  assert.deepEqual((await call('view', -1)).data, first)
  await call('manage', -1, undefined, 403, crypto.randomUUID())
  await call('save', 1, clean, 403, crypto.randomUUID())
  await call('save', 1, clean)
  await call('save', 1, first, 409)
  assert.deepEqual((await call('manage', -1)).data.past, past)
  assert.deepEqual((await call('view', -1)).data, clean)
  await call('save', 2, {
    ...clean,
    game: { ...game, active: true, amounts: past[0].amounts },
  })
  assert.deepEqual((await call('manage', -1)).data.past, past)
  assert.deepEqual((await call('view', -1)).data.past, [])
  await call('close', 3)
  await call('view', -1, undefined, 404)
})
test('Il gateway inoltra solo al backend configurato', async (t) => {
  const old = process.env.LIVE_ORIGIN
  process.env.LIVE_ORIGIN = 'https://backend.test'
  t.after(() => {
    if (old === undefined) delete process.env.LIVE_ORIGIN
    else process.env.LIVE_ORIGIN = old
  })
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(String(url), 'https://backend.test/api/live')
    assert.deepEqual(Object.keys(init.headers), ['Content-Type'])
    return live(new Request(url, init), db)
  })
  assert.equal(
    (await gateway.fetch(post({ op: 'view', room, version: -1 }))).status,
    404,
  )
  const r = await gateway.fetch(
    post({ op: 'open', room, version: -1, secret, data: first }),
  )
  assert.equal(r.status, 200)
  assert.deepEqual((await r.json()).data, first)
  assert.equal(
    (await gateway.fetch(new Request('https://frontend.test'))).status,
    405,
  )
})
test('Tavolo personalizzato, nessun accesso in scrittura dal link pubblico', async () => {
  const room = crypto.randomUUID(),
    secret = crypto.randomUUID()
  const send = async (op, data, key = secret) =>
    live(
      post({
        room,
        secret: op === 'view' ? undefined : key,
        version: op === 'view' ? -1 : 1,
        op,
        data,
      }),
      db,
    )
  const g = {
    ...game,
    names: ['A', 'B', 'C'],
    cards: [0, 1, 2],
    cardPrice: 47,
    boardPrice: 411,
    host: 2,
    amounts: [0, 50, 100, 150, 252],
    active: true,
    custom: true,
    wins: [[], [1], [1], [0], [2]],
  }
  const data = { ...clean, game: g }
  assert.equal((await send('open', data)).status, 200)
  assert.deepEqual((await (await send('view')).json()).data, data)
  assert.equal((await send('save', data, crypto.randomUUID())).status, 403)
  for (const patch of [
    { board: 3 },
    { cardPrice: 48 },
    { host: 3 },
    { cardPrice: -1 },
    { cards: [1, 2] },
    { wins: [[3], [], [], [], []] },
  ])
    assert.equal(
      (await send('save', { ...data, game: { ...g, ...patch } })).status,
      400,
    )
})
