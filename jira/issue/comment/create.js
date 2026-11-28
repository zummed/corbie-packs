// Writes input.text, in Markdown, as comments on the issue input.issue, each
// at most as long as Jira takes. It gives the last comment's ID.
const { api } = require("../../api.js")
const { path } = require("../../issue.js")
const { comments } = require("../../wiki.js")

const call = api(input.site, input.email)
const at = path(input.issue) + "/comment"
const sent = comments(input.text).map((body) => call("POST", at, { json: { body } }))
return { sent: "comment:" + sent[sent.length - 1].id }
