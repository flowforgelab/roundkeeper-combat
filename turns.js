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
  for (const name of creature?.catalogSpells || []) {
    const spell = playerSpells.find(s => s.name.toLowerCase() === name.toLowerCase())
    actions.push(spell || {name, group:'Spells', text:name})
  }
  if (creature?.source === '2024' && !creature.book) actions.push(...(monsterSpells[creature.name] || []))
  if (creature?.source === 'Homebrew') {
    for (const name of (creature.spells || '').split('\n').map(line => line.trim()).filter(Boolean)) {
      actions.push(savedSpellAction(name) || { name, group:'Spells', text:name })
    }
  }
  return actions
}
const damageTypes = 'acid bludgeoning cold fire force lightning necrotic piercing poison psychic radiant slashing thunder'.split(' ')
$('damageTypes').replaceChildren(...damageTypes.map(type => new Option(type)))
function configureDamageTypes(choice) {
  const spell = choice?.group === 'Spells' || choice?.group === 'Reaction spells'
  const text = (spell && playerSpells.find(s => s.name === choice.name)?.text) || choice?.text || ''
  const hit = text.match(/\b(?:Hit|Failure):\s*([^.]+)/i)?.[1] || text
  const types = [...new Set([...hit.toLowerCase().matchAll(/\b(\w+) damage\b/g)]
    .map(match => match[1]).filter(type => damageTypes.includes(type)))]
  const split = types.length > 1 && /\bplus\b/i.test(hit) && !/\bor\b/i.test(hit)
  const magic = $('magicType').value.trim().toLowerCase()
  $('damageType').value = choice?.damageType || (types.length === 1 || split ? types[0] : '') || (damageTypes.includes(magic) ? magic : '')
  $('damageParts').replaceChildren()
  if (split) for (const type of types.slice(1)) {
    const amount = field($('damageParts'), 'Of total, ' + type + ' damage', 'number', '')
    amount.dataset.type = type
    amount.min = 0
    amount.required = true
  }
}
function applyDefense(amount, type, creature) {
  const normalize = value => value.trim().toLowerCase().replace(/\s+damage$/, '')
  const key = normalize(type)
  const reference = creature?.source === '2024' && monsters.find(m => m.name === creature.name)
  const has = trait => key && (creature?.[trait] ?? reference?.[trait] ?? '').split(/[,;\n]/).some(value => normalize(value) === key)
  if (has('immunities')) return 0
  const resisted = has('resistances') ? Math.floor(amount / 2) : amount
  return has('weaknesses') ? resisted * 2 : resisted
}
function filterHealingTargets() {
  const select = $('healTo')
  const previous = select.value
  const query = $('healSearch').value.trim().toLowerCase()
  const matches = state.roster.filter(c => c.name.toLowerCase().includes(query))
  select.replaceChildren(...matches.map(c => new Option(c.name,c.id)))
  const preferred = matches.find(c => c.id === previous) || matches.find(c => c.id === state.current)
  if (preferred) select.value = preferred.id
  select.required = true
}
$('healSearch').oninput = filterHealingTargets
function spellRoll(choice) {
  if (!choice || choice.cap != null || !['Spells','Reaction spells','Homebrew spells'].includes(choice.group)) return null
  if (choice.group !== 'Homebrew spells') {
    const roll = choice.roll || playerSpells.find(spell => spell.name.toLowerCase() === choice.name.toLowerCase())?.roll
    if (roll) return roll
  }
  // A recorded homebrew effect may specify dice even when its cap field was left empty.
  const dice = [...choice.text.matchAll(/\b(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?\s+(?:[a-z]+\s+)?damage\b/gi)]
  if (dice.length !== 1) return null
  const [,count,sides,sign,bonus] = dice[0]
  return {level:0, dice:Number(count)*Number(sides),flat:Number(bonus || 0)*(sign === '-' ? -1 : 1),
    attack:/attack roll|spell attack/i.test(choice.text),half:/half (?:as much |the )?damage/i.test(choice.text)}
}
function configureCastLevel(choice) {
  const roll = spellRoll(choice)
  const selector = $('castLevel')
  selector.replaceChildren()
  $('castLevelLabel').hidden = !roll
  if (!roll) return
  $('castLevelTitle').textContent = roll.cantrip ? 'Caster level' : 'Casting level'
  const levels = roll.cantrip ? [1,5,11,17] : [roll.level]
  if (roll.step) for (let n = roll.level + 1; n <= 9; n++) levels.push(n)
  for (const level of levels) selector.add(new Option(level ? 'Level ' + level : 'Base effect', level))
  // Monster spellcasting entries list the level used by that creature.
  const printed = choice.text.match(/· Level (\d+) ·/)
  if (printed && levels.includes(Number(printed[1]))) selector.value = printed[1]
  selector.add(new Option('DM override','manual'))
}
function calculatedSpellCap(choice, outcome) {
  const roll = spellRoll(choice)
  if (!roll || $('castLevel').value === 'manual') return null
  const level = Number($('castLevel').value)
  const tiers = roll.cantrip ? [5,11,17].filter(n => level >= n).length : 0
  const dice = roll.dice * (1 + tiers) + (roll.step || 0)*Math.max(0,level-roll.level)
  const total = dice * (roll.attack && outcome === 'Critical hit' ? 2 : 1) + roll.flat
  if (outcome === 'Save succeeded') return roll.half ? Math.floor(total/2) : 0
  return Math.max(0,total)
}
$('castLevel').onchange = updateDamageLimit
function spellLimitKey(choice) {
  if (!choice || !['Spells','Reaction spells','Homebrew spells'].includes(choice.group)) return null
  return 'roundkeeper.spellLimit.v1.' + (choice.id || choice.name)
}
function updateAction() {
  const choice = choices[$('action').selectedIndex]
  $('rules').textContent = choice?.text || ''
  $('customLabel').hidden = Boolean(choice)
  $('customAction').required = !choice
  $('customBonusLabel').hidden = Boolean(choice) || Boolean(state.roster.find(c => c.id === state.current)?.creature)
  $('attackRoll').hidden = !attackBonus()
  $('damage').setCustomValidity('')
  $('damage').value = ''
  $('outcome').value = 'Used'
  lastRoll = ''
  $('magicType').value = choice?.magicType || state.roster.find(c=>c.id===state.current)?.creature?.magicType || ''
  configureCastLevel(choice)
  configureDamageTypes(choice)
  $('effectMode').value = choice?.mode || 'damage'
  $('healing').value = ''
  $('limit').value = ''
  const limitKey = spellLimitKey(choice)
  if (limitKey) {
    try { $('limit').value = localStorage.getItem(limitKey) || '' } catch {}
  }
  updateDamageLimit()
}
function listedMaximum(text, outcome) {
  if (outcome === 'Miss') return 0
  const hit = text.match(/\b(Hit|Failure):\s*([^.]+)/i)
  if (!hit) return null
  const damageParts = [...hit[2].matchAll(/(\d+)\s*(?:\((\d+)d(\d+)(?:\s*([+-])\s*(\d+))?\))?\s+[a-z]+ damage/gi)]
  if (!damageParts.length || /\bor\b/i.test(hit[2])) return null
  const critical = outcome === 'Critical hit' && hit[1].toLowerCase() === 'hit'
  const total = damageParts.reduce((sum,[,fixed,count,sides,sign,bonus]) => {
    if (!count) return sum + Number(fixed)
    return sum + Number(count)*Number(sides)*(critical ? 2 : 1) + (sign === '-' ? -1 : 1)*Number(bonus || 0)
  }, 0)
  if (outcome === 'Save succeeded') return /Success: Half damage/i.test(text) ? Math.floor(total/2) : null
  return Math.max(0,total)
}
function updateDamageLimit() {
  const choice = choices[$('action').selectedIndex]
  const max = $('outcome').value === 'Miss' ? 0 : choice?.cap ?? calculatedSpellCap(choice, $('outcome').value) ?? listedMaximum(choice?.text || '', $('outcome').value)
  const mode = $('effectMode').value
  $('damage').setCustomValidity('')
  const healing = mode !== 'damage'
  $('healing').disabled = $('healTo').disabled = !healing
  $('damageTypeLabel').hidden = $('damageParts').hidden = mode === 'heal'
  for (const part of $('damageParts').querySelectorAll('input')) part.disabled = mode === 'heal' || !Number($('damage').value) || $('outcome').value === 'Miss'
  $('healSearchLabel').hidden = !healing
  $('healToLabel').hidden = $('healingLabel').hidden = !healing
  $('targetLabel').hidden = $('target').disabled = mode === 'heal'
  $('damage').parentElement.hidden = $('damage').disabled = mode === 'heal'
  $('limitField').hidden = $('limit').disabled = max !== null || mode === 'heal'
  const cap = max ?? Number($('limit').value)
  $('damage').max = String(cap)
  $('damageLabel').textContent = 'Damage (max ' + cap + ')'
  if (cap === 0 && max === 0) $('damage').value = '0'
}
$('effectMode').onchange = updateDamageLimit
$('damage').oninput = () => { $('damage').setCustomValidity(''); updateDamageLimit() }
$('damageParts').oninput = () => $('damage').setCustomValidity('')
$('limit').oninput = updateDamageLimit
$('outcome').onchange = updateDamageLimit
function attackBonus() {
  if (!$('customBonusLabel').hidden && $('customBonus').reportValidity()) return [null, Number($('customBonus').value)]
  return choices[$('action').selectedIndex]?.text.match(/Attack Roll:\s*([+-]\d+)/i)
}
function fillTurnChoices(actor) {
  const query = $('turnSearch').value.trim().toLowerCase()
  choices = actor.creature ? actionsFor(actor.creature) : [
    ...playerProfile(actor).attacks, ...spellbook.map(spellAction), ...playerSpells
  ]
  for (const id of actor.spellIds || []) {
    const spell = spellbook.find(item => item.id === id)
    if (spell && !choices.some(choice => choice.id === id)) choices.push(spellAction(spell))
  }
  choices = choices.filter(choice => choice.name.toLowerCase().includes(query))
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
}
$('turnSearch').oninput = () => {
  const actor = state.roster.find(c => c.id === state.current)
  if (!actor) return
  fillTurnChoices(actor)
  updateAction()
}
function renderTurn() {
  const actor = state.roster.find(c => c.id === state.current)
  const active = state.phase === 'active' && actor && !actor.out
  $('turnPanel').hidden = !active
  if (active) {
    $('turnActor').textContent = actor.name + '’s action' + (actionsAllowed(actor) > 1 ? ' · ' + ((state.used || 0) + 1) + ' of ' + actionsAllowed(actor) : '')
    $('extraAction').hidden = actor.creature?.source !== 'Homebrew'
    $('turnSearchLabel').hidden = Boolean(actor.creature)
    $('turnSearch').value = ''
    fillTurnChoices(actor)
    const targets = state.roster.filter(c => !c.out && c !== actor)
    $('target').replaceChildren(...targets.map(c => new Option(c.name,c.id)), new Option(actor.name + ' (self)',actor.id))
    const prepared = choices.findIndex(c => (c.id || c.name) === actor.preparedAction)
    if (prepared >= 0) $('action').selectedIndex = prepared
    $('healSearch').value = ''
    $('healTo').replaceChildren()
    filterHealingTargets()
    $('customAction').value = ''
    $('customBonus').value = 0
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
$('target').onchange = () => {
  lastRoll = ''
  $('outcome').value = 'Used'
  $('rules').textContent = choices[$('action').selectedIndex]?.text || ''
  updateDamageLimit()
}
$('attackRoll').onclick = () => {
  const bonus = Number(attackBonus()[1])
  const die = 1 + Math.floor(Math.random()*20)
  const target = state.roster.find(c => c.id === $('target').value)
  const ac = target.creature ? target.creature.ac : playerProfile(target).ac
  lastRoll = 'Attack ' + die + ' + ' + bonus + ' = ' + (die + bonus)
  if (ac != null) lastRoll += ' vs AC ' + ac
  $('outcome').value = die === 20 ? 'Critical hit' : die === 1 ? 'Miss' : ac == null ? 'Used' : die + bonus >= ac ? 'Hit' : 'Miss'
  updateDamageLimit()
  $('rules').textContent = choices[$('action').selectedIndex].text + ' • ' + lastRoll
}
$('extraAction').onclick = () => {
  state.extra = (state.extra || 0) + 1
  save()
  const actor = state.roster.find(c => c.id === state.current)
  $('turnActor').textContent = actor.name + '’s action · ' + ((state.used || 0) + 1) + ' of ' + actionsAllowed(actor)
}
function animateAction(actor, target, isSpell, outcome) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const seats = $('table').querySelectorAll('.seat')
  const source = seats[actor.seat]
  const destination = seats[target.seat]
  if (!source || !destination || !source.animate) return
  const from = source.getBoundingClientRect()
  const to = destination.getBoundingClientRect()
  const dx = to.left + to.width / 2 - from.left - from.width / 2
  const dy = to.top + to.height / 2 - from.top - from.height / 2
  const distance = Math.hypot(dx, dy) || 1
  const color = isSpell ? '#a195c0' : '#bf9859'
  source.animate([{ translate:'0 0' }, { translate:(4*dx/distance)+'px '+(4*dy/distance)+'px' }, { translate:'0 0' }], 220)
  if (source !== destination) {
    const table = $('table')
    const bounds = table.getBoundingClientRect()
    const spark = document.createElement('span')
    spark.className = 'action-spark'
    spark.setAttribute('aria-hidden', 'true')
    spark.style.left = (from.left + from.width/2 - bounds.left) + 'px'
    spark.style.top = (from.top + from.height/2 - bounds.top) + 'px'
    spark.style.backgroundColor = color
    table.append(spark)
    const reach = outcome === 'Miss' ? 0.8 : 1
    const flight = spark.animate([
      { translate:'0 0', opacity:0 },
      { opacity:0.85, offset:0.25 },
      { translate:(dx*reach)+'px '+(dy*reach)+'px', opacity:0 }
    ], { duration:310, easing:'ease-out' })
    flight.onfinish = flight.oncancel = () => spark.remove()
  }
  if (outcome !== 'Miss') {
    const pulse = [{ boxShadow:'inset 0 0 0 2px '+color }, { boxShadow:'inset 0 0 0 2px transparent' }]
    destination.animate(pulse, { duration:260, delay:source === destination ? 0 : 180 })
    $(target.id)?.animate(pulse, 350)
  }
}
$('play').onsubmit = event => {
  event.preventDefault()
  const actor = state.roster.find(c => c.id === state.current)
  const mode = $('effectMode').value
  const healed = state.roster.find(c => c.id === $('healTo').value)
  const target = mode === 'heal' ? healed : state.roster.find(c => c.id === $('target').value)
  const healing = mode === 'damage' ? 0 : Number($('healing').value)
  if (!Number.isSafeInteger(healing) || healing < 0 || (mode !== 'damage' && !healed)) return
  const action = choices[$('action').selectedIndex]?.name || $('customAction').value.trim()
  if (!action || !actor || actor.out || !target || (target.out && mode !== 'heal') || state.phase !== 'active') return
  const outcome = $('outcome').value
  const damage = outcome === 'Miss' || mode === 'heal' ? 0 : Number($('damage').value)
  updateDamageLimit()
  if (!$('play').reportValidity() || !Number.isSafeInteger(damage) || damage > Number($('damage').max)) return
  const parts = [...$('damageParts').querySelectorAll('input:not(:disabled)')].map(input => ({type:input.dataset.type, amount:Number(input.value)}))
  const remaining = damage - parts.reduce((sum,part) => sum + part.amount, 0)
  if (remaining < 0) {
    $('damage').setCustomValidity('Damage portions cannot exceed the total damage.')
    $('damage').reportValidity()
    return
  }
  const type = $('damageType').value.trim() || $('magicType').value.trim()
  parts.unshift({type, amount:remaining})
  if (!actor.creature && !choices[$('action').selectedIndex]) {
    const cap = $('limit').value === '' ? null : Number($('limit').value)
    if (!rememberAttack(actor, action, Number($('customBonus').value), cap, mode, $('magicType').value.trim(), type)) return
  }
  const isSpell = ['Spells','Reaction spells','Homebrew spells'].includes(choices[$('action').selectedIndex]?.group)
  let entry = 'Round ' + state.round + ' · ' + actor.name + (isSpell ? ' casts ' : ' uses ') + action + (mode === 'heal' ? ' on ' : ' against ') + target.name + '.'
  if ($('magicType').value.trim()) entry += ' Magic: ' + $('magicType').value.trim() + '.'
  if (lastRoll) entry += ' ' + lastRoll + '.'
  if (outcome !== 'Used') entry += ' ' + outcome + '.'
  const beforeHP = target.hp
  if (damage) {
    let applied = 0
    for (const part of parts.filter(part => part.amount > 0)) {
      const adjusted = applyDefense(part.amount, part.type, target.creature)
      applied += adjusted
      entry += ' ' + part.amount + (part.type ? ' ' + part.type : '') + ' damage' +
        (adjusted !== part.amount ? ' → ' + adjusted + ' after defenses.' : '.')
    }
    if (target.hp !== null) {
      target.hp = Math.max(0,target.hp - applied)
      entry += ' ' + target.hp + ' HP left.'
    }
  }
  const hpLost = beforeHP - target.hp
  let hpGained = 0
  if (healing) {
    if (healed.hp === null) entry += ' ' + healed.name + ' receives ' + healing + ' healing (HP untracked).'
    else {
      const maxHP = healed.maxHP ?? healed.creature?.hp ?? Infinity
      hpGained = Math.max(0, Math.min(healing, maxHP - healed.hp))
      healed.hp += hpGained
      entry += ' ' + healed.name + ' regains ' + hpGained + ' HP (' + healed.hp + ' HP).'
    }
  }
  state.events ??= []
  const limitKey = spellLimitKey(choices[$('action').selectedIndex])
  if (limitKey && !$('limit').disabled && $('limit').value !== '') {
    try { localStorage.setItem(limitKey, $('limit').value) }
    catch { $('notice').textContent = 'Browser storage unavailable. Spell cap could not be saved.' }
  }
  state.events.push(entry)
  state.history.push({ ...turnSnapshot(), resolved:true, target:target.id, hpLost, healed:healed?.id, hpGained })
  state.used = (state.used || 0) + 1
  if (state.used >= actionsAllowed(actor)) advanceTurn()
  refresh()
  animateAction(actor, target, isSpell, outcome)
}
