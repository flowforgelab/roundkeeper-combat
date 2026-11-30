const spellKey = 'roundkeeper.spells.v1'
let spellbook = []
try { spellbook = JSON.parse(localStorage.getItem(spellKey)) || [] } catch {}

function spellAction(spell) {
  const level = spell.level ? 'Level ' + spell.level : 'Cantrip'
  return { id:spell.id, name:spell.name, group:'Homebrew spells', mode:spell.mode, magicType:spell.magicType, cap:spell.cap, text:level + ' · ' + spell.effect }
}
function savedSpellAction(name) {
  const spell = spellbook.find(item => item.name.toLowerCase() === name.toLowerCase())
  return spell && spellAction(spell)
}
function renderCasters() {
  const select = $('caster')
  const previous = select.value
  select.replaceChildren(...state.roster.map(c => new Option(c.name,c.id)))
  if (state.roster.some(c => c.id === previous)) select.value = previous
  $('teach').hidden = !$('spellList').value || !state.roster.length || state.phase === 'ended'
}
function fillSpellForm() {
  const spell = spellbook.find(item => item.id === $('spellList').value)
  const fields = $('spellForm').elements
  fields.name.value = spell?.name || ''
  fields.level.value = spell?.level || 0
  fields.magicType.value = spell?.magicType || ''
  fields.mode.value = spell?.mode || 'damage'
  fields.effect.value = spell?.effect || ''
  fields.cap.value = spell?.cap ?? ''
  $('spellStatus').textContent = ''
  renderCasters()
}
function listSpells(selected = '') {
  if (selected) $('brewSearch').value = ''
  const query = $('brewSearch').value.trim().toLowerCase()
  const visible = spellbook.filter(s => s.name.toLowerCase().includes(query))
  $('spellList').replaceChildren(new Option('Create a new spell',''), ...visible.map(s => new Option(s.name,s.id)))
  $('spellList').value = selected || (query ? visible[0]?.id || '' : '')
  fillSpellForm()
}
$('brewSearch').oninput = () => listSpells()
$('spellList').onchange = fillSpellForm
$('spellForm').onsubmit = event => {
  event.preventDefault()
  const fields = event.target.elements
  const name = fields.name.value.trim()
  const effect = fields.effect.value.trim()
  if (!name || !effect) { $('spellStatus').textContent = 'Enter a spell name and effect.'; return }
  const quick = $('attackMenu').open
  const feedback = quick ? $('attackMessage') : $('spellStatus')
  const id = (!quick && $('spellList').value) || crypto.randomUUID()
  if (spellbook.some(s => s.id !== id && s.name.toLowerCase() === name.toLowerCase())) {
    feedback.textContent = 'Select the existing spell to edit it, or choose another name.'
    return
  }
  const spell = { id, name, effect, magicType:fields.magicType.value.trim(), mode:fields.mode.value, level:Number(fields.level.value), cap:fields.cap.value === '' ? null : Number(fields.cap.value) }
  const updated = [...spellbook.filter(s => s.id !== id), spell].sort((a,b) => a.name.localeCompare(b.name))
  try { localStorage.setItem(spellKey, JSON.stringify(updated)) }
  catch { feedback.textContent = 'Browser storage unavailable. Your spell could not be saved.'; return }
  spellbook = updated
  listSpells(id)
  if (quick) { usePlayerChoice(spellAction(spell)); return }
  renderTurn()
  $('spellStatus').textContent = name + ' saved.'
}
$('teach').onsubmit = event => {
  event.preventDefault()
  const actor = state.roster.find(c => c.id === $('caster').value)
  const spell = spellbook.find(s => s.id === $('spellList').value)
  if (!actor || !spell || state.phase === 'ended') return
  actor.spellIds ??= []
  if (!actor.spellIds.includes(spell.id)) actor.spellIds.push(spell.id)
  refresh()
  $('spellStatus').textContent = actor.name + ' can cast ' + spell.name + '.'
}
listSpells()
