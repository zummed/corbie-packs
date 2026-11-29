// Answers a tap that names no question, input.tap, with nothing, so the
// person's client stops waiting. Telegram refuses an answer to an old tap,
// which is logged.
try {
  require("../api.js").call("answerCallbackQuery", { callback_query_id: input.tap })
} catch (e) {
  log(e.message)
}
return {}
