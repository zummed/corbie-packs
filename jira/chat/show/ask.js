// Asks the question input.text in a comment on the issue input.in, its key in
// any case or its ID, with a line for each of input.choices, which a comment
// that holds only that line answers by. A line holds the choice and the
// question's key, input.question. sent.in is the issue's key as Jira writes
// it, which an answer's chat is.
const { api } = require("../../api.js")
const { path } = require("../../issue.js")
const { comments } = require("../../wiki.js")

const call = api(input.site, input.email)
const key = call("GET", path(input.in), { query: { fields: "key" } }).key
const lines = input.choices.map((c) => `- \`${c} ${input.question}\``)
const how = "To answer, write a comment that holds only one of these lines:"
const at = path(key) + "/comment"
const text = `${input.text}\n\n${how}\n\n${lines.join("\n")}`
for (const body of comments(text)) call("POST", at, { json: { body } })
return { sent: { in: key, question: input.question }, where: "Jira" }
