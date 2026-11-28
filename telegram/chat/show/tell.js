// Shows input.text to the person who tapped a button of a question,
// input.answer.user, in an alert that answers the tap, input.answer.tap.
// Telegram takes an answer to a tap only for a short while. After that, or
// with no tap, the text goes to the person's own chat with the bot, which
// Telegram refuses for someone who has never opened one, and the job fails.
const api = require("../../api.js")

// alerted answers the tap with an alert, and is false where Telegram refuses.
function alerted(tap) {
  try {
    const text = String(input.text).slice(0, 200)
    api.call("answerCallbackQuery", { callback_query_id: tap, text, show_alert: true })
    return true
  } catch (e) {
    log(e.message)
    return false
  }
}

if (!input.answer.tap || !alerted(input.answer.tap)) {
  api.call("sendMessage", { chat_id: input.answer.user, text: input.text })
}
return {}
