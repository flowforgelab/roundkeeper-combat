const $ = id => document.getElementById(id)
const key = 'roundkeeper.v1'
function fresh(seats = Array(6).fill('')) {
  return { seats, roster: [], phase: 'setup', round: 1, current: null, history: [] }
}
let state = fresh()
try { state = JSON.parse(localStorage.getItem(key)) || state } catch {}
function save() {
  try { localStorage.setItem(key, JSON.stringify(state)) }
  catch { $('notice').textContent = 'Browser storage unavailable. Keep this tab open to retain your fight.' }
}
function nextTurn() {
  const { roster, current } = state
  const index = roster.findIndex(c => c.id === current)
  for (let step = 1; step <= roster.length; step++) {
    const pos = (index + step) % roster.length
    if (!roster[pos].out) return { id: roster[pos].id, wraps: pos <= index }
  }
}
function button(parent, title, action) {
  const node = document.createElement('button')
  node.textContent = title
  node.onclick = action
  parent.append(node)
}
function field(parent, title, type, value) {
  const label = document.createElement('label')
  label.textContent = title
  const input = document.createElement('input')
  input.type = type
  input.value = value
  label.append(input)
  parent.append(label)
  return input
}
function render() {
  const open = new Set([...$('rows').querySelectorAll('details[open]')].map(el => el.id))
  const active = state.phase === 'active'
  const ended = state.phase === 'ended'
  const next = nextTurn()
  $('round').textContent = ended ? 'Combat ended' : 'Round ' + state.round
  $('advance').textContent = active ? 'Next turn' : 'Start combat'
  $('advance').disabled = ended || !next
  $('undo').disabled = !active || !state.history.length
  $('end').hidden = state.phase === 'setup'
  $('end').textContent = ended ? 'New combat' : 'End combat'
  $('add').hidden = ended
  $('deploy').hidden = ended
  drawSeats()
  renderCasters()
  renderTurn()
  $('rows').replaceChildren()
  state.roster.forEach((c,i) => {
    const row = document.createElement('details')
    row.id = c.id
    row.open = open.has(c.id)
    const current = active && c.id === state.current
    row.className = 'row' + (current ? ' current' : '')
    const summary = document.createElement('summary')
    summary.textContent = c.roll + ' · ' + c.name
    const status = document.createElement('small')
    const updateStatus = () => { status.textContent = [c.hp === null ? '' : c.hp + ' HP', c.out ? 'Out' : '', current ? 'Current turn' : active && next?.id === c.id ? 'Up next' : '', c.note].filter(Boolean).join(' · ') }
    updateStatus()
    summary.append(status)
    if (!c.creature && !ended && !c.out) {
      button(summary, 'Attack', event => { event.preventDefault(); openAttack(c) })
    }
    row.append(summary)
    const controls = document.createElement('div')
    controls.className = 'controls'
    const hp = field(controls,'Current HP','number',c.hp ?? '')
    hp.min = 0
    hp.onchange = () => { c.hp = hp.value === '' ? null : Math.max(0,Number(hp.value)); refresh() }
    if (c.hp !== null) {
      const amount = field(controls,'Amount','number','')
      amount.min = 1
      for (const [title,sign] of [['Damage',-1],['Heal',1]]) button(controls,title,() => {
        if (!amount.value || !amount.reportValidity()) return
        c.hp = Math.max(0,c.hp + sign * Number(amount.value))
        refresh()
      })
    }
    const note = field(controls,'Effect note','text',c.note)
    note.parentElement.className = 'note'
    note.oninput = () => { c.note = note.value; save() }
    note.onblur = updateStatus
    button(controls,c.out ? 'Return to order' : 'Mark out',() => { c.out = !c.out; refresh() })
    if (state.roster[i-1]?.roll === c.roll) button(controls,'Move earlier in tie',() => {
      state.roster.splice(i-1,0,state.roster.splice(i,1)[0]); refresh()
    })
    if (c.creature?.source === '2014') row.append(replacementPicker(c))
    if (c.creature) {
      row.append(creatureCard(c.creature))
      const traits = document.createElement('details')
      const heading = document.createElement('summary')
      heading.textContent = 'Edit monster traits'
      traits.append(heading)
      for (const [key,label] of Object.entries(monsterTraitLabels)) {
        const input = field(traits,label,'text',c.creature[key] || '')
        input.onchange = () => {
          c.creature = { ...c.creature, [key]:input.value.trim() }
          refresh()
        }
      }
      row.append(traits)
    }
    else row.append(playerCard(c))
    row.append(controls)
    $('rows').append(row)
  })
}
function addCombatant(name, roll, creature = null) {
  if (creature) {
    let number = 1
    while (state.roster.some(c => c.name === name + '-' + number)) number++
    name += '-' + number
  }
  state.roster.push({ id: crypto.randomUUID(), name, roll, hp: creature?.hp ?? null, note: '', out: false, creature })
  const added = state.roster[state.roster.length-1]
  state.roster.sort((a,b) => b.roll-a.roll)
  return added
}
function refresh() { save(); render() }
$('add').onsubmit = e => {
  e.preventDefault()
  const name = $('nameField').value.trim()
  if (!name) return
  const profile = playerProfile({name})
  if ($('startAC').value !== '') profile.ac = Number($('startAC').value)
  if ($('startHP').value !== '') profile.startHP = Number($('startHP').value)
  if (!storePlayer({name}, profile)) return
  const player = addCombatant(name, Number($('roll').value))
  player.hp = profile.startHP ?? null
  player.maxHP = player.hp
  e.target.reset(); refresh(); $('nameField').focus()
}
function turnSnapshot() {
  return { current:state.current, round:state.round, used:state.used || 0, extra:state.extra || 0 }
}
function actionsAllowed(actor) {
  return (Number(actor.creature?.actionsPerTurn) || 1) + (state.extra || 0)
}
function advanceTurn() {
  const next = nextTurn()
  if (!next) return
  state.used = 0
  state.extra = 0
  state.phase = 'active'
  state.current = next.id
  if (next.wraps) state.round++
}
$('advance').onclick = () => {
  if (state.phase === 'active') state.history.push(turnSnapshot())
  advanceTurn()
  refresh()
}
$('undo').onclick = () => {
  const previous = state.history.pop()
  if (!previous) return
  state.current = previous.current
  state.round = previous.round
  state.used = previous.used || 0
  state.extra = previous.extra || 0
  if (previous.resolved) {
    state.events.pop()
    const target = state.roster.find(c => c.id === previous.target)
    const healed = state.roster.find(c => c.id === previous.healed)
    if (healed && healed.hp !== null) healed.hp -= previous.hpGained
    if (target && target.hp !== null) target.hp += previous.hpLost
  }
  refresh()
}
$('end').onclick = () => {
  if (state.phase === 'ended') state = fresh(state.seats)
  else state.phase = 'ended'
  refresh()
}
function suggestions() {
  $('players').replaceChildren(...state.seats.filter(Boolean).map(name => new Option(name)))
  $('remove').disabled = state.seats.length <= 1 || !state.seats.some((name,i) => !name && !state.roster.some(c => c.seat === i))
}
function drawSeats() {
  $('table').querySelectorAll('.seat').forEach(el => el.remove())
  const occupied = new Map()
  const roster = [...state.roster].sort((a,b) => (a.seat ?? Infinity) - (b.seat ?? Infinity))
  for (const c of roster) {
    let pos = c.seat
    if (!Number.isInteger(pos) || occupied.has(pos)) {
      pos = state.seats.findIndex((name,i) => name === c.name && !occupied.has(i))
      if (pos < 0) {
        pos = 0
        while (state.seats[pos] || occupied.has(pos)) pos++
      }
    }
    c.seat = pos
    occupied.set(pos, c)
  }
  const count = Math.max(state.seats.length, ...Array.from(occupied.keys(), i => i+1))
  $('table').classList.toggle('crowded', count > 10)
  Array.from({length:count}, (_,i) => state.seats[i] || '').forEach((name,i) => {
    const angle = i * 2*Math.PI/count - Math.PI/2
    const input = document.createElement('textarea')
    input.rows = 1
    input.className = 'seat'
    input.placeholder = 'Seat ' + (i+1)
    input.setAttribute('aria-label',input.placeholder + ' name')
    const x = 50 + 48*Math.cos(angle)
    input.style.left = x+'%'
    input.style.setProperty('--anchor', -x+'%')
    input.style.top = (50 + 41*Math.sin(angle))+'%'
    const combatant = occupied.get(i)
    input.value = combatant?.name ?? name
    if (combatant && combatant.hp != null) input.value += ' · ' + combatant.hp + ' HP'
    input.readOnly = Boolean(combatant)
    input.classList.toggle('acting', Boolean(combatant && combatant.id === state.current && state.phase === 'active'))
    input.classList.toggle('out', Boolean(combatant?.out))
    input.title = input.value
    input.oninput = () => { state.seats[i]=input.value; fitSeats(); suggestions(); save() }
    $('table').append(input)
  })
  fitSeats()
  $('seat').disabled = false
  suggestions()
  $('remove').disabled = !state.seats.some((name,i) => !name && !occupied.has(i)) || state.seats.length <= 1
}
$('seat').onclick = () => { while (state.seats.length < $('table').querySelectorAll('.seat').length) state.seats.push(''); state.seats.push(''); drawSeats(); save(); $('table').lastChild.focus() }
$('remove').onclick = () => { const i = state.seats.findLastIndex((name,i) => !name && !state.roster.some(c => c.seat === i)); if (i < 0) return; state.seats.splice(i,1); state.roster.forEach(c => { if (c.seat > i) c.seat-- }); drawSeats(); save() }
drawSeats()

function fitSeats() {
  const table = $('table')
  const seats = [...table.querySelectorAll('.seat')]
  table.classList.toggle('crowded', seats.length > 10)
  for (const seat of seats) {
    seat.style.width = Math.max(8, Math.min(24, seat.value.length + 3)) + 'ch'
  }
  function fitHeight() {
    for (const seat of seats) {
      seat.style.height = 'auto'
      seat.style.height = (seat.scrollHeight + 2) + 'px'
    }
  }
  fitHeight()
  const bounds = table.getBoundingClientRect()
  const boxes = seats.map(s => s.getBoundingClientRect())
  const overlaps = boxes.some((a,i) => a.left < bounds.left || a.right > bounds.right ||
    boxes.slice(i+1).some(b => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom))
  if (overlaps) {
    table.classList.add('crowded')
    fitHeight()
  }
}
window.addEventListener('resize', fitSeats)
