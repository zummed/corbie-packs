// Gives what the thread input.in held before the message at input.at, or a
// conversation's latest 200 before it, as `history`, a blob of text in which
// each message names its files, and `complete`, true when that is all of it.
const api = require("../api.js")
const message = require("../message.js")
const thread = require("../../shared/thread.js")

const seen = { me: api.get("auth.test").user_id, people: new Map(), log }
const where = api.place(input.in)
const found = message.earlier(where.channel, where.thread, input.at || Date.now() / 1000, 200)
const text = thread.text(message.lines(seen, found.messages))
return Object.assign(text ? { history: blobs.make(text) } : {}, { complete: found.complete })
