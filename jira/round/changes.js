// Lists what changed in the projects input.projects since input.since, or
// since now when it is null: each issue opened and each public comment
// written by someone but the bot, oldest first. What came at input.since
// itself is listed unless input.seen holds it. It gives them as things, each
// { at, id, issue, from, text, files }, with the bot's account ID and since.
const { api } = require("../api.js")
const { when, open, shared, linked } = require("../issue.js")

const call = api(input.site, input.email)
const since = input.since === null ? Date.now() : Date.parse(input.since)
const me = call("GET", "/myself").accountId

// jql asks for each issue of the projects updated since a little before since.
function jql() {
  const minutes = Math.ceil((Date.now() - since) / 60000) + 2
  const projects = input.projects.map((p) => JSON.stringify(p)).join(", ")
  return `project in (${projects}) AND updated >= -${minutes}m ORDER BY updated ASC`
}

// issues gives the issues the search finds, with their comments and files, in
// at most ten pages of 50.
function issues() {
  const fields = "summary,description,reporter,created,comment,attachment"
  const query = { jql: jql(), fields, maxResults: "50" }
  const out = []
  for (let page = 0; page < 10; page++) {
    const found = call("GET", "/search/jql", { query })
    out.push(...(found.issues || []))
    if (!found.nextPageToken || found.isLast) break
    query.nextPageToken = found.nextPageToken
  }
  return out
}

// opening gives the thing of an issue's opening.
function opening(issue) {
  const f = issue.fields || {}
  return {
    at: when(f.created),
    id: "issue:" + issue.id,
    issue: issue.key,
    from: (f.reporter || {}).accountId,
    text: (f.summary || "") + "\n\n" + (f.description || ""),
    files: [],
  }
}

// comments gives the things of an issue's public comments, each with the
// files it names. The bot writes public comments, so one that only some can
// read is left out.
function comments(issue) {
  const f = issue.fields || {}
  const files = shared(f)
  const said = (c) => ({
    at: when(c.created),
    id: "comment:" + c.id,
    issue: issue.key,
    from: (c.author || {}).accountId,
    text: c.body || "",
    files: linked(files, c.body || ""),
  })
  return ((f.comment && f.comment.comments) || []).filter(open).map(said)
}

// fresh says whether a thing is to be listed.
function fresh(t) {
  if (!t.from || t.from === me) return false
  return t.at > since || (t.at === since && !input.seen.includes(t.id))
}

const things = issues().flatMap((i) => [opening(i), ...comments(i)]).filter(fresh)
things.sort((a, b) => a.at - b.at)
return { me, since: new Date(since).toISOString(), things }
