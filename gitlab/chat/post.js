// Writes input.text, Markdown, as a comment on the issue input.in, project#iid,
// each chart as its table.
const call = require("../api.js").api(input.site)
const { chatOf, comment } = require("../issue.js")
const { plain } = require("../../shared/rich.js")

if (!input.text) throw new Error("the comment is empty")
return { id: comment(call, chatOf(input.in), plain(String(input.text))).id }
