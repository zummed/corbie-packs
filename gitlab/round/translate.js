// Translates a round of the GitLab listener: emits a message or an answer for
// each comment, opened issue and change read gave, in the order they happened,
// and gives { cursor, rest }, the cursor the next round starts from and how
// long to wait for it. The cursor:
//
//   since      GitLab's time when the round started
//   start      two minutes before the first round started; nothing before it is read
//   iids       the highest issue IID seen, by project
//   seen       the notes and events already heard that the next round reads again
//   issues     each issue's labels, milestone and state when last read
//   people     each person's email, by user ID, kept a day
//   waiting    the opened issues not heard until nobody has changed them for settle
//   questions  the question waiting on each issue, from the bot's own comments
//
// A quiet round emits nothing, so that what it read is not heard again. Each
// list in the cursor is bounded, to stay far below the 256 KiB a job's output
// may hold. Messages are emitted last, when nothing is left to fail: a round
// that fails keeps the old cursor, and the next one hears the same again.
const { attachments, isPublic, asked, closed, unmarked } = require("../issue.js")

const round = input.changes
const before = input.cursor || {}
const bot = round.bot
const seen = new Set(before.seen || [])
const seenNext = []
const issues = Object.assign({}, before.issues)
const questions = Object.assign({}, before.questions)
const waiting = (before.waiting || []).slice()
const people = Object.fromEntries(Object.entries(before.people || {})
  .filter(([, p]) => round.now - p.at < 86400000))
const heard = []
const username = bot.username.replace(/[.\-]/g, "\\$&")
const mention = new RegExp(`(^|[^\\w@])@${username}(?![\\w-]|\\.[\\w-]) ?`, "g")

// names says whether a text names the bot, as GitLab takes it.
function names(text) {
  return String(text).search(mention) >= 0
}

// unnamed gives a text without the bot's name.
function unnamed(text) {
  return String(text).replace(mention, "$1").trim()
}

// at gives the time a note or an event was made.
function at(x) {
  return Date.parse(x.created_at)
}

// fresh says whether a note or an event is new to this round, by its key, and
// keeps the key for the next round when that one reads it again.
function fresh(key, when) {
  if (when >= round.next) seenNext.push(key)
  return !seen.has(key)
}

// person gives what a message holds of who wrote it.
function person(author) {
  const user = String(author.id)
  const out = { user, name: author.name || author.username, email: people[user]?.email ?? "" }
  if (author.id === bot.id) out.own = true
  return out
}

// say keeps a message or an answer, to be emitted in the order things happened.
function say(when, event, data) {
  heard.push({ when, event, data: Object.assign({ service: "gitlab" }, data) })
}

// opening gives an issue's title and description, as a message holds them.
function opening(issue) {
  return `${issue.title}\n\n${issue.description}`
}

// latest gives the latest entries, at most 20 and 8000 characters.
function latest(entries) {
  let size = 0
  let kept = 0
  while (kept < Math.min(entries.length, 20)) {
    const line = entries[entries.length - 1 - kept].line
    if (size + line.length > 8000) break
    size += line.length
    kept++
  }
  return entries.slice(entries.length - kept)
}

// thread gives a message's history and whether it is complete: for a comment,
// the issue and the public comments before it; for an opened issue, its public
// comments. The bot's own are said by "you".
function thread(read, note) {
  const { issue } = read
  const earlier = (n) => !note || at(n) < at(note) || (at(n) === at(note) && n.id < note.id)
  const entry = (author, text) => {
    const line = `${author.id === bot.id ? "you" : author.username}: ${text}`
    return { line, attachments: attachments(text, issue.project) }
  }
  const first = note ? [entry(issue.author, opening(issue))] : []
  const notes = read.notes.filter((n) => isPublic(n) && earlier(n))
  const entries = first.concat(notes.map((n) => entry(n.author, n.body)))
  const kept = latest(entries)
  return { history: blobs.make(kept), complete: read.whole && kept.length === entries.length }
}

// comment keeps a message for a comment, or for an opened issue with no note,
// marked opened: one that names the bot, the bot's own, and with overhear any
// other, marked unaddressed.
function comment(read, note) {
  const { issue } = read
  const said = note ? unmarked(note.body) : opening(issue)
  const who = person(note ? note.author : issue.author)
  const addressed = who.own || names(said)
  if (round.quiet || (!addressed && !input.overhear)) return
  const text = unnamed(said)
  const where = { place: issue.project, chat: `${issue.project}#${issue.iid}` }
  const m = Object.assign(where, who, { text }, thread(read, note))
  const files = attachments(text, issue.project)
  if (files.length) m.attachments = files
  if (!addressed) m.unaddressed = true
  if (!note) m.opened = true
  say(note ? at(note) : Date.parse(issue.created_at), "message", m)
}

// change keeps a message for a change to an issue.
function change(read, x, author, kind, text) {
  if (round.quiet) return
  const { project, iid } = read.issue
  const m = Object.assign({ place: project, chat: `${project}#${iid}` }, person(author))
  say(at(x), "message", Object.assign(m, { text, change: kind }))
}

// question keeps the question a comment of the bot's opens or closes.
function question(chat, n) {
  const q = asked.exec(n.body)
  const choices = q && q[2].trim().split(" ").map(decodeURIComponent)
  if (q) questions[chat] = { key: q[1], choices, at: round.now }
  const c = closed.exec(n.body)
  if (c && questions[chat] && questions[chat].key === c[1]) delete questions[chat]
}

// answered keeps an answer for a comment that is only a choice, in any case,
// while a question waits on the issue, and says whether it was one.
function answered(chat, n) {
  const q = questions[chat]
  const said = unnamed(n.body).replace(/[.!]+$/, "").toLowerCase()
  const choice = q && q.choices.find((c) => c.toLowerCase() === said)
  if (choice === undefined || n.author.id === bot.id) return false
  const data = Object.assign({ question: q.key }, person(n.author), { choice })
  if (!round.quiet) say(at(n), "answer", data)
  return true
}

// heardNote keeps what a public comment is. A comment on an issue still
// waiting is read with it, as its history, and the latest that names the bot
// is kept for when the issue is heard.
function heardNote(read, chat, n, wait) {
  if (n.author.id === bot.id) question(chat, n)
  if (answered(chat, n)) return
  if (!wait) return comment(read, n)
  if (names(n.body) && n.author.id !== bot.id) wait.note = n.id
}

// last gives the last of a list.
function last(list) {
  return list[list.length - 1]
}

// sign gives + for an event that adds, and - for one that takes off.
function sign(e) {
  return e.action === "add" ? "+" : "-"
}

// labelled keeps one message for the labels added and taken off.
function labelled(read, events) {
  if (!events.length) return
  const text = events.map((e) => sign(e) + (e.label ? e.label.name : "?")).join(" ")
  change(read, last(events), last(events).user, "labels", `labels ${text}`)
}

// milestoned keeps a message for the last change of milestone.
function milestoned(read, events) {
  const e = last(events)
  if (e) change(read, e, e.user, "milestone", `milestone ${sign(e)}${e.milestone?.title ?? "?"}`)
}

// stated keeps a message for the last closing or reopening.
function stated(read, events) {
  const e = last(events.filter((x) => x.state === "closed" || x.state === "reopened"))
  if (e) change(read, e, e.user, e.state, e.state)
}

// assigned keeps a message for the last change of assignees. GitLab gives no
// event for one, only a system note.
function assigned(read, notes) {
  const assigning = /^(assigned to|unassigned|removed assignee)/
  const n = last(notes.filter((x) => x.system && assigning.test(x.body)))
  const assignees = read.issue.assignees.map((a) => `@${a.username}`).join(" ") || "none"
  if (n) change(read, n, n.author, "assignees", `assignees ${assignees}`)
}

// changed keeps a message for each field changed since the issue was last
// read, of the events and notes new to this round: a burst of changes to one
// field is one message.
function changed(read, notes) {
  const kept = (kind) => (read.events[kind] || []).filter((e) => fresh(kind + e.id, at(e)))
  labelled(read, kept("label"))
  milestoned(read, kept("milestone"))
  stated(read, kept("state"))
  assigned(read, notes)
}

// listed keeps what an issue the changes listed holds: its comments made since
// the window began, and, but for an opened issue, its changes.
function listed({ item, output: read }) {
  if (item.opened && !round.quiet) waiting.push({ chat: item.chat })
  const wait = waiting.find((w) => w.chat === item.chat)
  const since = (n) => at(n) >= round.from && fresh(`note${n.id}`, at(n))
  const notes = read.notes.filter(since)
  for (const n of notes.filter(isPublic)) heardNote(read, item.chat, n, wait)
  issues[item.chat] = Object.assign({ at: round.now }, read.fields)
  if (!item.opened) changed(read, notes)
}

// waits says whether an opened issue still waits, and once nobody has
// changed it for settle, keeps it as it is then. When it does not name the bot
// and a comment made while it waited does, that comment is heard in its place,
// with the issue as its history. GitLab's Date is to the second, so an issue
// changed in that second has waited none.
function waits(w, read) {
  if (!read || !read.issue) return false
  if (round.now + 1000 - Date.parse(read.issue.updated_at) <= round.settle) return true
  const note = read.notes.find((n) => n.id === w.note)
  comment(read, note && !names(opening(read.issue)) ? note : null)
  return false
}

// rest gives how long to wait for the next round: 30 seconds, or when GitLab
// takes few more calls, until it takes more.
function rest(limits) {
  const l = limits.filter((x) => x.remaining !== undefined)
    .sort((a, b) => a.remaining - b.remaining)[0]
  if (!l || l.remaining >= Math.max(10, l.limit / 10)) return "30s"
  const wait = Math.min(Math.max(Math.ceil(l.reset - round.now / 1000), 30), 3600)
  const until = new Date(l.reset * 1000).toISOString()
  log(`GitLab takes ${l.remaining} more asks until ${until}; asking again in ${wait}s`)
  return `${wait}s`
}

// newest keeps the n entries of a map with the latest at.
function newest(map, n) {
  return Object.fromEntries(Object.entries(map).sort((a, b) => b[1].at - a[1].at).slice(0, n))
}

for (const [id, email] of input.reads.flatMap((r) => Object.entries(r.output.people || {}))) {
  people[id] = { email, at: round.now }
}
for (const r of input.reads.filter((r) => r.item.issue)) listed(r)
const byChat = new Map(input.reads.map((r) => [r.item.chat, r.output]))
const still = waiting.filter((w) => waits(w, byChat.get(w.chat)))
heard.sort((a, b) => a.when - b.when)
for (const h of heard) emit(h.event, h.data)
const cursor = {
  since: round.now,
  start: round.start,
  iids: Object.fromEntries(Object.entries(round.iids).slice(-500)),
  seen: seenNext,
  issues: newest(issues, 300),
  people: newest(people, 200),
  waiting: still.slice(-100),
  questions: newest(questions, 100),
}
return { cursor, rest: rest([round.limit, ...input.reads.map((r) => r.output.limit || {})]) }
