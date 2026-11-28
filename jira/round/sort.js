// Sorts what changed, input.things, for the rest of the round:
//
//   order     each answer, and each comment to hear on an issue not waiting
//   waiting   the issues opened and not yet heard, input.waiting and the new ones
//   issues    the key of each issue whose comments are read
//   people    the account ID of each person the round may send
//
// A comment that holds only a line a question showed, a choice and the
// question's key, is an answer. Another comment is heard when it names the
// bot, or with input.overhear. A comment that names the bot on an issue still
// waiting is kept with it, the latest only, for when the issue settles. It
// gives since and seen, the time read up to and what was heard at it, and
// busy, true when there is anything to read or send.
const mention = `[~accountid:${input.me}]`
const order = []
const waiting = input.waiting.map((w) => Object.assign({}, w))

// choice reads an answer: the choice and the question's key, or null.
function choice(text) {
  const line = text.replaceAll(mention, "").trim().replace(/^(\{\{|`)|(\}\}|`)$/g, "").trim()
  const m = /^(.+?)\s+([0-9a-z]{12})$/.exec(line)
  return m && { choice: m[1], question: m[2] }
}

// place puts one thing where it belongs.
function place(t) {
  const answer = t.id.startsWith("comment:") && choice(t.text)
  if (answer) order.push({ answer: Object.assign({ issue: t.issue, from: t.from }, answer) })
  else if (t.id.startsWith("issue:")) waiting.push({ chat: t.issue, from: t.from })
  else heard(t)
}

// heard puts a comment that is no answer with its issue while that waits, or
// in order.
function heard(t) {
  const named = t.text.includes(mention)
  const id = Number(t.id.slice("comment:".length))
  const comment = { issue: t.issue, from: t.from, text: t.text, id, files: t.files }
  const w = waiting.find((w) => w.chat === t.issue)
  if (w && named) w.comment = comment
  if (!w && (named || input.overhear)) order.push({ comment })
}

// next gives the time read up to and the things seen at it.
function next() {
  if (!input.things.length) return { since: input.since, seen: input.seen }
  const last = input.things[input.things.length - 1].at
  const at = input.things.filter((t) => t.at === last).map((t) => t.id)
  const seen = last === Date.parse(input.since) ? input.seen.concat(at) : at
  return { since: new Date(last).toISOString(), seen }
}

input.things.forEach(place)
const answers = order.filter((o) => o.answer).map((o) => o.answer)
const comments = order.filter((o) => o.comment).map((o) => o.comment)
const kept = waiting.flatMap((w) => w.comment || [])
const unique = (list) => [...new Set(list)]
return Object.assign(next(), {
  order,
  waiting,
  issues: unique(comments.map((c) => c.issue).concat(waiting.map((w) => w.chat))),
  people: unique([...answers, ...comments, ...waiting, ...kept].map((x) => x.from)),
  busy: order.length > 0 || waiting.length > 0,
})
