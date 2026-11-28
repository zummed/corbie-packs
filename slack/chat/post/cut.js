// Cuts input.text, in Markdown, into the messages Slack takes, as layout.js
// gives them, for post.js to post in order.
const { messages } = require("../../layout.js")

if (!input.text) throw new Error("there is nothing to say")
return messages(input.text)
