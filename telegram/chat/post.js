// Posts input.text in the chat input.in, each chart as its table, in parts
// Telegram takes, cut at a line's end where one is near. With input.answers,
// the first part replies to that message. It gives each part as chat:id.
const api = require("../api.js")
const { parts } = require("../text.js")
const { replyTo } = require("../message.js")
const { plain } = require("../../shared/rich.js")

const text = plain(String(input.text || ""))
if (!text) throw new Error("there is nothing to post")
const reply = replyTo(input.answers, input.in)

// posted posts one part, the first in reply, and gives it as chat:id.
function posted(part, i) {
  const body = { chat_id: input.in, text: part }
  if (i === 0 && reply) body.reply_parameters = reply
  return `${input.in}:${api.call("sendMessage", body).message_id}`
}

return { sent: parts(text).map(posted) }
