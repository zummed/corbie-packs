// Reads one issue of a round of the GitLab listener, input.item as changes
// gave it, and gives what translate needs of it:
//
//   issue     the issue, read again when it was not listed; null once it is gone
//   fields    its labels, milestone and state, as the next round compares them
//   notes     its public and system notes, oldest first, from the 21 public ones
//             before input.from or before the note its waiting names
//   whole     true when notes start at the issue's first
//   events    the events of each field changed since the issue was last read
//   people    the email of each person who wrote a note or made an event since
//             input.from, by ID, but those in input.people
//   limit     what GitLab last said of how many more calls it takes
const call = require("../api.js").api(input.site)
const { issuePath, brief, isPublic } = require("../issue.js")

const item = input.item
const path = issuePath(item.project, item.iid)

// who gives what the listener keeps of a person GitLab gave.
function who(user) {
  return user ? { id: user.id, username: user.username, name: user.name } : {}
}

// issue gives the issue as it was listed, or as GitLab gives it now.
function issue() {
  if (item.issue) return item.issue
  const is = call("GET", path, { maybe: true })
  return is && brief(is, item.project)
}

// fields gives an issue's labels, sorted, its milestone's ID and its state.
function fields(is) {
  const milestone = is.milestone ? is.milestone.id : null
  return { labels: is.labels.slice().sort(), milestone, state: is.state }
}

// note gives what the listener keeps of a note.
function note(n) {
  const { id, body, created_at, system } = n
  return { id, body, author: who(n.author), created_at, system }
}

// at gives the time a note or an event was made.
function at(n) {
  return Date.parse(n.created_at)
}

// mark gives the time before which notes are only history: the window's start,
// or the waited note's time when it is earlier. It is null while the waited
// note is not read yet.
function mark(notes) {
  if (!item.waited) return input.from
  const waited = notes.find((n) => n.id === item.waited)
  return waited ? Math.min(input.from, at(waited)) : null
}

// enough says whether notes, newest first, reach back past the mark, and hold
// 21 public notes before it, or have taken five pages.
function enough(notes, pages) {
  const before = mark(notes)
  if (before === null || !notes.length || at(notes[notes.length - 1]) >= before) return false
  return pages >= 5 || notes.filter((n) => isPublic(n) && at(n) < before).length >= 21
}

// kept gives, oldest first, what history needs of notes read newest first:
// those since the mark, and the 21 public notes before it.
function kept(notes) {
  const before = mark(notes) ?? -Infinity
  const history = notes.filter((n) => isPublic(n) && at(n) < before).slice(0, 21)
  return notes.filter((n) => at(n) >= before).concat(history).reverse()
}

// notes gives the issue's public and system notes, as kept gives them, and
// whether they reach back to the first.
function notes() {
  const got = []
  const query = { sort: "desc", order_by: "created_at", per_page: "100" }
  for (let page = 1; ; page++) {
    const list = call("GET", `${path}/notes`, { query: { ...query, page: String(page) } })
    got.push(...list.filter((n) => n.system || isPublic(n)).map(note))
    if (list.length < 100) return { notes: kept(got), whole: true }
    if (enough(got, page)) return { notes: kept(got), whole: false }
  }
}

// events gives an issue's resource events of a kind made since since. GitLab
// gives them oldest first, so the last pages are read.
function events(kind, since) {
  const address = `${path}/resource_${kind}_events`
  const query = (page) => ({ per_page: "100", page: String(page) })
  const get = (page) => call("GET", address, { query: query(page), whole: true })
  const first = get(1)
  let page = Number(first.headers["x-total-pages"]) || 1
  let found = page === 1 ? first.body : get(page).body
  while (page > 1 && found.length && at(found[0]) >= since) {
    page--
    found = (page === 1 ? first.body : get(page).body).concat(found)
  }
  return found.filter((e) => at(e) >= since).map(event)
}

// event gives what the listener keeps of a resource event.
function event(e) {
  const { id, created_at, action, state } = e
  const label = e.label ? { name: e.label.name } : null
  const milestone = e.milestone ? { title: e.milestone.title } : null
  return { id, created_at, user: who(e.user), action, state, label, milestone }
}

// changes gives the events of each field that differs from the issue as last
// read, or of every field of an issue not read before, made since it was read.
// An opened issue, or one not listed, has none.
//
// UNVERIFIED: that adding or removing a label, or setting a milestone, moves
// the issue's updated_at, so that the issue is listed at all. GitLab's
// documentation does not say, and it is not yet checked on a GitLab.
function changes(is) {
  const was = item.was
  if (!item.issue || item.opened) return {}
  const since = Math.max(input.from, was ? was.at : 0)
  const out = {}
  if (!was || JSON.stringify(was.labels) !== JSON.stringify(is.labels)) {
    out.label = events("label", since)
  }
  if (!was || was.milestone !== is.milestone) out.milestone = events("milestone", since)
  if (!was || was.state !== is.state) out.state = events("state", since)
  return out
}

// people gives the email of each person who wrote or did something since the
// window began, by ID: GitLab's public one, or any one with an administrator's
// token.
function people(is, read, changed) {
  const made = read.filter((n) => at(n) >= input.from).map((n) => n.author)
  const users = [is.author, ...made, ...Object.values(changed).flat().map((e) => e.user)]
  const ids = users.filter((u) => u.id !== undefined).map((u) => String(u.id))
  const out = {}
  for (const id of new Set(ids.filter((id) => !input.people.includes(id)))) {
    const u = call("GET", `/users/${id}`, { maybe: true }) || {}
    out[id] = u.email || u.public_email || ""
  }
  return out
}

const is = issue()
if (!is) return { issue: null, limit: call.limit }
const current = fields(is)
const { notes: read, whole } = notes()
const changed = changes(current)
const found = people(is, read, changed)
const out = { issue: is, fields: current, notes: read, whole, events: changed, people: found }
return Object.assign(out, { limit: call.limit })
