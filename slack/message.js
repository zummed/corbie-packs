// Slack's events as the packs' message mapping, which
// .packs/bot/pages/bot-design.txt gives, and what a conversation held before a
// message. Each function takes `seen`, what a job keeps while it runs, of
// which lines and earlier read only me, people and log:
//
//   me         the bot's member ID
//   overhear   true to give a channel's messages that do not name the bot
//   people     each person's name and email by member ID, with when Slack gave them
//   heard      each event given, as channel/ts, since Slack sends an event again
//   spoke      each thread the bot has said something in, as channel/thread
//   log        the job's log
const api = require("./api.js")
const thread = require("../shared/thread.js")

// A person's name and email are kept for a day, for at most 500 people.
const day = 24 * 60 * 60 * 1000
const mostPeople = 500
// question is the form of a question's key, which a button holds.
const question = /^[0-9a-z]{12}$/
// kinds are the subtypes of a message a person wrote; "" is a plain message.
const kinds = ["", "file_share", "thread_broadcast"]

// begun gives what the listener keeps while it runs, from the cursor the last job gave.
function begun(cursor, overhear, log) {
  const c = cursor || {}
  const people = Object.entries(c.people || {}).filter(([, p]) => p.at > Date.now() - day)
  const me = api.get("auth.test").user_id
  const heard = (c.heard || []).slice()
  return { me, overhear, people: new Map(people), heard, spoke: new Map(), log }
}

// ended gives the cursor the next job takes: the events given in the ten
// minutes before the latest, and the 500 people Slack gave last.
function ended(seen) {
  const ts = (h) => Number(h.slice(h.indexOf("/") + 1))
  const latest = Math.max(0, ...seen.heard.map(ts))
  const people = [...seen.people.entries()].sort((a, b) => b[1].at - a[1].at)
  const heard = seen.heard.filter((h) => ts(h) > latest - 600)
  return { heard, people: Object.fromEntries(people.slice(0, mostPeople)) }
}

// logged logs a line, such as why an event is not given, and gives null.
function logged(seen, why) {
  seen.log(why)
  return null
}

// asked gives a person's name and email as users.info gives them, or null for
// a person Slack refuses to give, such as one from another organisation.
function asked(seen, id) {
  let u
  try {
    u = api.get("users.info", { user: id }).user
  } catch (e) {
    if (!e.slack) throw e
    return logged(seen, `Slack gives no name for ${id}: ${e.slack}`)
  }
  const p = u.profile || {}
  const name = p.real_name || u.real_name || p.display_name || u.name || id
  return { name, email: p.email || "", at: Date.now() }
}

// person gives a person's name and email. A person Slack refuses to give has
// their member ID as their name and no email, and is asked again next time.
function person(seen, id) {
  if (!seen.people.has(id)) {
    const p = asked(seen, id)
    if (!p) return { name: id, email: "" }
    seen.people.set(id, p)
  }
  const p = seen.people.get(id)
  return { name: p.name, email: p.email }
}

// placeOf gives where a conversation is: dm, or a channel's #name.
function placeOf(channel) {
  const info = api.get("conversations.info", { channel }).channel
  return info.is_im ? "dm" : `#${info.name}`
}

// described gives the files of a message Slack keeps, as a message's
// attachments give them. A hidden, deleted or external file has no address
// there, and is left out.
function described(files) {
  const kept = (f) => String(f.url_private_download || "").startsWith("https://files.slack.com/")
  const file = (f) => ({
    name: f.name || f.title || f.id,
    type: f.mimetype || "application/octet-stream",
    size: f.size,
    id: f.url_private_download,
  })
  return (files || []).filter(kept).map(file)
}

// next gives the cursor of a page's next page, or "more" where Slack says there
// is more and gives none.
function next(part) {
  return (part.response_metadata || {}).next_cursor || (part.has_more ? "more" : "")
}

// replies gives a thread's replies from at most five pages of 200, and whether that is all.
function replies(query, ts) {
  const paged = Object.assign({ ts, limit: "200" }, query)
  let messages = []
  for (let page = 0; page < 5; page++) {
    const part = api.get("conversations.replies", paged)
    messages = messages.concat(part.messages || [])
    paged.cursor = next(part)
    if (!paged.cursor) return { messages, complete: true }
  }
  return { messages, complete: false }
}

// latestOf gives a conversation's latest `most` messages, and whether that is all.
function latestOf(query, most) {
  const part = api.get("conversations.history", Object.assign({ limit: String(most) }, query))
  return { messages: part.messages || [], complete: !next(part) }
}

// earlier gives what was said in a conversation before the time ts, oldest
// first, and whether that is all of it: in a thread, its replies, up to a
// thousand, and in a direct message outside a thread, its latest `most`.
function earlier(channel, threadTs, ts, most) {
  const query = { channel, latest: String(ts), inclusive: "false" }
  const read = threadTs ? replies(query, threadTs) : latestOf(query, most)
  const shown = (m) => (m.text || described(m.files).length) && Number(m.ts) < Number(ts)
  const messages = read.messages.filter(shown).sort((a, b) => Number(a.ts) - Number(b.ts))
  return { messages, complete: read.complete }
}

// speaker gives who said a message: a person by name, the bot as "you", and
// another bot by its ID.
function speaker(seen, m) {
  if (m.user === seen.me) return "you"
  if (m.user && !m.bot_id) return person(seen, m.user).name
  return `<@${m.bot_id || m.user || "someone"}>`
}

// lines gives messages as the entries shared/thread.js takes, { line, attachments }.
function lines(seen, messages) {
  const you = new RegExp(`<@${seen.me}>`, "g")
  const line = (m) => `${speaker(seen, m)}: ${String(m.text || "").replace(you, "you")}`
  return messages.map((m) => ({ line: line(m), attachments: described(m.files) }))
}

// fitting gives the latest entries that shared/thread.js holds whole, at most
// 20 entries and 8000 characters.
function fitting(entries) {
  let n = entries.length
  while (n > 0 && !thread.history(entries.slice(-n)).complete) n--
  return entries.slice(entries.length - n)
}

// before gives a message's history, what its thread held before the time ts
// as a blob of entries, and complete, true when that is the whole thread. A
// message outside a thread in a channel starts its thread, so nothing came
// before it.
function before(seen, channel, threadTs, ts, direct) {
  if (!threadTs && !direct) return { history: blobs.make([]), complete: true }
  const found = earlier(channel, threadTs, ts, 30)
  const entries = lines(seen, found.messages)
  const kept = fitting(entries)
  return { history: blobs.make(kept), complete: found.complete && kept.length === entries.length }
}

// pressed gives a press of a question's button as an answer. A button's value
// holds the question's key and the choice. A press of another button, such as
// one of a layout an agent posted, gives nothing.
function pressed(seen, body) {
  const action = (body.actions || [])[0] || {}
  if (!String(action.action_id || "").startsWith("choice-")) return null
  const value = String(action.value || "")
  const at = value.indexOf(" ")
  const key = value.slice(0, at)
  if (at < 0 || !question.test(key)) {
    return logged(seen, `a press names no question: ${value.slice(0, 100)}`)
  }
  if (!body.user || !body.user.id) return logged(seen, "a press names no person")
  const data = { service: "slack", question: key, user: body.user.id, choice: value.slice(at + 1) }
  return { event: "answer", data: Object.assign(data, person(seen, body.user.id)) }
}

// spoken is true for a thread the bot has said something in: one it was seen
// to say something in, or whose replies hold one of its messages.
function spoken(seen, channel, ts) {
  const at = `${channel}/${ts}`
  if (!seen.spoke.has(at)) {
    const found = api.get("conversations.replies", { channel, ts, limit: "200" }).messages || []
    seen.spoke.set(at, found.some((m) => m.user === seen.me))
  }
  return seen.spoke.get(at)
}

// overheard is true, with overhear, for a channel's message outside a thread
// and a reply in a thread the bot has said something in.
function overheard(seen, e) {
  return seen.overhear && (!e.thread_ts || spoken(seen, e.channel, e.thread_ts))
}

// message gives what the router is sent for a message a person wrote.
function message(seen, e, direct, files) {
  const chat = e.channel + (direct && !e.thread_ts ? "" : `/${e.thread_ts || e.ts}`)
  const place = direct ? "dm" : placeOf(e.channel)
  const from = Object.assign({ service: "slack", place, chat, user: e.user }, person(seen, e.user))
  const text = (e.text || "").replaceAll(`<@${seen.me}>`, "").trim()
  const history = before(seen, e.channel, e.thread_ts, e.ts, direct)
  const m = Object.assign(from, { text, at: e.ts }, history)
  if (files.length) m.attachments = files
  return m
}

// said gives a message said to the bot as a message: in a direct message, or
// naming it in a channel. A message overheard is marked unaddressed. What a
// bot says gives nothing, the bot's own included.
function said(seen, e) {
  if (e.type !== "message" || !kinds.includes(e.subtype || "")) return null
  if (!e.channel || !e.ts) return logged(seen, "a message names no channel or no time")
  if (seen.heard.includes(`${e.channel}/${e.ts}`)) return null
  if (e.user === seen.me) seen.spoke.set(`${e.channel}/${e.thread_ts || e.ts}`, true)
  if (e.bot_id || !e.user || e.user === seen.me) return null
  const direct = e.channel_type === "im"
  const files = described(e.files)
  if (!e.text && !files.length) return null
  const named = direct || (e.text || "").includes(`<@${seen.me}>`)
  if (!named && !overheard(seen, e)) return null
  const data = message(seen, e, direct, files)
  if (!named) data.unaddressed = true
  seen.heard.push(`${e.channel}/${e.ts}`)
  return { event: "message", data }
}

// threadOf gives the thread of a message reacted to. A reply names its parent
// in thread_ts, and a parent itself. A message with no replies names none, and
// is outside a thread, which in a channel it starts.
function threadOf(item, direct) {
  const query = { channel: item.channel, ts: item.ts, limit: "1" }
  const target = (api.get("conversations.replies", query).messages || [])[0] || {}
  if (target.thread_ts && target.thread_ts !== item.ts) return target.thread_ts
  return direct ? undefined : item.ts
}

// reacted gives an emoji a person added to a message as a message with change:
// reaction, in the chat of the message reacted to. Its text is the emoji, such
// as :eyes:, its at the message reacted to, and its history what that chat
// held before the reaction, the message reacted to included.
function reacted(seen, e) {
  if (e.type !== "reaction_added") return null
  const item = e.item || {}
  const whole = item.type === "message" && item.channel && item.ts && e.user && e.reaction
  if (!whole || !e.event_ts) return logged(seen, "a reaction names no message, person or emoji")
  if (e.user === seen.me || seen.heard.includes(`${item.channel}/${e.event_ts}`)) return null
  const place = placeOf(item.channel)
  const threadTs = threadOf(item, place === "dm")
  const chat = item.channel + (threadTs ? `/${threadTs}` : "")
  const data = Object.assign({ service: "slack", place, chat, user: e.user }, person(seen, e.user))
  Object.assign(data, { text: `:${e.reaction}:`, at: item.ts, change: "reaction" })
  Object.assign(data, before(seen, item.channel, threadTs, e.event_ts, place === "dm"))
  seen.heard.push(`${item.channel}/${e.event_ts}`)
  return { event: "message", data }
}

// stopped gives a press of the stop button Slack shows under a thread while
// the bot works there as a stop to that thread's chat. Slack sends
// agent_session_stopped to an app that subscribes to it.
function stopped(seen, e) {
  if (e.type !== "agent_session_stopped") return null
  const whole = e.channel && e.thread_ts && e.user && e.event_ts
  if (!whole) return logged(seen, "a stop names no channel, thread, person or time")
  if (seen.heard.includes(`${e.channel}/${e.event_ts}`)) return null
  const where = { service: "slack", place: placeOf(e.channel), chat: `${e.channel}/${e.thread_ts}` }
  const data = Object.assign(where, { user: e.user }, person(seen, e.user))
  seen.heard.push(`${e.channel}/${e.event_ts}`)
  return { event: "stop", data }
}

// translated gives what an envelope Slack sent is sent to the router as,
// { event, data }, or null.
function translated(seen, envelope) {
  const body = envelope.payload || {}
  if (envelope.type === "interactive" && body.type === "block_actions") return pressed(seen, body)
  if (envelope.type !== "events_api" || !body.event) return null
  return said(seen, body.event) || reacted(seen, body.event) || stopped(seen, body.event)
}

exports.begun = begun
exports.ended = ended
exports.translated = translated
exports.earlier = earlier
exports.lines = lines
