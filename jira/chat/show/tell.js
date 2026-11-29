// Tells who answered a question, input.answer.user, why their answer does not
// count, input.text, in a comment on the question's issue that names them.
const { api } = require("../../api.js")
const { path } = require("../../issue.js")
const { comments } = require("../../wiki.js")

const call = api(input.site, input.email)
const text = String(input.text)
const told = `[~accountid:${input.answer.user}], ${text.slice(0, 1).toLowerCase()}${text.slice(1)}`
const at = path(input.sent.in) + "/comment"
for (const body of comments(told)) call("POST", at, { json: { body } })
return {}
