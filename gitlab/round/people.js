// Reads the email of each person of input.ids that input.known, the people
// read before, does not hold from the last day: GitLab's public one, or any
// one with an administrator's token. It gives the people read within a day of
// input.now, GitLab's time, by user ID, at most 200, the latest read first.
const call = require("../api.js").api(input.site)

const day = 24 * 3600 * 1000
const people = Object.assign({}, input.known)

// recent says whether a person was read within a day.
function recent(p) {
  return p && input.now - p.at < day
}

// person reads a person's email.
function person(id) {
  const u = call("GET", `/users/${id}`, { maybe: true }) || {}
  return { email: u.email || u.public_email || "", at: input.now }
}

for (const id of input.ids) if (!recent(people[id])) people[id] = person(id)
const kept = Object.entries(people).filter(([, p]) => recent(p))
kept.sort((a, b) => b[1].at - a[1].at)
return Object.fromEntries(kept.slice(0, 200))
