// Posts input.message, one of those cut.js gives, in input.in, its layout made
// inert. A message with charts or a layout that Slack refuses is posted again
// as its plain Markdown. It gives the message posted as channel:ts.
const api = require("../../api.js")

// inert gives a layout's blocks with no action_id at any depth, and no value
// in a button, url buttons included. Slack gives each element an action_id of
// its own, which never starts with choice-, so no press of a button a post
// holds is a question's answer.
function inert(v) {
  if (Array.isArray(v)) return v.map(inert)
  if (!v || typeof v !== "object") return v
  const kept = ([k]) => k !== "action_id" && !(k === "value" && v.type === "button")
  return Object.fromEntries(Object.entries(v).filter(kept).map(([k, x]) => [k, inert(x)]))
}

// posted posts a message of the fields given in a place, and gives it as channel:ts.
function posted(where, fields) {
  const m = api.post("chat.postMessage", Object.assign(api.at(where), fields))
  return `${where.channel}:${m.ts}`
}

const where = api.place(input.in)
const m = input.message
if (!m.blocks) return { sent: posted(where, { markdown_text: m.plain }) }
try {
  return { sent: posted(where, { text: m.plain.slice(0, 3000), blocks: inert(m.blocks) }) }
} catch (e) {
  if (!e.slack) throw e
  log(e.message)
  return { sent: posted(where, { markdown_text: m.plain }) }
}
