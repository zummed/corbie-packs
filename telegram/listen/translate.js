// Translates one update into what the listener sends its router, and keeps
// each chat's history. It gives { kind, data, chats }:
//
//   message    a message in a person's own chat with the bot, but /start and /stop
//   stop       /stop, with any words after it
//   answer     a tap on a question's button, in a group too
//   dismiss    a tap that names no question, which the listener answers with nothing
//   null       anything else, which is logged where a person would ask why
//
// chats is input.chats with the update's message added. Telegram never gives
// the bot's own messages, so a history holds the person's messages only.
const message = require("../message.js")
const history = require("../chats.js")

// passed logs why an update is passed over, and gives nothing to send.
function passed(why) {
  log(why)
  return { kind: null }
}

// tapped gives what a tap on a button is sent as. Telegram passes on whatever
// data a client sends, so a tap may name no question.
function tapped(q) {
  if (!q.id || !q.from || !q.data) return passed("a tap with no id, sender or data is passed over")
  const answer = message.answer(q)
  if (answer) return { kind: "answer", data: answer }
  log(`a tap names no question: ${q.data.slice(0, 100)}`)
  return { kind: "dismiss", data: { tap: q.id } }
}

// unheard gives why a message from a person is not heard, or null.
function unheard(m) {
  if (!m.from || !m.chat) return "a message with no sender or chat is passed over"
  if (m.chat.type === "private") return null
  const only = "the Telegram listener hears only direct messages"
  return `a message in a ${m.chat.type} is not heard: ${only}`
}

// started gives every chat's history after a /start, which Telegram sends when
// a person opens the bot, before anything else in the chat. A chat begun with
// one has a complete history.
function started(chats, chat, at) {
  log("a /start is not passed on")
  if (history.of(chats, chat, at)) return chats
  return history.put(chats, chat, history.begun(at, true))
}

// said gives what a message is sent as, and every chat's history after it.
// Each item of an album comes as its own update, so it is a message of its
// own, with its own caption.
function said(m, chats) {
  if (!m || (m.from && m.from.is_bot)) return { kind: null, chats }
  const why = unheard(m)
  if (why) return Object.assign(passed(why), { chats })
  const chat = String(m.chat.id)
  const text = m.text || m.caption || ""
  if (message.isStart(text)) return { kind: null, chats: started(chats, chat, m.date) }
  const from = message.person(m)
  if (message.isStop(text)) return { kind: "stop", data: from, chats }
  const file = message.attachment(m)
  if (!text && !file) return { kind: null, chats }
  const before = history.of(chats, chat, m.date) || history.begun(m.date, false)
  const after = history.added(before, message.entry(from, text, file), m.date)
  const data = message.message(from, text, file, before)
  return { kind: "message", data, chats: history.put(chats, chat, after) }
}

const chats = input.chats || {}
const q = input.update.callback_query
if (q) return Object.assign(tapped(q), { chats })
return said(input.update.message, chats)
