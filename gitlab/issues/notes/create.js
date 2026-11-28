// Writes input.body, Markdown, as a comment on the issue input.iid of
// input.project, each chart as its table.
const call = require("../../api.js").api(input.site)
const { comment } = require("../../issue.js")
const { plain } = require("../../../shared/rich.js")

if (!input.body) throw new Error("the comment is empty")
const issue = { project: input.project, iid: input.iid }
return { id: comment(call, issue, plain(String(input.body))).id }
