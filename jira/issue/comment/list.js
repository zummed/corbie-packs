// Reads the issue input.issue and each public comment on it, as
// shared/thread.js gives them, and whether every comment was read.
const { api } = require("../../api.js")
const { read, history } = require("../../issue.js")
const thread = require("../../../shared/thread.js")

const call = api(input.site, input.email)
const me = call("GET", "/myself").accountId
const issue = read(call, input.issue)
if (!issue) throw new Error(`Jira has no issue ${input.issue} that the token can read`)
return Object.assign({ complete: issue.complete }, thread.history(history(issue, Infinity, me)))
