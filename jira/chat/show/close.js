// Closes a question with input.said, in a comment on the question's issue.
const { api } = require("../../api.js")
const { path } = require("../../issue.js")
const { comments } = require("../../wiki.js")

const call = api(input.site, input.email)
const at = path(input.sent.in) + "/comment"
for (const body of comments(input.said)) call("POST", at, { json: { body } })
return {}
