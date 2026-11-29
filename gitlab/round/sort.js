// Sorts a round of the GitLab listener: what read gave becomes a message or an
// answer for each comment, opened issue and change to hear. It gives:
//
//   heard      each message and answer, as { event, data }, in the order they happened
//   people     the user ID of each person heard, whose email people reads
//   busy       true when anything is heard
//   cursor     the cursor the next round starts from, as cursor.js gives it
//   rest       how long to wait for the next round
const { sorted } = require("../heard.js")
const cursor = require("../cursor.js")

const round = input.changes

// kept gives a message with its history kept as a blob.
function kept(data) {
  return data.history ? Object.assign(data, { history: blobs.make(data.history) }) : data
}

const state = sorted(round, input.cursor, input.reads, input.overhear)
const heard = state.heard.map(({ event, data }) => ({ event, data: kept(data) }))
const limits = [round.limit, ...input.reads.map((r) => r.output.limit || {})]
const wait = cursor.rest(limits, round.now)
if (wait.note) log(wait.note)
return {
  heard,
  people: [...new Set(heard.map((h) => h.data.user))],
  busy: heard.length > 0,
  cursor: cursor.next(round, state),
  rest: wait.rest,
}
