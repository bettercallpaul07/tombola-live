import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const game = runInNewContext(
  readFileSync('web/app.js', 'utf8') +
    '\n;({allocation, total, players, transfers, fresh})',
  {
    document: { querySelector: () => ({}) },
    URLSearchParams,
    location: { hash: '' },
    localStorage: { getItem: () => null, setItem: () => {} },
  },
)
test('Ripartizione e saldi con premi condivisi e cartellone variabile', () => {
  const games = []
  for (let i = 0; i < 6; i++) {
    const g = game.fresh()
    g.names = ['A', 'B', 'C', 'D', 'E', 'F']
    g.board = i
    g.cards = [1, 2, 1, 2, 1, 2]
    g.cards[i] = 0
    g.amounts = game.allocation(g)
    g.wins = [[0, 1, 2], [1, 2], [2, 4, 0], [4], [i]]
    assert.equal(
      g.amounts.reduce((x, y) => x + y),
      game.total(g),
    )
    games.push(g)
  }
  const players = game.players(games)
  const payments = game.transfers(games)
  assert.equal(
    players.reduce((n, p) => n + p.won - p.paid, 0),
    0,
  )
  for (const p of players) {
    let balance = p.won - p.paid
    for (const t of payments) {
      if (t.from === p.name) balance += t.amount
      if (t.to === p.name) balance -= t.amount
    }
    assert.equal(balance, 0)
  }
})
test('Quote in centesimi, prezzi diversi, premi facoltativi e storico', () => {
  for (const n of [2, 3, 7, 12, 90]) {
    for (const price of [0, 1, 7, 47, 50, 100, 277, 999999]) {
      const g = game.fresh()
      g.names = Array.from({ length: n }, (_, i) => 'P' + i)
      g.cards = Array(n).fill(1)
      g.cardPrice = price
      g.boardPrice = 411
      g.board = price ? n - 1 : -1
      g.amounts = game.allocation(g)
      assert.equal(game.total(g), n * price + (price ? 411 : 0))
      assert.equal(
        g.amounts.reduce((x, y) => x + y),
        game.total(g),
      )
      assert.ok(g.amounts.every((x) => Number.isSafeInteger(x) && x >= 0))
      g.wins = [[0, 1], [0], [1], [1], [n - 1]]
      assert.equal(
        game.players([g]).reduce((a, p) => a + p.won - p.paid, 0),
        0,
      )
    }
  }
})
