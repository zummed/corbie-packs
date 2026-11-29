// Shows "typing" in the chat input.in for five seconds, or until the bot says
// something. Telegram has no text for it, and nothing clears it, so an empty
// input.text shows nothing.
if (input.text) require("../api.js").call("sendChatAction", { chat_id: input.in, action: "typing" })
return {}
