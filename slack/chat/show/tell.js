// Shows input.text only to the person who pressed a button of a question,
// input.answer.user, under each message the question posted, input.sent.
const api = require("../../api.js")

for (const m of input.sent) {
  const body = Object.assign(api.at(m), { user: input.answer.user, text: input.text })
  api.post("chat.postEphemeral", body)
}
return {}
