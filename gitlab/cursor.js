// The cursor of the GitLab listener, which a round is given and gives on:
//
//   since      GitLab's time when the round started
//   start      two minutes before the first round started; nothing before it is read
//   iids       the highest issue IID seen, by project
//   seen       the notes and events already heard that the next round reads again
//   issues     each issue's labels, milestone and state when last read
//   waiting    the opened issues not heard until nobody has changed them for settle
//   questions  the question waiting on each issue, from the bot's own comments
//
// These functions give what a round reads by its cursor, the next cursor, and
// how long the listener rests. Each list in the cursor is bounded, to stay far
// below the 256 KiB a job's output may hold.
const { chatOf } = require("./issue.js")

const overlap = 120 * 1000

// windowOf gives a round's window at GitLab's time now: it reads from two
// minutes before the last round started, since GitLab moves an issue's
// updated_at at most once a minute for a comment, and the next round from next.
function windowOf(before, now) {
  const start = before.start ?? now - overlap
  const from = Math.max((before.since ?? now) - overlap, start)
  return { start, from, next: Math.max(now - overlap, start) }
}

// marked gives the highest IID seen in each project, with the projects of
// issues moved last, so that a cursor that keeps the last 500 keeps them.
// known holds the highest IID of each project before this round.
function marked(before, issues, known) {
  const iids = Object.assign({}, before.iids)
  for (const { project, iid } of issues) {
    const mark = Math.max(iids[project] ?? known[project], iid)
    delete iids[project]
    iids[project] = mark
  }
  return iids
}

// item gives what read is given of an issue: issue is the issue as it was
// listed, or null for a waiting issue not changed. An issue is opened when
// its IID is past the highest its project had.
function item(before, chat, issue, known) {
  const { project, iid } = chatOf(chat)
  const opened = issue !== null && iid > known[project]
  const waited = (before.waiting || []).find((w) => w.chat === chat)?.note ?? null
  const was = before.issues?.[chat] ?? null
  return { chat, project, iid, issue, opened, was, waited }
}

// items gives each changed issue, then each waiting issue not changed.
function items(before, issues, known) {
  const chats = new Set(issues.map((is) => `${is.project}#${is.iid}`))
  const out = issues.map((is) => item(before, `${is.project}#${is.iid}`, is, known))
  const waiting = (before.waiting || []).filter((w) => !chats.has(w.chat))
  return out.concat(waiting.map((w) => item(before, w.chat, null, known)))
}

// newest gives the n entries of a map with the latest at.
function newest(map, n) {
  return Object.fromEntries(Object.entries(map).sort((a, b) => b[1].at - a[1].at).slice(0, n))
}

// next gives the cursor the next round starts from, of the round changes gave
// and the state heard.js gave after it.
function next(round, state) {
  return {
    since: round.now,
    start: round.start,
    iids: Object.fromEntries(Object.entries(round.iids).slice(-500)),
    seen: state.seen,
    issues: newest(state.issues, 300),
    waiting: state.waiting.slice(-100),
    questions: newest(state.questions, 100),
  }
}

// rest gives how long to wait for the next round, as { rest, note }: 30
// seconds, or when GitLab takes few more calls, until it takes more, with a
// note that says so. now is GitLab's time.
function rest(limits, now) {
  const l = limits.filter((x) => x.remaining !== undefined)
    .sort((a, b) => a.remaining - b.remaining)[0]
  if (!l || l.remaining >= Math.max(10, l.limit / 10)) return { rest: "30s" }
  const wait = Math.min(Math.max(Math.ceil(l.reset - now / 1000), 30), 3600)
  const until = new Date(l.reset * 1000).toISOString()
  const note = `GitLab takes ${l.remaining} more asks until ${until}; asking again in ${wait}s`
  return { rest: `${wait}s`, note }
}

exports.windowOf = windowOf
exports.marked = marked
exports.items = items
exports.next = next
exports.rest = rest
