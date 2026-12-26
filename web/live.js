const bar = $('#bar'),
  linkKey = key + '.link'
let room = null,
  version = -1,
  timer,
  dirty = false,
  busy = false,
  conflict = false,
  ready = false
const urlFor = (kind, value) => location.origin + '/#' + kind + '=' + value
let checkedRound = false,
  waitingNext = false
function roundInfo() {
  const id = room?.room || view
  const completed = data.past.filter((x) => (x.session || 1) === data.session)
  const n =
    !data.game.active &&
    completed.length &&
    (viewer ? !waitingNext : historyOpen)
      ? completed.length
      : completed.length + 1
  const label =
    'Tavolo ' +
    id.slice(0, 4).toUpperCase() +
    ' · Serata ' +
    data.session +
    ' · Partita ' +
    n
  return { url: roundUrl(id, data.session, n), label, n, completed }
}
function showRound() {
  const banner = $('#round')
  banner.hidden = true
  if (!ready || !(room || (viewer && view))) return
  const first = !checkedRound
  checkedRound = true
  if (first && viewer && requested?.night === data.session && !data.game.active)
    waitingNext = requested.round === roundInfo().completed.length + 1
  if (data.game.active) waitingNext = false
  const { label, url, n, completed } = roundInfo()
  banner.textContent = label
  banner.hidden = false
  // Never leave a private key in an address that may get forwarded.
  try {
    if (
      (viewer ||
        params.has('gestione') ||
        localStorage.getItem(adminKey(room.room)) ===
          room.room + '.' + room.secret) &&
      location.href !== url
    )
      history.replaceState(null, '', url)
  } catch {}
  if (!first || !requested) return
  if (requested.night !== data.session || requested.round > n) {
    banner.textContent =
      'Il link era per un’altra partita. Ora sei qui · ' + label
  } else if (requested.round < n) {
    const result = completed[completed.length - requested.round]
    if (result)
      pop(
        'Partita ' + requested.round + ' conclusa',
        '<p class="sub">Serata ' +
          data.session +
          ' · Montepremi ' +
          euro(total(result)) +
          '</p><div class="panel">' +
          prizeList(result) +
          '</div><button class="primary" onclick="modal.close()">Vai alla partita ' +
          n +
          '</button>',
      )
  }
}
function rememberManager() {
  try {
    localStorage.setItem(adminKey(room.room), room.room + '.' + room.secret)
  } catch {
    warn()
  }
}
function statusLine(label, error = false) {
  if (bar.dataset.state === label + '|' + !!room + '|' + error) return
  bar.dataset.state = label + '|' + !!room + '|' + error
  bar.innerHTML =
    '<b class="' +
    (error ? 'danger' : '') +
    '">' +
    esc(label) +
    '</b>' +
    (viewer
      ? '<small>Solo lettura</small>'
      : room
        ? '<div class="row manage-actions"><button onclick="invite()">Link e QR</button><button class="reset-button" onclick="resetOptions()">Azzera</button></div>'
        : '<button onclick="broadcast()">Condividi in diretta</button>')
}
function snapshot() {
  return {
    session: data.session,
    game: data.game,
    past: data.past.filter((x) => (x.session || 1) === data.session),
  }
}
function remember() {
  try {
    if (room)
      localStorage.setItem(linkKey, JSON.stringify({ ...room, version, dirty }))
    else localStorage.removeItem(linkKey)
  } catch {
    warn()
  }
}
function disconnectLocal() {
  if (room)
    try {
      localStorage.removeItem(adminKey(room.room))
    } catch {}
  clearTimeout(timer)
  room = null
  version = -1
  dirty = false
  conflict = false
  remember()
  statusLine('Solo qui')
  $('#round').hidden = true
  history.replaceState(
    null,
    '',
    params.has('nuovo') ? urlFor('nuovo', params.get('nuovo')) : '/',
  )
  identify()
}
async function request(payload) {
  const response = await fetch('/api/live', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(9000),
  })
  if (response.status === 503)
    $('#warning').textContent =
      'Diretta non configurata. Puoi usare il tavolo locale.'
  if (!response.ok)
    throw Object.assign(new Error('sync'), { status: response.status })
  return response.json()
}
function mergeState(state) {
  const syncedSessions = new Set([
    state.session,
    ...state.past.map((g) => g.session || 1),
  ])
  const old = data.past.filter((x) => !syncedSessions.has(x.session || 1))
  data = { ...state, past: [...state.past, ...old] }
  showing = data.session
  storeLocal()
}
function queueSave() {
  if (!room || viewer || conflict) return
  dirty = true
  remember()
  statusLine('Aggiorno…')
  clearTimeout(timer)
  timer = setTimeout(push, 180)
}
async function push() {
  if (!room || busy || !dirty || conflict) return
  busy = true
  const target = room
  const pending = JSON.stringify(snapshot())
  let wait = 200
  try {
    const result = await request({
      ...target,
      op: 'save',
      version,
      data: JSON.parse(pending),
    })
    if (room !== target) return
    version = result.version
    dirty = pending !== JSON.stringify(snapshot())
    remember()
    statusLine(dirty ? 'Aggiorno…' : 'In diretta')
  } catch (e) {
    if (room !== target) return
    if (e.status === 413 || e.status === 400) {
      conflict = true
      statusLine('Solo qui', true)
      $('#warning').textContent =
        e.status === 413
          ? 'La serata supera lo spazio della diretta. I dati restano su questo dispositivo.'
          : 'Il tavolo non è stato sincronizzato. I dati restano su questo dispositivo.'
    } else if (e.status === 409 || e.status === 403) {
      conflict = true
      statusLine('Diretta sospesa', true)
      $('#warning').innerHTML =
        '<div class="notice">Il tavolo è stato modificato altrove o chiuso. Le tue modifiche restano su questo telefono.<button class="text" onclick="location.reload()">Ricarica la diretta</button></div>'
    } else {
      wait = 3000
      statusLine('Riprovo invio…', true)
    }
  } finally {
    busy = false
    if (room && dirty && !conflict) {
      clearTimeout(timer)
      timer = setTimeout(push, wait)
    }
  }
}
async function broadcast() {
  if (busy || viewer) return
  busy = true
  statusLine('Collegamento…')
  const target = { room: crypto.randomUUID(), secret: crypto.randomUUID() }
  const initial = JSON.stringify(snapshot())
  try {
    const r = await request({
      ...target,
      op: 'open',
      version: -1,
      data: JSON.parse(initial),
    })
    room = target
    version = r.version
    dirty = initial !== JSON.stringify(snapshot())
    remember()
    storeLocal()
    statusLine('In diretta')
    rememberManager()
    identify()
    showRound()
    invite()
  } catch {
    statusLine('Non connesso', true)
    pop(
      'Diretta non disponibile',
      '<p>Controlla la rete e riprova. La partita è salvata qui.</p>',
    )
  } finally {
    busy = false
    if (dirty) queueSave()
  }
}
function invite() {
  if (!room || viewer) return
  const { url, label } = roundInfo()
  const qr = qrcode(0, 'M')
  qr.addData(url)
  qr.make()
  pop(
    'Link della partita',
    '<p class="table-id">' +
      label +
      '</p><p class="sub">Un solo link per tutti. Ognuno sceglie il proprio nome per vedere il saldo. Solo chi gestisce il tavolo può assegnare i premi.</p><div id="qr">' +
      qr.createSvgTag(5, 20) +
      '</div><input class="link" id="viewurl" readonly aria-label="Link della partita" value="' +
      esc(url) +
      '" onclick="this.select()"><div class="row" style="gap:8px"><button class="invite" onclick="copyLink()">Copia link partita</button>' +
      (navigator.share
        ? '<button class="invite" onclick="shareLink()">Condividi</button>'
        : '') +
      '</div><p id="notice" role="status"></p><details class="panel"><summary>Accesso admin · non condividere</summary><div style="padding:0 12px 12px"><small>Conserva questo link privato per cambiare telefono o browser. Aprilo una volta per attivare i comandi su quel dispositivo.</small><input class="link" id="hosturl" aria-label="Link gestione" readonly onclick="this.select()" value="' +
      esc(urlFor('gestione', room.room + '.' + room.secret)) +
      '"><button class="text danger" onclick="stopLive()">Interrompi diretta</button></div></details><p class="sub">Il link scade dopo 7 giorni di inattività.</p>',
  )
}
async function copyLink() {
  const field = $('#viewurl')
  try {
    await navigator.clipboard.writeText(field.value)
    $('#notice').textContent = 'Link della partita copiato'
  } catch {
    field.select()
    $('#notice').textContent = 'Copia il testo selezionato.'
  }
}
async function shareLink() {
  try {
    await navigator.share({
      title: 'Tombola Live',
      text: roundInfo().label,
      url: $('#viewurl').value,
    })
  } catch {}
}
async function stopLive() {
  if (
    !room ||
    !confirm('Chiudere il link per tutti? Lo storico resta su questo telefono.')
  )
    return
  try {
    await request({ ...room, op: 'close', version })
    disconnectLocal()
    modal.close()
  } catch {
    $('#notice').textContent = 'Chiusura non riuscita. Riprova.'
  }
}
function announce(state) {
  const g = state.game
  if (!g.active) return
  const updates = g.wins.flatMap((w, i) =>
    w.length && JSON.stringify(data.game.wins[i]) !== JSON.stringify(w)
      ? [
          labels[i] +
            ' a ' +
            w.map((j) => nameOf(g, j)).join(' e ') +
            ', ' +
            euro(g.amounts[i]),
        ]
      : [],
  )
  if (updates.length) $('#announce').textContent = updates.join('. ')
}
let checking = false
async function watchManager() {
  if (
    !room ||
    viewer ||
    checking ||
    !ready ||
    conflict ||
    document.hidden ||
    busy ||
    dirty ||
    modal.open ||
    document.activeElement?.tagName === 'INPUT'
  )
    return
  checking = true
  const target = room,
    startVersion = version
  try {
    const result = await request({ ...target, op: 'manage', version })
    if (
      target !== room ||
      startVersion !== version ||
      busy ||
      dirty ||
      modal.open ||
      document.activeElement?.tagName === 'INPUT'
    )
      return
    if (result.data && result.version > version) {
      announce(result.data)
      const returnToTable = !data.game.active && result.data.game.active
      mergeState(result.data)
      version = result.version
      remember()
      if (returnToTable) historyOpen = false
      render()
    }
    statusLine('In diretta')
  } catch (e) {
    if (room === target && !busy && !dirty)
      statusLine(e.status === 404 ? 'Diretta chiusa' : 'Riconnessione…', true)
  } finally {
    checking = false
  }
}
if (!viewer) setInterval(watchManager, 2200)
async function follow() {
  if (brokenRound || busy || document.hidden) return
  busy = true
  clearTimeout(timer)
  try {
    const r = await request({ op: 'view', room: view, version })
    if (r.data && r.version > version) {
      if (ready) announce(r.data)
      if (
        ready &&
        historyOpen &&
        (r.data.session !== data.session ||
          (!data.game.active && r.data.game.active))
      ) {
        historyOpen = false
        window.scrollTo(0, 0)
      }
      data = r.data
      version = r.version
      showing = data.session
      ready = true
      render()
    }
    statusLine('In diretta')
  } catch (e) {
    if (e.status === 404 || e.status === 400) {
      ready = false
      $('#round').hidden = true
      nav.innerHTML = ''
      $('#personal').innerHTML = ''
      page.innerHTML =
        '<div class="panel empty">Chiedi un nuovo link a chi gestisce il tavolo.</div>'
      statusLine('Diretta non attiva', true)
      busy = false
      return
    }
    statusLine('Riconnessione…', true)
  } finally {
    busy = false
  }
  timer = setTimeout(follow, 2000)
}
async function init() {
  if (brokenRound) {
    page.innerHTML =
      '<div class="panel empty">Link incompleto. Chiedi di nuovo il link della partita.</div>'
    statusLine('Link non valido', true)
    return
  }
  if (viewer) {
    statusLine('Collegamento…')
    page.innerHTML = '<p class="center">Carico la serata…</p>'
    await follow()
    return
  }
  let local
  try {
    local = JSON.parse(localStorage.getItem(linkKey))
  } catch {}
  if (manage) {
    const [id, secret] = manage.split('.')
    room = { room: id, secret }
  } else if (local) room = { room: local.room, secret: local.secret }
  if (room) {
    statusLine('Collegamento…')
    try {
      const r = await request({ ...room, op: 'manage', version: -1 })
      if (r.data.game) {
        try {
          rememberManager()
          localStorage.setItem(
            'tombola.seat.' + room.room,
            String(hostOf(r.data.game)),
          )
        } catch {
          warn()
        }
      }
      version = r.version
      if (local?.dirty && local.version === version) {
        dirty = true
        queueSave()
      } else {
        mergeState(r.data)
        remember()
        statusLine('In diretta')
      }
      const finished = data.past.filter(
        (x) => (x.session || 1) === data.session,
      ).length
      historyOpen =
        !data.game.active &&
        finished > 0 &&
        !(requested?.night === data.session && requested.round === finished + 1)
    } catch (e) {
      if (e.status === 403 || e.status === 400 || e.status === 404) {
        const id = room.room
        try {
          if (localStorage.getItem(adminKey(id)) === id + '.' + room.secret)
            localStorage.removeItem(adminKey(id))
          localStorage.removeItem(linkKey)
        } catch {}
        room = null
        statusLine('Accesso non valido', true)
        bar.innerHTML = '<b class="danger">Gestione non disponibile</b>'
        page.innerHTML =
          '<div class="panel empty">Il link privato non è valido o la diretta è scaduta.<button class="primary" id="openPublic">Apri in sola lettura</button></div>'
        $('#openPublic').onclick = () =>
          location.replace(urlFor('live', encodeURIComponent(id)))
        return
      }
      statusLine('Riconnessione…', true)
      setTimeout(init, 3000)
      return
    }
  } else {
    statusLine('Solo qui')
    const result = params.get('risultati')
    if (
      result &&
      /^[0-5]{5}$/.test(result) &&
      data.game.names.length === 6 &&
      !data.past.length &&
      !data.game.active
    ) {
      const g = data.game
      g.amounts = allocation(g)
      g.wins = Array.from(result, (i) => [Number(i)])
      g.active = true
      archive()
    }
  }
  ready = true
  render()
  storeLocal()
}
if (viewer && seat >= 0) {
  try {
    localStorage.setItem('tombola.seat.' + view, String(seat))
  } catch {}
}
window.addEventListener('hashchange', () => location.reload())
function reconnect() {
  if (viewer) {
    clearTimeout(timer)
    follow()
  } else if (dirty) push()
  else watchManager()
}
window.addEventListener('online', reconnect)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) reconnect()
  else if (dirty) push()
})
init()
