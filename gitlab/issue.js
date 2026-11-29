// What GitLab's scripts share about an issue: its path in the API, the chat it
// is, the files its text links to, which notes are public, the lines that mark
// a question, and writing a comment. A chat is an issue, written
// <project's path>#<issue's IID>.
const types = require("../shared/types.js")

// projectPath gives a project's path in the API.
function projectPath(project) {
  return `/projects/${encodeURIComponent(project)}`
}

// issuePath gives an issue's path in the API.
function issuePath(project, iid) {
  return `${projectPath(project)}/issues/${iid}`
}

// chatOf gives a chat's project and its issue's IID.
function chatOf(chat) {
  const at = String(chat).lastIndexOf("#")
  const iid = String(chat).slice(at + 1)
  if (at > 0 && /^\d+$/.test(iid)) return { project: String(chat).slice(0, at), iid: Number(iid) }
  const want = "a chat is a project's path, #, and an issue's number, as group/project#7"
  throw new Error(`GitLab has no issue ${chat}: ${want}`)
}

// attachments gives the files a text links to. GitLab writes an upload as
// ![alt](/uploads/<secret>/<name>) or [name](/uploads/<secret>/<name>), a path
// in the issue's own project. A link to another project or host is none, and so
// is a name that could leave the upload's directory: dots only, or an escaped
// . / or \. GitLab gives no file's type, so its name's extension does.
function attachments(text, project) {
  const found = new Map()
  for (const m of String(text).matchAll(/\]\(\/uploads\/([0-9a-f]{32})\/([^\/\\()\s?#]+)\)/g)) {
    const name = m[2]
    if (/^\.+$/.test(name) || /%2e|%2f|%5c/i.test(name)) continue
    const id = `${projectPath(project)}/uploads/${m[1]}/${name}`
    found.set(id, { name, type: types.of(name, "application/octet-stream"), id })
  }
  return [...found.values()]
}

// brief gives what the listener reads of an issue GitLab gave, of project.
function brief(is, project) {
  const { iid, title, state, created_at, updated_at } = is
  return {
    project, iid, title, description: is.description || "", state, created_at, updated_at,
    labels: is.labels || [],
    author: { id: is.author.id, username: is.author.username, name: is.author.name },
    milestone: is.milestone ? { id: is.milestone.id, title: is.milestone.title } : null,
    assignees: (is.assignees || []).map((a) => ({ username: a.username })),
  }
}

// isPublic says whether everyone who can read the issue can read a note: an
// answer is public, so an internal note is never heard nor given as history.
function isPublic(note) {
  return !note.system && !note.internal && !note.confidential
}

// A question is a comment of the bot's that ends with a line GitLab does not
// show: <!-- bot question <key> <choice> ... --> while it waits, each choice
// URL-encoded. A later comment of the bot's that holds <!-- bot answered <key> -->
// closes it. The bot writes them only at the end of a question and of the
// comment that closes it, since comment takes them out of every text it writes.
const asked = /<!-- bot question (\S+)((?: \S+)+) -->/
const closed = /<!-- bot answered (\S+) -->/

// unmarked gives a text with every question line taken out.
function unmarked(text) {
  let out = String(text)
  while (asked.test(out) || closed.test(out)) out = out.replace(asked, "").replace(closed, "")
  return out
}

// comment writes text, with every question line taken out, and then end, as a
// comment on an issue, and gives GitLab's note.
function comment(call, { project, iid }, text, end = "") {
  const body = unmarked(text) + end
  return call("POST", `${issuePath(project, iid)}/notes`, { json: { body } })
}

exports.projectPath = projectPath
exports.issuePath = issuePath
exports.chatOf = chatOf
exports.attachments = attachments
exports.brief = brief
exports.isPublic = isPublic
exports.asked = asked
exports.closed = closed
exports.unmarked = unmarked
exports.comment = comment
