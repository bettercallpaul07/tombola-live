import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const game = runInNewContext(
  readFileSync('web/app.js','utf8')+'\n;({allocation, total, players, transfers, fresh})',
  {
    document:{querySelector:()=>({})},
    URLSearchParams, location:{hash:''},
    localStorage:{getItem:()=>null,setItem:()=>{}},
  },
)
test('Ripartizione e saldi con premi condivisi e cartellone variabile',()=>{
 const games=[]
 for(let i=0;i<6;i++) {
   const g=game.fresh()
   g.names=['A','B','C','D','E','F']
   g.board=i
   g.cards=[1,2,1,2,1,2]
   g.cards[i]=0
   g.amounts=game.allocation(g)
   g.wins=[[0,1,2],[1,2],[2,4,0],[4],[i]]
   assert.equal(g.amounts.reduce((x,y)=>x+y),game.total(g))
   games.push(g)
 }
 const players=game.players(games)
 const payments=game.transfers(games)
 assert.equal(players.reduce((n,p)=>n+p.won-p.paid,0),0)
 for(const p of players){
   let balance=p.won-p.paid
   for(const t of payments){
     if(t.from===p.name)balance+=t.amount
     if(t.to===p.name)balance-=t.amount
   }
   assert.equal(balance,0)
 }
})
