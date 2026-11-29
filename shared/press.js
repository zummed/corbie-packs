// Whether a press counts, given the press and who the lookup says the presser
// is. An email, and the choice, are compared ignoring case: a choice written in
// a comment, as on Jira, is the choice it matches. The asker is an email, or a
// service and the person's ID there, as telegram:123456789.
const answer = input.answer
const who = input.who || {}

// matched gives the one of input.choices the press names, ignoring case, or undefined.
function matched(choice) {
  return input.choices.find((c) => String(c).toLowerCase() === String(choice).toLowerCase())
}

// own gives whether the presser is the asker, by their email or their ID on the service.
function own() {
  if (input.asker === "") return false
  const email = String(who.email || "").toLowerCase()
  return email === input.asker.toLowerCase() || answer.service + ":" + answer.user === input.asker
}

const choice = matched(answer.choice)
const button = choice !== undefined
const mine = own()
const scoped = (who.scopes || []).includes(input.approvers)
let tell = ""
if (button && mine) tell = "You asked for this, so someone else must answer it."
else if (button && !scoped) tell = `Only someone with the scope ${input.approvers} can answer this.`
return {
  answer,
  choice: button ? choice : answer.choice,
  by: who.name || answer.name || answer.user,
  counts: button && !mine && scoped,
  tell,
}
