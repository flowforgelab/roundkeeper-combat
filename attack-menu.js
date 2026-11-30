let attackingPlayer
let menuChoices = []
function showAttackChoices() {
  const query = $('attackSearch').value.trim().toLowerCase()
  menuChoices = [...playerProfile(attackingPlayer).attacks, ...spellbook.map(spellAction), ...playerSpells]
    .filter(item => item.name.toLowerCase().includes(query))
    .sort((a,b) => Number(b.name.toLowerCase() === query) - Number(a.name.toLowerCase() === query))
  $('attackOptions').replaceChildren(...menuChoices.map(item => new Option(item.name + ' · ' + item.group)))
  $('attackOptions').selectedIndex = menuChoices.length ? 0 : -1
  showAttackDescription()
}
function showAttackDescription() {
  const choice = menuChoices[$('attackOptions').selectedIndex]
  $('attackPreview').textContent = choice?.text || 'No matches. You can create a homebrew spell below.'
  $('useChoice').disabled = !choice
}
function openAttack(actor) {
  attackingPlayer = actor
  $('attackTitle').textContent = actor.name + ' · Attack'
  $('attackSearch').value = ''
  $('attackMessage').textContent = ''
  $('quickMaker').open = false
  $('quickFormSlot').append($('spellForm'))
  $('spellForm').reset()
  $('spellForm').querySelector('button').textContent = 'Save and use spell'
  showAttackChoices()
  $('attackMenu').showModal()
  $('attackSearch').focus()
}
function usePlayerChoice(choice) {
  const actor = attackingPlayer
  if (!actor || !choice) return
  if (choice.id) {
    const profile = playerProfile(actor)
    profile.spellIds ??= []
    if (!profile.spellIds.includes(choice.id)) profile.spellIds.push(choice.id)
    if (!storePlayer(actor, profile)) return
  }
  actor.preparedAction = choice.id || choice.name
  $('attackMenu').close()
  if (state.phase === 'setup' && nextTurn()?.id === actor.id) advanceTurn()
  refresh()
  if (state.current === actor.id && state.phase === 'active') {
    $('target').focus()
    $('turnPanel').scrollIntoView({block:'center'})
  } else {
    $('notice').textContent = choice.name + ' is ready for ' + actor.name + '’s turn.'
  }
}
$('attackSearch').oninput = showAttackChoices
$('attackOptions').onchange = showAttackDescription
$('useChoice').onclick = () => usePlayerChoice(menuChoices[$('attackOptions').selectedIndex])
$('closeAttack').onclick = () => $('attackMenu').close()
$('attackMenu').onclose = () => {
  $('teach').before($('spellForm'))
  $('spellForm').querySelector('button').textContent = 'Save spell'
  fillSpellForm()
  attackingPlayer = null
}
