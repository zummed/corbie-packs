// Asks input.text in a comment on the issue input.in, project#iid, that asks
// for a comment saying one of input.choices. The comment ends with the line
// that opens the question input.question.
const call = require("../../api.js").api(input.site)
const { chatOf, comment } = require("../../issue.js")

const choices = input.choices.map(String)
const said = choices.map((c) => "`" + c + "`").join(" or ")
const line = `<!-- bot question ${input.question} ${choices.map(encodeURIComponent).join(" ")} -->`
const end = `\n\nAnswer with a comment that says ${said}.\n\n${line}`
comment(call, chatOf(input.in), input.text, end)
return { sent: { in: input.in, question: input.question }, where: "GitLab" }
