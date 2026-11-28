// Reads the name and email of each account of input.ids that input.known,
// the people read before, does not hold from the last day. Jira gives the
// email only where the person's privacy settings let it. It gives the people
// read within a day, at most 500, the latest read first.
const { api } = require("../api.js")

const call = api(input.site, input.email)
const day = 24 * 3600 * 1000
const now = Date.now()
const people = Object.assign({}, input.known)

// recent says whether a person was read within a day.
function recent(p) {
  return p && now - p.at < day
}

// person reads an account's name and email.
function person(id) {
  const u = call("GET", "/user", { query: { accountId: id }, maybe: true }) || {}
  return { name: u.displayName || id, email: u.emailAddress || "", at: now }
}

for (const id of input.ids) if (!recent(people[id])) people[id] = person(id)
const kept = Object.entries(people).filter(([, p]) => recent(p))
kept.sort((a, b) => b[1].at - a[1].at)
return Object.fromEntries(kept.slice(0, 500))
