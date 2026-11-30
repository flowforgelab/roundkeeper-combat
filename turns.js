let choices = []
let lastRoll = ''
function actionsFor(creature) {
  const actions = []
  let section = creature?.source === 'Homebrew' ? 'Actions' : ''
  for (const line of (creature?.details || '').split('\n')) {
    if (/^(Traits|Actions|Bonus actions|Legendary actions|Reactions)$/i.test(line)) {
      section = line.trim()
    } else if (line.trim() && section && section !== 'Traits') {
      const name = line.split(/[.:]/, 1)[0].trim()
      if (name && !(name === 'Spellcasting' && creature?.source === '2024' && monsterSpells[creature.name]?.length)) {
        const group = /Attack Roll:/i.test(line) && section === 'Actions' ? 'Attacks' : section
        actions.push({ name, group, text:line })
      }
    }
  }
  if (creature?.source === '2024') actions.push(...(monsterSpells[creature.name] || []))
  if (creature?.source === 'Homebrew') {
    for (const name of (creature.spells || '').split('\n').map(line => line.trim()).filter(Boolean)) {
      actions.push({ name, group:'Spells', text:name })
    }
  }
  return actions
}
function updateAction() {
  const choice = choices[$('action').selectedIndex]
  $('rules').textContent = choice?.text || ''
  $('customLabel').hidden = Boolean(choice)
  $('customAction').required = !choice
  $('attackRoll').hidden = !attackBonus()
  $('damage').value = ''
  $('outcome').value = 'Used'
  lastRoll = ''
}
function attackBonus() {
  return choices[$('action').selectedIndex]?.text.match(/Attack Roll:\s*([+-]\d+)/i)
}
function renderTurn() {
  const actor = state.roster.find(c => c.id === state.current)
  const active = state.phase === 'active' && actor && !actor.out
  $('turnPanel').hidden = !active
  if (active) {
    $('turnActor').textContent = actor.name + '’s action'
    choices = actionsFor(actor.creature)
    const groups = new Map()
    for (const choice of choices) {
      if (!groups.has(choice.group)) {
        const group = document.createElement('optgroup')
        group.label = choice.group
        groups.set(choice.group, group)
      }
      const option = new Option(choice.name)
      groups.get(choice.group).append(option)
    }
    choices = [...groups.keys()].flatMap(group => choices.filter(choice => choice.group === group))
    $('action').replaceChildren(...groups.values(), new Option('Custom action'))
    const targets = state.roster.filter(c => !c.out && c !== actor)
    $('target').replaceChildren(...targets.map(c => new Option(c.name,c.id)), new Option(actor.name + ' (self)',actor.id))
    $('customAction').value = ''
    updateAction()
  }
  $('combatLog').hidden = !state.events?.length
  $('events').replaceChildren(...(state.events || []).slice().reverse().map(entry => {
    const item = document.createElement('li')
    item.textContent = entry
    return item
  }))
}
$('action').onchange = updateAction
$('target').onchange = updateAction
$('attackRoll').onclick = () => {
  const bonus = Number(attackBonus()[1])
  const die = 1 + Math.floor(Math.random()*20)
  const ac = state.roster.find(c => c.id === $('target').value)?.creature?.ac
  lastRoll = 'Attack ' + die + ' + ' + bonus + ' = ' + (die + bonus)
  if (ac != null) lastRoll += ' vs AC ' + ac
  $('outcome').value = die === 20 ? 'Critical hit' : die === 1 ? 'Miss' : ac == null ? 'Used' : die + bonus >= ac ? 'Hit' : 'Miss'
  $('rules').textContent = choices[$('action').selectedIndex].text + ' • ' + lastRoll
}
$('play').onsubmit = event => {
  event.preventDefault()
  const actor = state.roster.find(c => c.id === state.current)
  const target = state.roster.find(c => c.id === $('target').value)
  const action = choices[$('action').selectedIndex]?.name || $('customAction').value.trim()
  if (!action || !actor || actor.out || !target || target.out || state.phase !== 'active') return
  const outcome = $('outcome').value
  const damage = outcome === 'Miss' ? 0 : Number($('damage').value)
  const isSpell = ['Spells','Reaction spells'].includes(choices[$('action').selectedIndex]?.group)
  let entry = 'Round ' + state.round + ' · ' + actor.name + (isSpell ? ' casts ' : ' uses ') + action + ' against ' + target.name + '.'
  if (lastRoll) entry += ' ' + lastRoll + '.'
  if (outcome !== 'Used') entry += ' ' + outcome + '.'
  if (damage) {
    entry += ' ' + damage + ' damage.'
    if (target.hp !== null) {
      target.hp = Math.max(0,target.hp - damage)
      entry += ' ' + target.hp + ' HP left.'
    }
  }
  state.events ??= []
  state.events.push(entry)
  refresh()
}
