const brewKey = 'roundkeeper.homebrew.v1'
let homebrew = []
try { homebrew = JSON.parse(localStorage.getItem(brewKey)) || [] } catch {}
let matches = []
const revisedNames = {
  Acolyte: 'Priest Acolyte', Androsphinx: 'Sphinx of Valor', Azer: 'Azer Sentinel',
  Bugbear: 'Bugbear Warrior', Centaur: 'Centaur Trooper', 'Cult Fanatic': 'Cultist Fanatic',
  'Flying Sword': 'Animated Flying Sword', 'Giant Poisonous Snake': 'Giant Venomous Snake',
  'Giant Sea Horse': 'Giant Seahorse', Gnoll: 'Gnoll Warrior', Goblin: 'Goblin Warrior',
  Gynosphinx: 'Sphinx of Lore', Hobgoblin: 'Hobgoblin Warrior', Kobold: 'Kobold Warrior',
  Merfolk: 'Merfolk Skirmisher', Minotaur: 'Minotaur of Baphomet', 'Poisonous Snake': 'Venomous Snake',
  Quipper: 'Piranha', 'Rug of Smothering': 'Animated Rug of Smothering', Sahuagin: 'Sahuagin Warrior',
  'Sea Horse': 'Seahorse', Shrieker: 'Shrieker Fungus', 'Swarm of Poisonous Snakes': 'Swarm of Venomous Snakes',
  'Swarm of Quippers': 'Swarm of Piranhas', Thug: 'Tough', Veteran: 'Warrior Veteran', "Will-o'-Wisp": 'Will-o’-Wisp'
}
function replaceMonster(combatant, revised) {
  const previous = combatant.creature
  if (combatant.name === previous.name) combatant.name = revised.name
  if (combatant.hp !== null && combatant.hp > 0) {
    combatant.hp = Math.max(0, revised.hp - (previous.hp - combatant.hp))
  }
  combatant.creature = revised
}
function migrateEncounter() {
  let changed = false
  for (const combatant of state.roster) {
    if (combatant.creature?.source !== '2014') continue
    const name = combatant.creature.name
    const revised = monsters.find(m => m.name === (revisedNames[name] || name))
    if (revised) {
      replaceMonster(combatant, revised)
      changed = true
    }
  }
  if (changed) save()
}
function replacementPicker(combatant) {
  const box = document.createElement('div')
  const label = document.createElement('label')
  label.textContent = 'Choose a 2024 replacement for ' + combatant.creature.name
  const select = document.createElement('select')
  select.append(new Option('Choose monster', ''), ...monsters.map(m => new Option(m.name)))
  label.append(select)
  box.append(label)
  button(box, 'Use replacement', () => {
    const revised = monsters.find(m => m.name === select.value)
    if (revised) { replaceMonster(combatant, revised); refresh() }
  })
  return box
}
const monsterTraitLabels = {magicType:'Magic type',weaknesses:'Weaknesses',resistances:'Resistances',immunities:'Immunities',otherStats:'Other stats'}
function creatureCard(creature) {
  const card = document.createElement('div')
  const stats = document.createElement('p')
  stats.textContent = [creature.kind, creature.source, 'AC ' + (creature.ac ?? '—'), 'HP ' + (creature.hp ?? '—'),
    creature.cr && 'CR ' + creature.cr].filter(Boolean).join(' · ')
  card.append(stats)
  if (creature.book || creature.books) {
    const source = document.createElement('small')
    source.textContent = (creature.book || creature.books.join(', ')) + (creature.page ? ', p. ' + creature.page : '')
    card.append(source)
  }
  for (const [key,label] of Object.entries(monsterTraitLabels)) {
    if (!creature[key]) continue
    const line = document.createElement('p')
    line.textContent = label + ': ' + creature[key]
    card.append(line)
  }
  if (creature.details) {
    const details = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = 'Traits and actions'
    const description = document.createElement('p')
    description.className = 'description'
    description.textContent = creature.details
    details.append(summary, description)
    card.append(details)
  }
  return card
}
function selectMonster() {
  const monster = matches[$('results').selectedIndex]
  $('selection').replaceChildren(...(monster ? [creatureCard(monster)] : []))
  $('deploy').querySelector('button').disabled = !monster
}
function searchLibrary() {
  const query = $('query').value.trim().toLowerCase()
  const source = $('edition').value
  matches = [...homebrew, ...monsters].filter(m =>
    (source === 'All sources' || source === m.source) &&
    (m.name + ' ' + m.kind + ' ' + (m.book || m.books?.join(' ') || '')).toLowerCase().includes(query)
  ).sort((a,b) => a.name.localeCompare(b.name) || b.source.localeCompare(a.source))
  $('results').replaceChildren(...matches.map(m => new Option(m.name + ' · ' + (m.book || m.source))))
  $('results').selectedIndex = matches.length ? 0 : -1
  $('matches').textContent = matches.length ? matches.length + ' matching entries' : 'No matches. Try another name or create a homebrew creature.'
  selectMonster()
}
$('query').oninput = searchLibrary
$('edition').onchange = searchLibrary
$('results').onchange = selectMonster
$('deploy').onsubmit = event => {
  event.preventDefault()
  const monster = matches[$('results').selectedIndex]
  if (!monster || state.phase === 'ended') return
  addCombatant(monster.name, Number($('monsterRoll').value), monster)
  refresh()
  $('matches').textContent = monster.name + ' added to combat.'
}
$('moreActions').onclick = () => $('brew').elements.actionsPerTurn.stepUp()
$('brew').onsubmit = event => {
  event.preventDefault()
  const form = event.target
  const data = Object.fromEntries([...new FormData(form)].map(([key,value]) => [key,value.trim()]))
  if (!data.name) { form.elements.name.focus(); return }
  const creature = { ...data, actionsPerTurn:Number(data.actionsPerTurn), hp: Number(data.hp), ac: Number(data.ac), source: 'Homebrew' }
  const updated = [...homebrew, creature]
  try { localStorage.setItem(brewKey, JSON.stringify(updated)) }
  catch { $('notice').textContent = 'Could not save the creature in this browser.'; return }
  homebrew = updated
  form.reset()
  $('maker').open = false
  $('edition').value = 'Homebrew'
  $('query').value = creature.name
  searchLibrary()
  $('results').selectedIndex = matches.indexOf(creature)
  selectMonster()
  $('matches').textContent = creature.name + ' saved to your library.'
}
migrateEncounter()
searchLibrary()
render()
