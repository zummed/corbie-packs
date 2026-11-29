// Telegram's updates as the packs' message mapping, and a message's `answers`
// as Telegram's reply. See .packs/bot/pages/bot-design.txt for the mapping.

// named gives a person's name as Telegram shows it, or their ID with none.
function named(from) {
  return [from.first_name, from.last_name].filter((n) => n).join(" ") || String(from.id)
}

// largest gives the largest of a photo's sizes.
function largest(sizes) {
  return sizes.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a))
}

// attachment gives the file a message carries, as a message's attachments give
// it, or null. A live photo also sets photo, and an animation also sets
// document, so each is taken once.
function attachment(m) {
  if (m.photo) {
    const p = largest(m.photo)
    return { name: "photo.jpg", type: "image/jpeg", size: p.file_size, id: p.file_id }
  }
  for (const kind of ["animation", "document", "audio", "voice", "video", "video_note"]) {
    const f = m[kind]
    if (!f) continue
    const type = f.mime_type || "application/octet-stream"
    return { name: f.file_name || kind, type, size: f.file_size, id: f.file_id }
  }
  return null
}

// person gives who sent a message in their own chat with the bot, and where.
function person(m) {
  const chat = String(m.chat.id)
  const user = String(m.from.id)
  const answers = `${chat}:${m.message_id}`
  return { service: "telegram", chat, user, name: named(m.from), place: "dm", answers }
}

// answer gives a tap on a question's button as an answer, or null for a tap
// that names no question. A button holds the question's key, 12 letters and
// digits, a space and the choice. The answer carries the tap's id as `tap`.
function answer(q) {
  const at = q.data.indexOf(" ")
  const question = q.data.slice(0, at)
  if (at < 1 || !/^[0-9a-z]{12}$/.test(question)) return null
  const choice = q.data.slice(at + 1)
  const user = String(q.from.id)
  return { service: "telegram", question, user, name: named(q.from), choice, tap: q.id }
}

// isStart is true for /start, which Telegram sends when a person opens the bot.
function isStart(text) {
  return text === "/start" || text.startsWith("/start ")
}

// isStop is true for /stop, or /stop@<bot>, with any words after it.
function isStop(text) {
  return /^\/stop(@\S+)?(\s|$)/.test(text)
}

// message gives what the router is sent for a message, with the history of
// its chat before it.
function message(from, text, file, before) {
  const history = blobs.make(before.entries)
  const m = Object.assign({ text, history, complete: before.complete }, from)
  if (file) m.attachments = [file]
  return m
}

// entry gives what a chat's history keeps of a message.
function entry(from, text, file) {
  const line = `${from.name}: ${text || `(${file.name})`}`
  return { line, attachments: file ? [file] : [] }
}

// replyTo gives Telegram's reply_parameters for a reply in chat `in` to the
// message `answers` names, as chat:id, or null for a message in another chat.
function replyTo(answers, chat) {
  const [where, id] = String(answers || "").split(":")
  if (where !== String(chat) || !id) return null
  return { message_id: Number(id), allow_sending_without_reply: true }
}

exports.attachment = attachment
exports.person = person
exports.answer = answer
exports.isStart = isStart
exports.isStop = isStop
exports.message = message
exports.entry = entry
exports.replyTo = replyTo
