const $ = (s) => document.querySelector(s),
  page = $('#page'),
  modal = $('#modal'),
  nav = $('#nav')
const symbols = {
  table:
    '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 10h18m-12 0v10m6-10v10M3 15h18"/>',
  history: '<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2"/>',
  board:
    '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7.5 8h.1m4.4 0h.1m4.4 0h.1m-9.1 4h.1m4.4 0h.1m4.4 0h.1m-9.1 4h.1m4.4 0h.1m4.4 0h.1" stroke-width="2.7"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  edit: '<path d="m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/>',
}
const icon = (k) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  symbols[k] +
  '</svg>'
const esc = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;')
    .replaceAll('>', '&gt;')
const euro = (n) =>
  (n / 100).toLocaleString('it-IT', {
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }) + ' €'
const labels = ['Ambo', 'Terno', 'Quaterna', 'Cinquina', 'Tombola']
const sum = (arr) => arr.reduce((a, b) => a + b, 0)
function roster() {
  const names = new URLSearchParams(location.hash.slice(1))
    .get('tavolo')
    ?.split(',')
  return names?.length >= 2 && names.length <= 90
    ? names.map((n) => n.slice(0, 24))
    : Array(6).fill('')
}
const fresh = (names = roster()) => ({
  names,
  cards: names.map((_, i) => (i ? 1 : 0)),
  board: 0,
  cardPrice: 100,
  boardPrice: 600,
  host: 0,
  custom: false,
  active: false,
  wins: labels.map(() => []),
  amounts: null,
})
const params = new URLSearchParams(location.hash.slice(1))
const view = params.get('live')
const adminKey = (id) => 'tombola.admin.' + id
function savedManager() {
  if (!view || (params.get('admin') !== '1' && params.get('io') !== '5'))
    return null
  try {
    const saved = localStorage.getItem(adminKey(view))
    if (saved && saved.startsWith(view + '.')) return saved
    // Reuse a private management link already opened on this browser.
    const prefix = 'tombola.sei.2.' + view + '.'
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k?.startsWith(prefix) || !k.endsWith('.link')) continue
      const entry = JSON.parse(localStorage.getItem(k))
      if (entry?.room === view && entry.secret) return view + '.' + entry.secret
    }
  } catch {}
  return null
}
const manage = params.get('gestione') || savedManager()
const viewer = params.has('live') && !manage
let adminSeat = -1
const key =
  'tombola.sei.2' +
  (manage || view || params.has('risultati')
    ? '.' + (manage || view || 'import')
    : /^[a-f0-9-]{36}$/.test(params.get('nuovo') || '')
      ? '.table.' + params.get('nuovo')
      : '')
let data = { game: fresh(), past: [] },
  historyOpen = false

function warn() {
  $('#warning').innerHTML =
    '<div class="notice">Salvataggio locale non disponibile. Tieni aperta questa pagina.</div>'
}
try {
  if (!viewer) data = JSON.parse(localStorage.getItem(key)) || data
} catch {
  warn()
}
function storeLocal() {
  if (!viewer)
    try {
      localStorage.setItem(key, JSON.stringify(data))
    } catch {
      warn()
    }
}
function save() {
  if (viewer) return
  storeLocal()
  queueSave()
}
const nameOf = (g, i) => g.names[i].trim() || 'Giocatore ' + (i + 1)
const limit = 90
const cardPrice = (g) => g.cardPrice ?? 100
const boardPrice = (g) => g.boardPrice ?? 600
// Older tables highlighted the fifth seat. Permissions always require the secret.
const hostOf = (g) => g.host ?? Math.min(4, g.names.length - 1)
const total = (g) =>
  cardPrice(g) * sum(g.cards) + (g.board >= 0 ? boardPrice(g) : 0)
const cost = (g, i) =>
  cardPrice(g) * g.cards[i] + (g.board === i ? boardPrice(g) : 0)
const enabled = (g, p) => !g.amounts || g.amounts[p] > 0 || !sum(g.amounts)
const nextAward = (g) => g.wins.findIndex((w, p) => enabled(g, p) && !w.length)
function nextTable(g) {
  return {
    ...fresh(),
    names: [...g.names],
    cards: [...g.cards],
    board: g.board,
    cardPrice: cardPrice(g),
    boardPrice: boardPrice(g),
    host: hostOf(g),
    custom: !!g.custom,
    amounts: g.custom && g.amounts ? [...g.amounts] : null,
  }
}
function separateTable() {
  location.href = urlFor('nuovo', crypto.randomUUID())
}
const colors = [
  ['#fbe1d8', '#a53122'],
  ['#e1ede1', '#236443'],
  ['#ffedc5', '#8c570c'],
  ['#e2e8fa', '#445991'],
  ['#ede3f7', '#784f99'],
  ['#f7e0e9', '#a13f66'],
]
function chip(i, label = i + 1) {
  return (
    '<span class="chip" style="--bg:' +
    colors[i % colors.length][0] +
    ';--fg:' +
    colors[i % colors.length][1] +
    '">' +
    label +
    '</span>'
  )
}
const joined = (g, p) => g.wins[p].map((i) => esc(nameOf(g, i))).join(' e ')
function split(g, p, i) {
  const w = g.wins[p],
    j = w.indexOf(i),
    a = g.amounts[p]
  return j < 0 ? 0 : Math.floor(a / w.length) + (j < a % w.length ? 1 : 0)
}
function prizeList(g) {
  return labels
    .map((l, p) =>
      !enabled(g, p)
        ? ''
        : '<div class="line between stack"><div class="grow"><b>' +
          l +
          '</b><small>' +
          g.wins[p]
            .map(
              (i) =>
                esc(nameOf(g, i)) +
                (g.wins[p].length > 1 ? ' · ' + euro(split(g, p, i)) : ''),
            )
            .join('<br>') +
          '</small></div><b>' +
          euro(g.amounts[p]) +
          '</b></div>',
    )
    .join('')
}
function players(games) {
  let scores = new Map()
  for (const g of games)
    g.names.forEach((_, i) => {
      let name = nameOf(g, i),
        k = name.toLowerCase(),
        s = scores.get(k) || { name, paid: 0, won: 0, n: 0 }
      s.paid += cost(g, i)
      g.wins.forEach((w, p) => {
        s.won += split(g, p, i)
        s.n += Number(w.includes(i))
      })
      scores.set(k, s)
    })
  return [...scores.values()].sort((a, b) => b.won - b.paid - (a.won - a.paid))
}
function score(games) {
  return (
    '<div class="panel">' +
    players(games)
      .map(
        (s, i) =>
          '<div class="line row stack">' +
          chip(i % 6, i + 1) +
          '<div class="grow"><b>' +
          esc(s.name) +
          '</b><small>Spesi ' +
          euro(s.paid) +
          ' · Vinti ' +
          euro(s.won) +
          ' · ' +
          s.n +
          (s.n === 1 ? ' premio' : ' premi') +
          '</small></div><b class="amount ' +
          (s.won < s.paid ? 'danger' : '') +
          '">' +
          (s.won > s.paid ? '+' : '') +
          euro(s.won - s.paid) +
          '</b></div>',
      )
      .join('') +
    '</div>'
  )
}
function heading(t, action = '') {
  return '<div class="between heading"><h1>' + t + '</h1>' + action + '</div>'
}
function transfers(games) {
  const people = players(games).map((s) => ({
    name: s.name,
    balance: s.won - s.paid,
  }))
  const credit = people.filter((p) => p.balance > 0),
    debt = people.filter((p) => p.balance < 0).reverse(),
    rows = []
  for (const from of debt)
    for (const to of credit) {
      const amount = Math.min(-from.balance, to.balance)
      if (amount > 0) {
        rows.push({ from: from.name, to: to.name, amount })
        from.balance += amount
        to.balance -= amount
      }
    }
  return rows
}
function settlement(games) {
  const rows = transfers(games)
  return (
    '<div class="panel">' +
    (rows
      .map(
        (r) =>
          '<div class="line between"><span class="grow"><b>' +
          esc(r.from) +
          '</b> dà a <b>' +
          esc(r.to) +
          '</b></span><b class="amount">' +
          euro(r.amount) +
          '</b></div>',
      )
      .join('') || '<p class="line">Siete tutti in pari.</p>') +
    '</div>'
  )
}
data.session ??= 1
let showing = data.session
function switchSession(n) {
  showing = n
  render()
}
function resetOptions() {
  if (viewer || !ready || conflict) return
  const g = data.game,
    hasAwards = g.wins.some((w) => w.length),
    completed = data.past.some((x) => (x.session || 1) === data.session)
  pop(
    'Azzera',
    '<div class="panel">' +
      '<button class="line choice stack" onclick="confirmReset(false)" ' +
      (!hasAwards ? 'disabled' : '') +
      '><span class="grow">Azzera partita<small>Cancella solo i premi assegnati nella partita in corso. Quote e importi restano invariati.</small></span></button>' +
      '<button class="line choice stack" onclick="confirmReset(true)" ' +
      (!g.amounts && !completed ? 'disabled' : '') +
      '><span class="grow">Nuova serata<small>Riparti da zero con gli stessi giocatori e lo stesso link. Le partite concluse restano nello storico di chi amministra il tavolo.</small></span></button></div><button class="cancel-reset" onclick="modal.close()">Annulla</button>',
  )
}
function confirmReset(night) {
  if (viewer || !ready || conflict) return
  const h = data.past.filter((x) => (x.session || 1) === data.session)
  const g = data.game
  const note = night
    ? 'I saldi tornano a zero per tutti. ' +
      (g.amounts ? 'La partita in corso verrà scartata. ' : '') +
      'Le partite concluse restano nello storico amministratore. Il link della diretta resta valido.'
    : 'Rimuovi i vincitori della partita ' +
      (h.length + 1) +
      ' per tutti? Restano il montepremi di ' +
      euro(g.amounts ? sum(g.amounts) : total(g)) +
      ' e i risultati delle partite precedenti.'
  pop(
    night ? 'Iniziare una nuova serata?' : 'Azzerare la partita?',
    '<p class="sub">' +
      note +
      '</p><button class="primary" onclick="applyReset(' +
      night +
      ')">' +
      (night ? 'Conferma nuova serata' : 'Conferma azzeramento') +
      '</button><button class="cancel-reset" onclick="modal.close()">Annulla</button>',
  )
}
function applyReset(night) {
  if (viewer || !ready || conflict || !modal.open) return
  const g = data.game
  if (night) {
    data.game = nextTable(g)
    data.session++
    showing = data.session
  } else {
    g.wins = labels.map(() => [])
  }
  modal.close()
  scope = 'night'
  save()
  go(0)
}
function newSession() {
  confirmReset(true)
}

function recap(h) {
  const g = data.game,
    latest = !viewer && showing === data.session
  const choose =
    !viewer && data.session > 1
      ? '<div class="session-tabs">' +
        Array.from({ length: data.session }, (_, i) => data.session - i)
          .map(
            (n) =>
              '<button class="' +
              (showing === n ? 'chosen' : '') +
              '" onclick="switchSession(' +
              n +
              ')">Serata ' +
              n +
              '</button>',
          )
          .join('') +
        '</div>'
      : ''
  let html = heading('Storico partite') + choose
  if (!h.length)
    return (
      html +
      '<div class="empty panel">' +
      icon('history') +
      '<h2>Nessuna partita conclusa</h2><p class="sub">Qui troverai vincitori e saldi a fine partita.</p><button class="primary" onclick="go(0)">Torna al tavolo</button></div>'
    )
  const pot = sum(h.map(total))
  html +=
    '<div class="hero"><div><div class="kicker">Premi assegnati</div><div class="money">' +
    euro(pot) +
    '</div><div class="meta">' +
    h.length +
    (h.length === 1 ? ' partita conclusa' : ' partite concluse') +
    '</div></div>' +
    $('#art').innerHTML +
    '</div>'
  if (latest)
    html +=
      '<button class="primary" onclick="go(0)">' +
      (g.active || g.wins.some((w) => w.length) ? 'Riprendi' : 'Prepara') +
      ' partita ' +
      (h.length + 1) +
      '</button>'
  html += heading('Saldo della serata') + score(h)
  html +=
    heading('Chi paga chi') +
    '<p class="sub" style="margin:-6px 0 12px">Usate questi importi solo se regolate tutto alla fine. Se avete già raccolto le quote, distribuite dalla cassa gli importi indicati come vinti.</p>' +
    settlement(h)
  html +=
    heading('Vincitori per partita') +
    h
      .map(
        (r, i) =>
          '<details class="panel" ' +
          (i === 0 ? 'open' : '') +
          '><summary>Partita ' +
          (h.length - i) +
          ' · ' +
          euro(total(r)) +
          ' &nbsp; <small>' +
          esc(r.date) +
          '</small></summary>' +
          prizeList(r) +
          '<div class="line sub">' +
          r.cards
            .map(
              (n, j) =>
                esc(nameOf(r, j)) +
                ' · ' +
                euro(cost(r, j)) +
                (r.board === j ? ' (cartellone)' : ''),
            )
            .join('<br>') +
          '</div>' +
          (latest && i === 0 && !g.active && !g.wins.some((w) => w.length)
            ? '<button class="text" onclick="reopen()">Riapri partita</button>'
            : '') +
          '</details>',
      )
      .join('')
  if (latest && !g.active && !g.wins.some((w) => w.length))
    html +=
      '<button class="text" style="margin:18px auto" onclick="newSession()">Inizia una nuova serata</button>'
  return html
}
let scope = 'night',
  favorite = ''
try {
  favorite =
    localStorage.getItem('tombola.favorito.' + (view || manage || 'local')) ||
    ''
} catch {}
function currentSeat() {
  if (!viewer) return -1
  const seat = params.get('io')
  if (seat !== null && /^[1-9]\d?$/.test(seat)) return Number(seat) - 1
  try {
    const saved = localStorage.getItem('tombola.seat.' + view)
    if (saved !== null && /^\d{1,2}$/.test(saved)) return Number(saved)
  } catch {}
  return -1
}
let seat = currentSeat()
function personUrl(id, i) {
  return urlFor('live', id) + '&io=' + (i + 1)
}
function choosePlayer() {
  const g = data.game
  pop(
    'Chi sei?',
    '<p class="sub">Scegli il tuo nome. Questo telefono lo ricorderà per tutta la serata.</p><div class="pick-grid">' +
      g.names
        .map(
          (n, i) =>
            '<button class="choice ' +
            (seat === i ? 'selected' : '') +
            '" onclick="selectSeat(' +
            i +
            ')"><b>' +
            esc(nameOf(g, i)) +
            '</b>' +
            (seat === i ? icon('check') : '') +
            '</button>',
        )
        .join('') +
      '</div><button class="text" style="margin:10px auto 0" onclick="selectSeat(-1)">Segui come spettatore</button>',
  )
}
function selectSeat(i) {
  seat = i
  try {
    localStorage.setItem('tombola.seat.' + view, String(i))
  } catch {}
  history.replaceState(
    null,
    '',
    i < 0 ? urlFor('live', view) : personUrl(view, i),
  )
  modal.close()
  render()
}
function identify() {
  if (!viewer) {
    adminSeat = ready && (room || data.game.active) ? hostOf(data.game) : -1
    if (adminSeat < 0) {
      $('#personal').innerHTML = ''
      return
    }
    seat = adminSeat
  }
  if (seat >= data.game.names.length) seat = -1
  const selected = seat >= 0 ? nameOf(data.game, seat) : ''
  if (selected) favorite = selected
  else favorite = ''
  const games = data.past.filter((x) => (x.session || 1) === data.session)
  if (data.game.active) games.unshift(data.game)
  const player = players(games).find(
    (s) => s.name.toLowerCase() === selected.toLowerCase(),
  )
  const paid = player?.paid || 0,
    won = player?.won || 0,
    net = won - paid
  $('#personal').innerHTML =
    seat < 0
      ? '<button class="identify" onclick="choosePlayer()"><b>Chi sei?</b><span>Scegli il tuo nome</span></button>'
      : '<div class="my-score"><div class="between"><button class="my-name" aria-label="Cambia giocatore" onclick="choosePlayer()">' +
        chip(seat, esc(selected.charAt(0).toUpperCase())) +
        '<span>' +
        esc(selected) +
        '</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div class="my-net"><small>Saldo serata</small><strong class="' +
        (net < 0 ? 'danger' : 'positive') +
        '">' +
        (net > 0 ? '+' : '') +
        euro(net) +
        '</strong></div></div><p>Spesi <b>' +
        euro(paid) +
        '</b> · Vinti <b>' +
        euro(won) +
        '</b></p></div>'
  if (!viewer) {
    const name = $('#personal .my-name')
    name.outerHTML =
      '<div class="my-name">' +
      chip(seat, esc(selected.charAt(0).toUpperCase())) +
      '<span>' +
      esc(selected) +
      '</span><small class="admin-label">Admin</small></div>'
  }
}
function individualLinks() {
  if (!room || viewer) return
  pop(
    'Link personali',
    '<p class="sub">Tocca un nome per copiare il relativo link. Tutti vedono il tavolo, ciascuno con il proprio saldo in alto.</p><div class="panel">' +
      data.game.names
        .map(
          (n, i) =>
            '<button class="line choice" onclick="copyPersonal(' +
            i +
            ')">' +
            chip(i) +
            '<span class="grow">' +
            esc(nameOf(data.game, i)) +
            '</span><small>Copia link</small></button>',
        )
        .join('') +
      '</div><p id="notice" role="status"></p><input hidden id="direct" class="link" readonly onclick="this.select()"><button class="text" onclick="invite()">Torna al QR comune</button>',
  )
}
async function copyPersonal(i) {
  const field = $('#direct')
  field.hidden = false
  field.value = personUrl(room.room, i)
  try {
    await navigator.clipboard.writeText(field.value)
    $('#notice').textContent = 'Link di ' + nameOf(data.game, i) + ' copiato.'
  } catch {
    field.select()
    $('#notice').textContent = 'Copia il link selezionato.'
  }
}

function balanceTable(g, h) {
  const scores = players(scope === 'night' ? [g, ...h] : [g])
  const rows = scores
    .map((s, i) => {
      const net = s.won - s.paid,
        selected = favorite.toLowerCase() === s.name.toLowerCase()
      return (
        '<tr class="' +
        (selected ? 'fav' : '') +
        '"><th scope="row"><button aria-pressed="' +
        selected +
        '" title="Evidenzia la mia riga" onclick="highlight(this)"><span>' +
        esc(s.name) +
        '</span></button></th><td>' +
        euro(s.paid) +
        '</td><td>' +
        euro(s.won) +
        '</td><td class="' +
        (net < 0 ? 'danger' : 'positive') +
        '">' +
        (net > 0 ? '+' : '') +
        euro(net) +
        '</td></tr>'
      )
    })
    .join('')
  return (
    '<div class="between saldi"><h2>Saldi</h2><div class="switch" role="group" aria-label="Periodo dei saldi"><button aria-pressed="' +
    (scope === 'night') +
    '" onclick="period(true)">Serata</button><button aria-pressed="' +
    (scope === 'game') +
    '" onclick="period(false)">Partita</button></div></div><div class="panel"><table class="balances" aria-label="Saldi ' +
    (scope === 'night' ? 'della serata' : 'della partita') +
    '"><thead><tr><th>Giocatore</th><th>Spesi</th><th>Vinti</th><th>Saldo</th></tr></thead><tbody>' +
    rows +
    '</tbody></table></div><p class="hint">' +
    (viewer
      ? seat < 0
        ? 'Tocca il tuo nome per vedere il tuo saldo.'
        : 'Tocca un nome per cambiare giocatore.'
      : favorite
        ? 'Tocca di nuovo il tuo nome per togliere l’evidenziazione.'
        : 'Tocca il tuo nome per evidenziare il tuo saldo.') +
    '</p>'
  )
}
function highlight(el) {
  if (viewer) {
    const pos = data.game.names.findIndex(
      (_, i) =>
        nameOf(data.game, i).toLowerCase() === el.textContent.toLowerCase(),
    )
    if (pos === -1) return choosePlayer()
    return selectSeat(pos)
  }
  favorite = el.getAttribute('aria-pressed') === 'true' ? '' : el.textContent
  try {
    localStorage.setItem(
      'tombola.favorito.' + (view || manage || 'local'),
      favorite,
    )
  } catch {}
  refreshScores()
}
function period(night) {
  scope = night ? 'night' : 'game'
  refreshScores()
}
function refreshScores() {
  const h = data.past.filter((x) => (x.session || 1) === data.session)
  const g = data.game.active ? data.game : h.shift()
  if (g && $('#scores')) $('#scores').innerHTML = balanceTable(g, h)
}
function boardView(g, h, closed = false) {
  const next = nextAward(g)
  const top =
    next < 0 ? 'Partita conclusa' : labels[next] + ' · ' + euro(g.amounts[next])
  const rows = labels
    .map((label, i) => {
      if (!enabled(g, i)) return ''
      const winners = g.wins[i],
        isNext = next === i
      const labelRight = winners.length
        ? winners
            .map(
              (j) =>
                esc(nameOf(g, j)) +
                (winners.length > 1 ? ' (' + euro(split(g, i, j)) + ')' : ''),
            )
            .join('<br>')
        : isNext
          ? viewer
            ? 'In gioco'
            : 'Assegna'
          : viewer
            ? '—'
            : 'Scegli'
      const tag = viewer ? 'div' : 'button'
      return (
        '<' +
        tag +
        ' class="award ' +
        (isNext ? 'current' : winners.length ? 'given' : 'later') +
        '" ' +
        (viewer ? '' : 'onclick="winner(' + i + ')"') +
        '><span class="award-name"><span class="marker">' +
        (winners.length ? icon('check') : isNext ? '●' : '') +
        '</span>' +
        label +
        '</span><span class="recipient">' +
        labelRight +
        '</span><b>' +
        euro(g.amounts[i]) +
        '</b></' +
        tag +
        '>'
      )
    })
    .join('')
  const line = closed
    ? 'Ultima partita'
    : next < 0
      ? 'Tutti i premi assegnati'
      : 'Prossimo premio'
  return (
    '<section class="live-screen"><div class="hero focus"><div><div class="kicker">' +
    line +
    '</div><h1>' +
    top +
    '</h1><p class="meta">Partita ' +
    (h.length + 1) +
    ' · Montepremi ' +
    euro(total(g)) +
    '</p></div>' +
    $('#art').innerHTML +
    '</div>' +
    '<div class="live-columns"><div><div class="panel awards">' +
    rows +
    '</div>' +
    (!viewer && next === -1
      ? '<button class="primary" onclick="finish()">Concludi e salva partita</button>'
      : '') +
    (!viewer
      ? '<div class="between tools"><button class="text" onclick="amounts()">Modifica premi</button><button class="text" onclick="setup()">Tavolo e costi</button></div>'
      : '') +
    '</div><div id="scores">' +
    balanceTable(g, h) +
    '</div></div>' +
    (viewer
      ? closed
        ? '<button class="primary" onclick="go(1)">Vedi chi paga chi</button>'
        : ''
      : '<button class="text" onclick="explain()">Come si calcolano i premi?</button>') +
    (viewer
      ? '<button class="text own" onclick="separateTable()">Crea il tuo tavolo</button>'
      : '') +
    '</section>'
  )
}

function render() {
  identify()
  const g = data.game,
    h = data.past.filter(
      (x) => (x.session || 1) === (historyOpen ? showing : data.session),
    )
  document.body.classList.toggle(
    'playing',
    !historyOpen && (g.active || (viewer && h.length > 0)),
  )
  nav.innerHTML = [viewer ? 'Diretta' : 'Tavolo', 'Storico']
    .map(
      (l, i) =>
        '<button class="' +
        (historyOpen === !!i ? 'on' : '') +
        '" onclick="go(' +
        i +
        ')">' +
        icon(i ? 'history' : 'table') +
        l +
        '</button>',
    )
    .join('')
  if (historyOpen) {
    page.innerHTML = recap(h)
    return
  }
  const hero =
    '<div class="hero"><div><div class="kicker">Montepremi</div><div class="money" aria-live="polite">' +
    euro(total(g)) +
    '</div><div class="meta">' +
    (g.active
      ? 'Partita ' +
        (h.length + 1) +
        ' · ' +
        g.wins.filter((w) => w.length).length +
        ' di 5 premi'
      : euro(cardPrice(g)) +
        ' a cartella · ' +
        euro(boardPrice(g)) +
        ' il cartellone') +
    '</div></div>' +
    $('#art').innerHTML +
    '</div>'
  if (g.active) {
    page.innerHTML = boardView(g, h)
    return
  }
  if (viewer) {
    if (h.length) {
      page.innerHTML = boardView(h[0], h.slice(1), true)
    } else
      page.innerHTML =
        hero +
        heading('In attesa della partita') +
        '<div class="panel">' +
        g.names
          .map(
            (n, i) =>
              '<div class="line row">' +
              chip(i) +
              '<b class="grow">' +
              esc(nameOf(g, i)) +
              (g.board === i ? ' · Cartellone' : '') +
              '</b>' +
              euro(cost(g, i)) +
              '</div>',
          )
          .join('') +
        '</div>'
    return
  }
  if (!g.active) {
    page.innerHTML = setupControls(g, h.length + 1)
    owner()
  }
}
// Probabilità che nessuna riga o cartella abbia raggiunto k dopo n estrazioni.
function binomial(n, k) {
  if (k < 0 || k > n) return 0
  let c = 1
  for (let j = 1; j <= Math.min(k, n - k); j++) c = (c * (n - j + 1)) / j
  return c
}
function ways(size, k, groups) {
  let coeff = [1]
  for (let r = 0; r < groups; r++) {
    const out = Array(coeff.length + k - 1).fill(0)
    coeff.forEach((v, i) => {
      for (let j = 0; j < k; j++) out[i + j] += v * binomial(size, j)
    })
    coeff = out
  }
  return coeff
}
function expected(g) {
  const cards = sum(g.cards)
  return [2, 3, 4, 5, 15].map((k) => {
    const size = k === 15 ? 15 : 5,
      card = ways(size, k, 15 / size),
      board = ways(size, k, 90 / size)
    let e = 0
    for (let n = 0; n < 90; n++) {
      const all = binomial(90, n),
        q = card.reduce((s, v, j) => s + v * binomial(75, n - j), 0) / all
      e += (g.board >= 0 ? (board[n] || 0) / all : 1) * Math.pow(q, cards)
    }
    return e
  })
}
function rounding(t) {
  return t >= 1000 && t % 50 === 0 ? 50 : t >= 100 && t % 5 === 0 ? 5 : 1
}
function allocation(g) {
  const e = expected(g),
    t = total(g),
    step = rounding(t)
  const share = e.map((x) => ((t / step) * x) / sum(e)),
    units = share.map(Math.floor)
  const order = share
    .map((v, i) => i)
    .sort((a, b) => share[b] - units[b] - (share[a] - units[a]))
  for (let j = 0; sum(units) < t / step; j++) units[order[j]]++
  return units.map((x) => x * step)
}
function explain() {
  const g = data.game,
    e = expected(g),
    a = allocation(g)
  pop(
    'Come si dividono i premi',
    '<p class="sub">Più estrazioni servono in media per il primo vincitore, più alto è il premio. Stima con cartelle casuali indipendenti e un eventuale cartellone da 90 numeri.</p><div class="panel">' +
      labels
        .map(
          (l, i) =>
            '<div class="line between"><b>' +
            l +
            '</b><small>' +
            e[i].toFixed(1).replace('.', ',') +
            ' estrazioni</small><b>' +
            euro(a[i]) +
            '</b></div>',
        )
        .join('') +
      '</div><p class="sub">Quote arrotondate a ' +
      euro(rounding(total(g))) +
      ', mantenendo il totale di ' +
      euro(total(g)) +
      '.</p><button class="primary" onclick="modal.close()">Ho capito</button>',
  )
}
function go(i) {
  showing = data.session
  historyOpen = !!i
  render()
  window.scrollTo(0, 0)
}
function setupControls(g, n) {
  return (
    heading('Il tuo tavolo', '<small>Partita ' + n + '</small>') +
    '<div class="settings-grid"><button onclick="settings()"><b>Giocatori e costi</b><span>' +
    g.names.length +
    ' persone · ' +
    euro(cardPrice(g)) +
    ' / cartella</span></button>' +
    '<button onclick="amounts()"><b>Premi</b><span>' +
    (g.custom
      ? sum(g.amounts) === total(g)
        ? 'Personalizzati'
        : 'Da aggiornare'
      : 'Automatici') +
    ' · ' +
    euro(total(g)) +
    '</span></button></div>' +
    '<button class="change-board" onclick="pickBoard()">' +
    icon('board') +
    '<span class="grow" id="owner"></span><b>Cambia</b></button>' +
    '<div class="panel setup">' +
    g.names
      .map(
        (name, i) =>
          '<div class="row line">' +
          '<div class="grow"><input autocomplete="off" class="name" aria-label="Nome giocatore ' +
          (i + 1) +
          '" maxlength="24" placeholder="Giocatore ' +
          (i + 1) +
          '" value="' +
          esc(name) +
          '" oninput="rename(' +
          i +
          ',this.value)"><small>' +
          (i === g.board ? 'Cartellone · ' : 'Quota · ') +
          euro(cost(g, i)) +
          '</small></div>' +
          '<div class="step"><button aria-label="Togli una cartella a ' +
          esc(nameOf(g, i)) +
          '" onclick="change(' +
          i +
          ',-1)" ' +
          (!g.cards[i] ? 'disabled' : '') +
          '>−</button><b>' +
          g.cards[i] +
          '</b><button aria-label="Aggiungi una cartella a ' +
          esc(nameOf(g, i)) +
          '" onclick="change(' +
          i +
          ',1)" ' +
          (g.cards[i] >= 99 ? 'disabled' : '') +
          '>+</button></div></div>',
      )
      .join('') +
    '</div>' +
    '<div class="start-wrap"><button class="primary" onclick="start()">' +
    (g.wins.some((w) => w.length) ? 'Riprendi partita' : 'Inizia partita') +
    ' · ' +
    euro(total(g)) +
    '</button></div>' +
    '<button class="text own" onclick="separateTable()">Crea un altro tavolo</button>'
  )
}
function owner() {
  let g = data.game
  $('#owner').textContent =
    g.board < 0
      ? 'Assegna cartellone'
      : 'Cartellone · ' + nameOf(g, g.board) + ' · ' + euro(boardPrice(g))
}
function pickBoard() {
  const g = data.game
  pop(
    'Chi ha il cartellone?',
    '<p class="sub">Il cartellone costa ' +
      euro(boardPrice(g)) +
      '.</p><div class="pick-grid">' +
      g.names
        .map(
          (_, i) =>
            '<button class="choice ' +
            (i === g.board ? 'selected' : '') +
            '" aria-pressed="' +
            (i === g.board) +
            '" onclick="modal.close();if(data.game.board!==' +
            i +
            ')board(' +
            i +
            ')">' +
            esc(nameOf(g, i)) +
            '</button>',
        )
        .join('') +
      '</div>' +
      (g.board >= 0
        ? '<button class="cancel-reset" onclick="modal.close();board(data.game.board)">Nessun cartellone</button>'
        : ''),
  )
}

function rename(i, v) {
  data.game.names[i] = v
  save()
  owner()
  if (room) identify()
}
function change(i, n) {
  const g = data.game
  if (!g.custom) g.amounts = null
  g.cards[i] = Math.max(0, Math.min(99, g.cards[i] + n))
  save()
  render()
}
function board(i) {
  const g = data.game,
    old = g.board
  if (!g.custom) g.amounts = null
  if (old === i) {
    g.board = -1
  } else {
    if (old >= 0 && !g.cards[old]) {
      g.cards[old] = g.cards[i]
      g.cards[i] = 0
    }
    g.board = i
  }
  save()
  render()
}
function setup() {
  data.game.active = false
  save()
  go(0)
}
function start() {
  const g = data.game,
    t = total(g)
  if (!sum(g.cards) && g.board < 0)
    return alert('Aggiungi almeno una cartella o il cartellone.')
  if (
    new Set(g.names.map((_, i) => nameOf(g, i).toLowerCase())).size !==
    g.names.length
  )
    return alert('Usa un nome diverso per ogni giocatore.')
  if (g.custom && g.amounts && sum(g.amounts) !== t) return amounts()
  if (!g.amounts || sum(g.amounts) !== t) {
    const a = allocation(g)
    if (t && a.some((v, i) => !v && g.wins[i].length)) return amounts()
    g.amounts = a
  }
  g.active = true
  save()
  go(0)
}
function pop(title, content) {
  modal.innerHTML =
    '<div class="between"><h2>' +
    title +
    '</h2><button class="close" aria-label="Chiudi" onclick="modal.close()">×</button></div>' +
    content
  modal.showModal()
}
let selected = [],
  prize = 0
function winner(p) {
  const g = data.game
  prize = p
  selected = [...g.wins[p]]
  pop(
    labels[p] + ' · ' + euro(g.amounts[p]),
    '<p class="sub">Tocca chi ha vinto. Se scegli più nomi, il premio si divide.</p><div class="pick-grid">' +
      g.names
        .map(
          (_, i) =>
            '<button class="choice" onclick="toggle(' +
            i +
            ')"><b>' +
            esc(nameOf(g, i)) +
            '</b><span></span></button>',
        )
        .join('') +
      '</div><button class="primary" id="confirm" onclick="assign()">Conferma</button>',
  )
  paint()
}
function toggle(i) {
  selected = selected.includes(i)
    ? selected.filter((v) => v !== i)
    : [...selected, i]
  paint()
}
function paint() {
  const g = { ...data.game, wins: { [prize]: selected } }
  modal.querySelectorAll('.choice').forEach((el, i) => {
    const on = selected.includes(i)
    el.classList.toggle('selected', on)
    el.setAttribute('aria-pressed', String(on))
    el.lastChild.textContent = on ? euro(split(g, prize, i)) + ' ✓' : ''
  })
  $('#confirm').textContent = selected.length
    ? 'Conferma'
    : data.game.wins[prize].length
      ? 'Rimuovi assegnazione'
      : 'Scegli un vincitore'
  $('#confirm').disabled = !selected.length && !data.game.wins[prize].length
}
function assign() {
  data.game.wins[prize] = [...selected]
  modal.close()
  save()
  render()
}
function moneyField(label, cents, id, update = '') {
  return `<label class="line between cash">${label}<span><input id="${id}" aria-label="${label}" type="text" inputmode="decimal" autocomplete="off" maxlength="12" required value="${(cents / 100).toFixed(2).replace('.', ',')}" onfocus="this.select()" oninput="${update}"> €</span></label>`
}
function cents(value) {
  const match = /^(\d+)(?:[,.](\d{0,2}))?$/.exec(value.trim())
  if (!match) return NaN
  const n = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'))
  return Number.isSafeInteger(n) ? n : NaN
}
function settings() {
  const g = data.game
  pop(
    'Giocatori e costi',
    `<form onsubmit="changeSettings(event)">
    <div class="panel prefs">
      <label class="line between" for="count">Giocatori<span class="step"><button type="button" aria-label="Meno giocatori" onclick="resizePreview(-1)">−</button><input id="count" aria-label="Numero giocatori" inputmode="numeric" type="number" min="2" max="${limit}" required value="${g.names.length}" oninput="resizePreview(0)"><button type="button" aria-label="Più giocatori" onclick="resizePreview(1)">+</button></span></label>
      ${moneyField('Cartella', cardPrice(g), 'perCard', 'previewPot()')}
      ${moneyField('Cartellone', boardPrice(g), 'perBoard', 'previewPot()')}
      <label class="line between">Il tuo saldo<select id="host" aria-label="Il tuo saldo"></select></label>
    </div>
    <p class="sub" id="sizeNote"></p>
    <p class="price-summary" id="preview" aria-live="polite"></p>
    <button class="primary" id="accept">Salva impostazioni</button>
    </form>`,
  )
  resizePreview(0, hostOf(g))
}
function resizePreview(delta, prev = Number($('#host').value)) {
  const field = $('#count'),
    g = data.game
  if (delta)
    field.value = Math.max(
      2,
      Math.min(limit, (field.valueAsNumber || g.names.length) + delta),
    )
  const n = field.valueAsNumber
  if (!field.checkValidity()) return previewPot()
  $('#host').innerHTML = Array.from(
    { length: n },
    (_, i) =>
      `<option value="${i}">${i < g.names.length ? esc(nameOf(g, i)) : 'Giocatore ' + (i + 1)}</option>`,
  ).join('')
  $('#host').value = String(prev < n ? prev : 0)
  $('#sizeNote').textContent =
    n < g.names.length
      ? 'Escono da questa partita: ' +
        g.names
          .slice(n)
          .map((_, i) => nameOf(g, n + i))
          .join(', ') +
        '.'
      : 'Da 2 a ' +
        limit +
        ' giocatori. Puoi cambiare i nomi al tavolo. Solo chi ha il link di gestione può segnare i premi.'
  previewPot()
}
function previewPot() {
  const g = data.game,
    n = $('#count').valueAsNumber,
    card = cents($('#perCard').value),
    board = cents($('#perBoard').value)
  let msg = ''
  if (!$('#count').checkValidity())
    msg = 'Scegli da 2 a ' + limit + ' giocatori.'
  else if (![card, board].every((x) => x >= 0 && x <= 999999))
    msg = 'Inserisci prezzi da 0 a 9.999,99 € con massimo due decimali.'
  else if (g.wins.some((w) => w.some((i) => i >= n)))
    msg = 'Prima rimuovi i premi dei giocatori in uscita.'
  const t =
    (sum(g.cards.slice(0, n)) + Math.max(0, n - g.names.length)) * card +
    (g.board >= 0 && g.board < n ? board : 0)
  $('#preview').textContent = msg || 'Montepremi · ' + euro(t)
  $('#accept').disabled = !!msg
  return !msg
}
function changeSettings(e) {
  e.preventDefault()
  if (viewer || !previewPot()) return
  const n = $('#count').valueAsNumber,
    g = data.game
  const previous = total(g),
    oldBoard = g.board,
    count = sum(g.cards)
  g.names = Array.from({ length: n }, (_, i) => g.names[i] ?? '')
  g.cards = Array.from({ length: n }, (_, i) => g.cards[i] ?? 1)
  if (g.board >= n) g.board = -1
  g.host = Number($('#host').value)
  g.cardPrice = cents($('#perCard').value)
  g.boardPrice = cents($('#perBoard').value)
  if (
    !g.custom &&
    (total(g) !== previous || oldBoard !== g.board || sum(g.cards) !== count)
  )
    g.amounts = null
  modal.close()
  save()
  render()
}
function amounts() {
  const g = data.game,
    t = total(g)
  const values = g.amounts || allocation(g)
  pop(
    'Dividi il montepremi',
    `<p class="sub">Disponibili <b>${euro(t)}</b>. ${t ? 'Metti 0 per saltare un premio.' : 'Si gioca senza quote, con tutti e cinque i premi.'}</p>
    <form onsubmit="applyAmounts(event)"><div class="panel">
    ${labels.map((l, i) => moneyField(l, values[i], 'amount' + i, 'balance()')).join('')}</div>
    <p class="price-summary" id="diff" aria-live="polite"></p>
    <button type="button" class="rest" id="rest" onclick="fillRest()">Resto alla tombola</button>
    <button class="primary" id="ok">Salva importi</button>
    <button type="button" class="text own" onclick="autoAmounts()">Usa divisione automatica</button></form>`,
  )
  balance()
}
function balance() {
  const a = labels.map((_, i) => cents($('#amount' + i).value))
  const g = data.game,
    t = total(g),
    d = t - sum(a)
  const invalidWin = t > 0 && a.some((v, i) => !v && g.wins[i].length)
  $('#diff').textContent = isNaN(d)
    ? 'Controlla gli importi · massimo due decimali'
    : d > 0
      ? 'Da assegnare · ' + euro(d)
      : d < 0
        ? 'In eccesso · ' + euro(-d)
        : invalidWin
          ? 'Rimuovi prima il vincitore del premio a zero.'
          : 'Totale corretto · ' + euro(t)
  $('#rest').hidden = !(sum(a.slice(0, 4)) <= t && d !== 0)
  $('#ok').disabled = d !== 0 || invalidWin
  return a
}
function fillRest() {
  const rest = total(data.game) - sum(balance().slice(0, 4))
  if (rest >= 0) $('#amount4').value = (rest / 100).toFixed(2).replace('.', ',')
  balance()
}
function autoAmounts() {
  const a = allocation(data.game)
  if (
    total(data.game) &&
    a.some((v, i) => v === 0 && data.game.wins[i].length)
  ) {
    $('#diff').textContent =
      'Un premio già assegnato diventerebbe zero. Correggi prima i vincitori.'
    return
  }
  saveAmounts(a, false)
}
function applyAmounts(e) {
  e.preventDefault()
  const a = balance()
  if (!$('#ok').disabled) saveAmounts(a, true)
}
function saveAmounts(a, custom) {
  if (viewer) return
  data.game.amounts = a
  data.game.custom = custom
  modal.close()
  save()
  render()
}
function finish() {
  pop(
    'Chiudere la partita?',
    '<div class="panel">' +
      prizeList(data.game) +
      '</div><p class="sub">Il prossimo tavolo manterrà gli stessi nomi e le stesse quote.</p><button class="primary" onclick="archive()">Salva nello storico</button>',
  )
}
function archive() {
  const g = data.game
  if (!g.active || nextAward(g) !== -1) return
  data.past.unshift({
    ...structuredClone(g),
    session: data.session,
    date: new Date().toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }),
  })
  data.game = nextTable(g)
  modal.close()
  save()
  go(1)
}
function reopen() {
  if (
    !data.game.active &&
    data.past.length &&
    confirm('Riaprire l’ultima partita al posto del tavolo in preparazione?')
  ) {
    data.game = data.past.shift()
    save()
    go(0)
  }
}
