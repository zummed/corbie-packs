// Gives what the round heard as the listener sends it, and emits each in order:
//
//   answer    each answer of input.order
//   message   each comment of input.order, then each waiting issue that settled
//
// An issue settles once nobody has changed it for input.settle. Its message
// is the issue, marked opened, or when the issue does not name the bot, the
// comment that does kept with it. A message that does not name the bot is
// heard with input.overhear only, marked unaddressed. input.issues are the
// issues read, and input.people the people. It gives the issues still waiting.
const { when, history } = require("../issue.js")

const mention = `[~accountid:${input.me}]`
const issues = byKey(input.issues)

// byKey gives each issue read by its key, or throws the first read that failed.
function byKey(items) {
  const failed = items.find((i) => i.error)
  if (failed) throw new Error(failed.error)
  return Object.fromEntries(items.map((i) => [i.item, i.output]))
}

// seconds reads a length of time: a number with s, m or h.
function seconds(text) {
  const [, n, unit] = /^(\d+)(s|m|h)$/.exec(text)
  return Number(n) * { s: 1, m: 60, h: 3600 }[unit]
}

// person gives who wrote a thing, as a message or an answer names them.
function person(id) {
  const p = input.people[id]
  return { user: id, name: p.name, email: p.email }
}

// answer gives an answer, with chat, the issue it was written on.
function answer(a) {
  const asked = { service: "jira", question: a.question, chat: a.issue }
  return Object.assign(asked, person(a.from), { choice: a.choice })
}

// message gives a message on the issue key: the comment whose ID is before,
// or with before null, the issue itself.
function message(key, from, text, before, files) {
  const issue = issues[key]
  const m = { service: "jira", place: key.slice(0, key.lastIndexOf("-")), chat: key }
  Object.assign(m, person(from), { text: text.replaceAll(mention, "").trim() })
  Object.assign(m, { history: history(issue, before, input.me), complete: issue.complete })
  if (files.length) m.attachments = files
  if (!text.includes(mention)) m.unaddressed = true
  if (before === null) m.opened = true
  return m
}

// said gives a comment's message, or null when its issue is gone.
function said(c) {
  return issues[c.issue] ? message(c.issue, c.from, c.text, c.id, c.files) : null
}

// opened gives the message of a waiting issue that settled, or null.
function opened(w) {
  const issue = issues[w.chat]
  const named = issue.text.includes(mention)
  if (w.comment && !named) return said(w.comment)
  if (!named && !input.overhear) return null
  return message(w.chat, w.from, issue.text, null, issue.files)
}

// event gives an item of the order as the name and data of what is sent.
function event(o) {
  return o.answer ? ["answer", answer(o.answer)] : ["message", said(o.comment)]
}

const settle = seconds(input.settle) * 1000
const present = input.waiting.filter((w) => issues[w.chat])
// An issue with no time of change has settled.
const waits = (w) => Date.now() - when(issues[w.chat].updated) < settle
const openings = present.filter((w) => !waits(w)).map((w) => ["message", opened(w)])
const events = input.order.map(event).concat(openings)
// Each history is made a blob only now, when nothing that could fail is left.
for (const [name, data] of events.filter(([, data]) => data)) {
  if (name === "message") data.history = blobs.make(data.history)
  emit(name, data)
}
return { waiting: present.filter(waits) }
