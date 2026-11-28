// Shows, in each message a question posted, input.sent, its text, input.text,
// and then input.said, with no buttons.
const api = require("../../api.js")

const text = `${input.text}\n\n${input.said}`
for (const m of input.sent) {
  api.post("chat.update", { channel: m.channel, ts: m.ts, text, blocks: [] })
}
return {}
