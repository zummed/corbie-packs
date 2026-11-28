// An issue as the pack's Jira scripts read it: its path in the API, its files,
// the files a comment names, its public comments and the history before a
// message. A job that loads it lists .packs/jira/issue.js under files.
const most = 50

// path gives an issue's path in the API, from its key or its ID.
function path(key) {
  return "/issue/" + encodeURIComponent(String(key))
}

// when reads one of Jira's times, as 2026-10-05T09:00:00.000+0000, as milliseconds.
function when(text) {
  return Date.parse(String(text).replace(/([+-]\d\d)(\d\d)$/, "$1:$2"))
}

// open says whether everyone who can read the issue can read a comment: one
// with a visibility is for a role or a group, and jsdPublic false is Service
// Management's internal comment.
function open(c) {
  return !c.visibility && c.jsdPublic !== false
}

// file describes one of an issue's attachments for a message.
function file(a) {
  const type = a.mimeType || "application/octet-stream"
  return { name: a.filename, type, size: a.size, id: String(a.id) }
}

// names says whether wiki markup shows a file, as !name! or !name|…!, or links
// to it, as [^name]. An external image, as !https://…!, names no file.
function names(body, a) {
  return [`!${a.filename}!`, `!${a.filename}|`, `[^${a.filename}]`].some((s) => body.includes(s))
}

// shared gives the attachments of an issue's fields but each a restricted
// comment names, since Jira tells such a file from another only by its name.
function shared(fields) {
  const comments = (fields.comment && fields.comment.comments) || []
  const restricted = comments.filter((c) => !open(c)).map((c) => c.body || "").join("\n")
  return (fields.attachment || []).filter((a) => !names(restricted, a))
}

// linked gives the files a comment names, of an issue's attachments. Of two
// with one name, it gives the newest.
function linked(attachments, body) {
  const shown = attachments.filter((a) => names(body, a))
  shown.sort((a, b) => when(a.created) - when(b.created))
  return [...new Map(shown.map((a) => [a.filename, a])).values()].map(file)
}

// by gives who wrote a thing, as a history names them.
function by(author) {
  const a = author || {}
  return { id: a.accountId, name: a.displayName || a.accountId }
}

// comment gives a public comment as a history reads it.
function comment(c) {
  return { id: c.id, by: by(c.author), body: c.body || "" }
}

// read gives an issue, or null when it is gone or out of the token's sight:
// its text, reporter, files and time of change, and its public comments of
// the latest 50, oldest first. complete says whether those were every comment.
function read(call, key) {
  const fields = "summary,description,reporter,updated,attachment,comment"
  const found = call("GET", path(key), { query: { fields }, maybe: true })
  if (!found) return null
  const f = found.fields || {}
  const query = { orderBy: "-created", maxResults: String(most) }
  const page = call("GET", path(key) + "/comment", { query })
  const comments = page.comments || []
  return {
    text: (f.summary || "") + "\n\n" + (f.description || ""),
    reporter: by(f.reporter),
    updated: f.updated,
    files: shared(f).map(file),
    comments: comments.slice().reverse().filter(open).map(comment),
    complete: page.total === undefined ? comments.length < most : page.total <= comments.length,
  }
}

// history gives the entries before a message on an issue that read gave,
// oldest first, each { line, attachments }. With before a comment's ID, they
// are the issue with its files and each public comment before that one; with
// before null, for the issue's own message, each public comment. me is the
// bot's account, named you.
function history(issue, before, me) {
  const name = (who) => (who.id === me ? "you" : who.name)
  const earlier = issue.comments.filter((c) => before === null || Number(c.id) < before)
  const lines = earlier.map((c) => ({ line: name(c.by) + ": " + c.body }))
  if (before === null) return lines
  return [{ line: name(issue.reporter) + ": " + issue.text, attachments: issue.files }, ...lines]
}

exports.path = path
exports.when = when
exports.open = open
exports.file = file
exports.shared = shared
exports.linked = linked
exports.read = read
exports.history = history
