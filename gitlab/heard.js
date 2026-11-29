// What a round of the GitLab listener hears of the issues it read, as functions
// of the round changes gave, the cursor and what read gave of each issue.
// sorted gives the round's state:
//
//   heard      each message and answer, as { when, event, data }, oldest first
//   seen       the keys of the notes and events the next round reads again
//   issues     each issue's labels, milestone and state when last read
//   questions  the question waiting on each issue, from the bot's own comments
//   waiting    the opened issues not heard until nobody has changed them for settle
//
// A function is given the round, with overhear and the cursor's seen as a set,
// and gives a message, or the state after a note or an issue. A message's
// history is its entries, which sort.js keeps as a blob.
const { attachments, isPublic, asked, closed, unmarked } = require("./issue.js")

// mention gives the pattern of the bot's name in a text, as GitLab takes it.
function mention(bot) {
  const username = bot.username.replace(/[.\-]/g, "\\$&")
  return new RegExp(`(^|[^\\w@])@${username}(?![\\w-]|\\.[\\w-]) ?`, "g")
}

// names says whether a text names the bot.
function names(bot, text) {
  return String(text).search(mention(bot)) >= 0
}

// unnamed gives a text without the bot's name.
function unnamed(bot, text) {
  return String(text).replace(mention(bot), "$1").trim()
}

// at gives the time a note or an event was made.
function at(x) {
  return Date.parse(x.created_at)
}

// person gives what a message holds of who wrote it, but the email.
function person(bot, author) {
  const out = { user: String(author.id), name: author.name || author.username }
  if (author.id === bot.id) out.own = true
  return out
}

// message gives a message or an answer made at when.
function message(when, event, data) {
  return { when, event, data: Object.assign({ service: "gitlab" }, data) }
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
function thread(bot, read, note) {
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
  return { history: kept, complete: read.whole && kept.length === entries.length }
}

// comment gives the message for a comment, or for an opened issue with no
// note, marked opened: one that names the bot, the bot's own, and with overhear
// any other, marked unaddressed. It gives null for a comment not heard.
function comment(round, read, note) {
  const { issue } = read
  const said = note ? unmarked(note.body) : opening(issue)
  const who = person(round.bot, note ? note.author : issue.author)
  const addressed = who.own || names(round.bot, said)
  if (!addressed && !round.overhear) return null
  const text = unnamed(round.bot, said)
  const where = { place: issue.project, chat: `${issue.project}#${issue.iid}` }
  const m = Object.assign(where, who, { text }, thread(round.bot, read, note))
  const files = attachments(text, issue.project)
  if (files.length) m.attachments = files
  if (!addressed) m.unaddressed = true
  if (!note) m.opened = true
  return message(note ? at(note) : Date.parse(issue.created_at), "message", m)
}

// change gives the message for a change to an issue, which x records.
function change(bot, read, x, author, kind, text) {
  const { project, iid } = read.issue
  const m = Object.assign({ place: project, chat: `${project}#${iid}` }, person(bot, author))
  return message(at(x), "message", Object.assign(m, { text, change: kind }))
}

// question gives the questions after a comment of the bot's, which opens or
// closes the one on its issue.
function question(round, questions, chat, n) {
  const q = asked.exec(n.body)
  const choices = q && q[2].trim().split(" ").map(decodeURIComponent)
  const out = Object.assign({}, questions)
  if (q) out[chat] = { key: q[1], choices, at: round.now }
  const c = closed.exec(n.body)
  if (c && out[chat] && out[chat].key === c[1]) delete out[chat]
  return out
}

// choice gives the choice a comment is, when it is only a choice of the
// question q, in any case, or undefined.
function choice(bot, q, n) {
  const said = unnamed(bot, n.body).replace(/[.!]+$/, "").toLowerCase()
  return q ? q.choices.find((c) => c.toLowerCase() === said) : undefined
}

// noted gives the state after a public comment: an answer while a question
// waits on the issue, or a message. A comment on an issue still waiting is read
// with it, as its history, and the latest that names the bot is kept for when
// the issue is heard.
function noted(round, state, read, chat, n) {
  const own = n.author.id === round.bot.id
  const questions = own ? question(round, state.questions, chat, n) : state.questions
  const q = questions[chat]
  const picked = own ? undefined : choice(round.bot, q, n)
  const wait = state.waiting.find((w) => w.chat === chat)
  const hears = (m) => Object.assign({}, state, { questions, heard: state.heard.concat(m || []) })
  if (picked !== undefined) {
    const data = Object.assign({ question: q.key }, person(round.bot, n.author), { choice: picked })
    return hears(message(at(n), "answer", data))
  }
  if (!wait) return hears(comment(round, read, n))
  if (own || !names(round.bot, n.body)) return hears(null)
  const named = (w) => (w === wait ? Object.assign({}, w, { note: n.id }) : w)
  return Object.assign(hears(null), { waiting: state.waiting.map(named) })
}

// last gives the last of a list.
function last(list) {
  return list[list.length - 1]
}

// sign gives + for an event that adds, and - for one that takes off.
function sign(e) {
  return e.action === "add" ? "+" : "-"
}

// labelled gives one message for the labels added and taken off.
function labelled(bot, read, events) {
  if (!events.length) return null
  const text = events.map((e) => sign(e) + (e.label ? e.label.name : "?")).join(" ")
  return change(bot, read, last(events), last(events).user, "labels", `labels ${text}`)
}

// milestoned gives a message for the last change of milestone.
function milestoned(bot, read, events) {
  const e = last(events)
  const text = e && `milestone ${sign(e)}${e.milestone?.title ?? "?"}`
  return e ? change(bot, read, e, e.user, "milestone", text) : null
}

// stated gives a message for the last closing or reopening.
function stated(bot, read, events) {
  const e = last(events.filter((x) => x.state === "closed" || x.state === "reopened"))
  return e ? change(bot, read, e, e.user, e.state, e.state) : null
}

// assigned gives a message for the last change of assignees. GitLab gives no
// event for one, only a system note.
function assigned(bot, read, notes) {
  const assigning = /^(assigned to|unassigned|removed assignee)/
  const n = last(notes.filter((x) => x.system && assigning.test(x.body)))
  const assignees = read.issue.assignees.map((a) => `@${a.username}`).join(" ") || "none"
  return n ? change(bot, read, n, n.author, "assignees", `assignees ${assignees}`) : null
}

// changed gives a message for each field changed since the issue was last
// read, of the events and notes new to this round: a burst of changes to one
// field is one message.
function changed(round, read, notes) {
  const { bot, seen } = round
  const kept = (kind) => (read.events[kind] || []).filter((e) => !seen.has(kind + e.id))
  const label = labelled(bot, read, kept("label"))
  const milestone = milestoned(bot, read, kept("milestone"))
  return [label, milestone, stated(bot, read, kept("state")), assigned(bot, read, notes)]
    .filter((m) => m)
}

// again gives the keys of an issue's notes and events that the next round
// reads again: those made since its window begins.
function again(round, read) {
  const late = (x) => at(x) >= round.next
  const notes = read.notes.filter((n) => at(n) >= round.from && late(n))
  const events = Object.entries(read.events)
    .flatMap(([kind, list]) => list.filter(late).map((e) => kind + e.id))
  return notes.map((n) => `note${n.id}`).concat(events)
}

// listed gives the state after an issue the changes listed: its comments made
// since the window began, and, but for an opened issue, its changes. A quiet
// round keeps no opened issue waiting.
function listed(round, state, { item, output: read }) {
  const { chat } = item
  const wait = item.opened && !round.quiet ? [{ chat }] : []
  const start = Object.assign({}, state, {
    waiting: state.waiting.concat(wait),
    seen: state.seen.concat(again(round, read)),
  })
  const fresh = (n) => at(n) >= round.from && !round.seen.has(`note${n.id}`)
  const notes = read.notes.filter(fresh)
  const after = notes.filter(isPublic).reduce((s, n) => noted(round, s, read, chat, n), start)
  const fields = Object.assign({ at: round.now }, read.fields)
  return Object.assign({}, after, {
    issues: Object.assign({}, after.issues, { [chat]: fields }),
    heard: after.heard.concat(item.opened ? [] : changed(round, read, notes)),
  })
}

// settled gives the state after an opened issue that waited: it waits on, or
// once nobody has changed it for settle, is heard as it is then. When it does
// not name the bot and a comment made while it waited does, that comment is
// heard in its place, with the issue as its history. GitLab's Date is to the
// second, so an issue changed in that second has waited none. An issue that is
// gone waits no more.
function settled(round, state, w, read) {
  if (!read || !read.issue) return state
  if (round.now + 1000 - Date.parse(read.issue.updated_at) <= round.settle) {
    return Object.assign({}, state, { waiting: state.waiting.concat(w) })
  }
  const note = read.notes.find((n) => n.id === w.note)
  const named = names(round.bot, opening(read.issue))
  const m = comment(round, read, note && !named ? note : null)
  return Object.assign({}, state, { heard: state.heard.concat(m || []) })
}

// sorted gives the state after a round: what read gave of each listed issue,
// then of each waiting issue, with heard in the order it happened. A quiet
// round hears nothing, so that what it read is not heard again.
function sorted(changes, cursor, reads, overhear) {
  const before = cursor || {}
  const round = Object.assign({ overhear, seen: new Set(before.seen || []) }, changes)
  const start = {
    heard: [],
    seen: [],
    issues: Object.assign({}, before.issues),
    questions: Object.assign({}, before.questions),
    waiting: before.waiting || [],
  }
  const read = reads.filter((r) => r.item.issue).reduce((s, r) => listed(round, s, r), start)
  const byChat = new Map(reads.map((r) => [r.item.chat, r.output]))
  const wait = (s, w) => settled(round, s, w, byChat.get(w.chat))
  const end = read.waiting.reduce(wait, Object.assign({}, read, { waiting: [] }))
  const heard = round.quiet ? [] : end.heard.slice().sort((a, b) => a.when - b.when)
  return Object.assign(end, { heard })
}

exports.names = names
exports.unnamed = unnamed
exports.latest = latest
exports.sorted = sorted
