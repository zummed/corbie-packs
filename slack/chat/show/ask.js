// Posts the question input.text in input.in, a channel's #name or a
// conversation, either with /thread, with a button for each of input.choices.
// A button's value holds the question's key, input.question, and the choice,
// which a press names. It gives the message posted, for a close.
const api = require("../../api.js")

// button gives a choice's button. Slack takes at most 75 characters in its label.
function button(choice, n) {
  const label = (choice.slice(0, 1).toUpperCase() + choice.slice(1)).slice(0, 75)
  const text = { type: "plain_text", text: label }
  return { type: "button", action_id: `choice-${n}`, text, value: `${input.question} ${choice}` }
}

const where = api.place(input.in)
const section = { type: "section", text: { type: "mrkdwn", text: input.text } }
const blocks = [section, { type: "actions", elements: input.choices.map(button) }]
const body = Object.assign(api.at(where), { text: input.text, blocks })
const posted = api.post("chat.postMessage", body)
const sent = { channel: where.channel, ts: posted.ts }
if (where.thread) sent.thread = where.thread
return { sent: [sent], where: "Slack" }
