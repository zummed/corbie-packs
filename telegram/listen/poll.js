// Asks Telegram for the next update after input.offset, waiting up to fifty
// seconds for one, and gives { update, next }: the update, or null with none,
// and the offset to ask from next. Asking from an offset tells Telegram every
// update before it was heard; with none, Telegram gives the oldest it has not
// been told of. One update at a time means a poll cut short by its timeout
// loses nothing.
const api = require("../api.js")

const ask = { timeout: 50, limit: 1, allowed_updates: ["message", "callback_query"] }
if (input.offset !== null) ask.offset = input.offset
const [update] = api.call("getUpdates", ask)
if (!update) return { update: null, next: input.offset }
return { update, next: update.update_id + 1 }
