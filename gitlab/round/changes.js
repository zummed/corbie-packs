// Gives what a round of the GitLab listener reads: the bot, GitLab's time by
// its Date header, the round's window, and the issues to read. They are the
// issues of input.projects and input.group changed since two minutes before
// the last round started, oldest first, since GitLab moves an issue's
// updated_at at most once a minute for a comment, then the opened issues still
// waiting. With no cursor the round is quiet, and its window starts two
// minutes before now. When GitLab answers 429, it gives only wait, as long as
// GitLab asks, and the round reads nothing.
const call = require("../api.js").api(input.site)
const { projectPath, chatOf, brief } = require("../issue.js")
const { windowOf, marked, items } = require("../cursor.js")

const before = input.cursor || {}

// seconds reads a length of time: a number with s, m or h.
function seconds(text) {
  const m = /^(\d+)(s|m|h)$/.exec(String(text))
  if (!m) throw new Error(`settle is a number with s, m or h, as 2m, and not ${text}`)
  return Number(m[1]) * { s: 1, m: 60, h: 3600 }[m[2]]
}

// sources gives each place to list issues from: each project, then the group.
function sources() {
  const out = input.projects.map((project) => ({ path: projectPath(project), project }))
  if (input.group) out.push({ path: `/groups/${encodeURIComponent(input.group)}` })
  if (out.length) return out
  const want = "give it projects:, a list of projects' paths, or group:, a group's path"
  throw new Error(`the GitLab listener reads nothing: ${want}`)
}

// listed gives the issues of a source updated since from, newest first. A list
// GitLab pages as it changes can give one twice, never miss one.
function listed(source, from) {
  const out = []
  const shape = { order_by: "updated_at", sort: "desc", state: "all", per_page: "100" }
  for (let page = 1; ; page++) {
    const query = { updated_after: new Date(from).toISOString(), page: String(page), ...shape }
    const got = call("GET", `${source.path}/issues`, { query })
    const inside = got.filter((is) => Date.parse(is.updated_at) >= from)
    out.push(...inside.map((is) => brief(is, source.project || projectOf(is))))
    if (got.length < 100 || inside.length < got.length) return out
  }
}

// projectOf gives the project of an issue a group listed.
function projectOf(is) {
  return chatOf(is.references.full).project
}

// changed gives the issues of places changed since from, oldest first, each once.
function changed(places, from) {
  const byChat = new Map()
  for (const source of places) {
    for (const is of listed(source, from)) byChat.set(`${is.project}#${is.iid}`, is)
  }
  return [...byChat.values()].reverse()
}

// highest gives the highest IID of a project's issues made before from, or 0
// for none. Any issue made since is listed in this round or was in an earlier
// one, so this is the mark of a project not seen before.
function highest(project, from) {
  const shape = { order_by: "created_at", sort: "desc", state: "all", per_page: "1" }
  const query = { created_before: new Date(from).toISOString(), ...shape }
  const top = call("GET", `${projectPath(project)}/issues`, { query })
  return top.length ? top[0].iid : 0
}

// marks gives the highest IID seen in each project of issues before this round.
function marks(issues, from) {
  const out = {}
  for (const { project } of issues) {
    out[project] ??= before.iids?.[project] ?? highest(project, from)
  }
  return out
}

// round gives what the round reads.
function round() {
  const settle = seconds(input.settle) * 1000
  const places = sources()
  const me = call("GET", "/user", { whole: true })
  const now = Date.parse(me.headers["date"])
  if (!now) throw new Error("GitLab gave no Date header to tell its time by")
  const span = windowOf(before, now)
  const issues = changed(places, span.from)
  const known = marks(issues, span.from)
  return {
    bot: { id: me.body.id, username: me.body.username },
    now,
    ...span,
    quiet: !input.cursor,
    settle,
    iids: marked(before, issues, known),
    items: items(before, issues, known),
    limit: call.limit,
  }
}

try {
  return round()
} catch (e) {
  if (e.wait === undefined) throw e
  log(e.message)
  return { wait: e.wait }
}
