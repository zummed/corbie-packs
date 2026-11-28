// Tells input.by why their answer does not count, input.text, in a comment on
// the question's issue, input.sent.in.
const call = require("../../api.js").api(input.site)
const { chatOf, comment } = require("../../issue.js")

const text = String(input.text)
comment(call, chatOf(input.sent.in), `${input.by}, ${text[0].toLowerCase()}${text.slice(1)}`)
return {}
