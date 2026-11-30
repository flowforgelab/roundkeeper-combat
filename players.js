function playerKey(actor) {
  return 'roundkeeper.player.v1.' + actor.name.trim().toLowerCase()
}
function playerProfile(actor) {
  try {
    const profile = JSON.parse(localStorage.getItem(playerKey(actor)))
    if (profile && Array.isArray(profile.attacks)) return profile
  } catch {}
  return { ac:null, attacks:[] }
}
function storePlayer(actor, profile) {
  try {
    localStorage.setItem(playerKey(actor), JSON.stringify(profile))
    return true
  } catch {
    $('notice').textContent = 'Browser storage unavailable. Could not save this player’s attack settings.'
    return false
  }
}
function rememberAttack(actor, name, bonus, cap, mode, magicType, damageType) {
  const profile = playerProfile(actor)
  const text = name + '. Attack Roll: ' + (bonus >= 0 ? '+' : '') + bonus +
    (cap === null ? '' : '. Damage cap: ' + cap)
  const attack = { name, group:'Attacks', text, cap, mode, magicType, damageType }
  const index = profile.attacks.findIndex(a => a.name.toLowerCase() === name.toLowerCase())
  if (index < 0) profile.attacks.push(attack)
  else profile.attacks[index] = attack
  return storePlayer(actor, profile)
}
function playerCard(actor) {
  const profile = playerProfile(actor)
  const card = creatureCard({
    kind:'Player', source:'', ac:profile.ac ?? '—', hp:actor.hp ?? '—',
    details:profile.attacks.map(a => a.text).join('\n')
  })
  const editor = document.createElement('details')
  const title = document.createElement('summary')
  title.textContent = 'Player AC and attacks'
  editor.append(title)
  const ac = field(editor,'Armor class','number',profile.ac ?? '')
  ac.min = 0
  ac.onchange = () => {
    if (!ac.reportValidity()) return
    const latest = playerProfile(actor)
    latest.ac = ac.value === '' ? null : Number(ac.value)
    if (storePlayer(actor, latest)) refresh()
  }
  const form = document.createElement('form')
  const name = field(form,'Attack name','text','')
  name.required = true
  name.maxLength = 100
  const bonus = field(form,'Attack bonus','number',0)
  bonus.required = true
  const cap = field(form,'Damage cap','number','')
  cap.min = 0
  const submit = document.createElement('button')
  submit.textContent = 'Save attack'
  form.append(submit)
  form.onsubmit = event => {
    event.preventDefault()
    if (name.value.trim() && rememberAttack(actor,name.value.trim(),Number(bonus.value),cap.value === '' ? null : Number(cap.value))) refresh()
  }
  editor.append(form)
  card.append(editor)
  return card
}
