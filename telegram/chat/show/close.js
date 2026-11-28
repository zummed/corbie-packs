// Shows, in each message a question posted, input.sent, its text, input.text,
// and then input.said, with no buttons. The tap that counted,
// input.answer.tap, is answered with nothing; Telegram refuses an old tap,
// which is logged.
const api = require("../../api.js")
const { fit } = require("../../text.js")

const text = fit(`${input.text}\n\n${input.said}`)
for (const m of input.sent) api.call("editMessageText", { chat_id: m.chat, message_id: m.id, text })
if (input.answer && input.answer.tap) {
  try {
    api.call("answerCallbackQuery", { callback_query_id: input.answer.tap })
  } catch (e) {
    log(e.message)
  }
}
return {}
