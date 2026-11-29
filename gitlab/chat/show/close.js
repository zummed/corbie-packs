// Closes the question input.sent with a comment on its issue that says
// input.said, and ends with the line that closes it.
const call = require("../../api.js").api(input.site)
const { chatOf, comment } = require("../../issue.js")

comment(call, chatOf(input.sent.in), input.said, `\n\n<!-- bot answered ${input.sent.question} -->`)
return {}
