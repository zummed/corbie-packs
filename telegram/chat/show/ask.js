// Posts the question input.text in the chat input.in, with a button for each
// of input.choices. A button holds the question's key, input.question, and the
// choice, which a tap names. It gives the message posted, for a close.
const api = require("../../api.js")
const { bytes, fit } = require("../../text.js")

// button gives a choice's button. Telegram takes at most 64 bytes in one.
function button(choice) {
  const text = choice.slice(0, 1).toUpperCase() + choice.slice(1)
  const data = `${input.question} ${choice}`
  if (bytes(data) > 64) {
    const why = `the question's key with the choice ${text} is ${bytes(data)}`
    throw new Error(`Telegram takes at most 64 bytes in a button, and ${why}`)
  }
  return { text, callback_data: data }
}

const keyboard = { inline_keyboard: [input.choices.map(button)] }
const body = { chat_id: input.in, text: fit(input.text), reply_markup: keyboard }
const m = api.call("sendMessage", body)
return { sent: [{ chat: input.in, id: m.message_id }], where: "Telegram" }
