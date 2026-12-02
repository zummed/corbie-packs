// Each check is what the library gave, then what it should give.
const issue = require("./.packs/jira/issue.js")

const ann = { accountId: "a1", displayName: "Ann Lee" }
const bot = { accountId: "b0", displayName: "Grouse" }
const team = { type: "role", value: "Administrators" }

// attachment gives one of an issue's files, added at a time.
function attachment(id, filename, created) {
  const at = { self: "https://example.atlassian.net/rest/api/2/attachment/" + id }
  const about = { id, filename, author: ann, created, size: 120, mimeType: "text/plain" }
  return Object.assign(at, about)
}

// comment gives a comment of an issue, by author, with more fields.
function comment(id, author, body, more) {
  const made = { created: "2026-10-05T09:00:00.000+0000", updated: "2026-10-05T09:00:00.000+0000" }
  return Object.assign({ id, author, body }, made, more)
}

const older = attachment("10010", "log.txt", "2026-10-05T09:00:00.000+0000")
const newer = attachment("10011", "log.txt", "2026-10-05T10:00:00.000+0000")
const secret = attachment("10012", "keys.txt", "2026-10-05T09:00:00.000+0000")
const hidden = comment("10022", ann, "see [^keys.txt]", { visibility: team })
const fields = { attachment: [older, secret], comment: { comments: [hidden], total: 1 } }

const internal = comment("10023", ann, "staff only", { jsdPublic: false })
const said = [comment("10021", ann, "hi"), hidden, internal, comment("10024", bot, "On it.")]

// call answers the issue PROJ-7 and its latest comments, newest first, as Jira does.
function call(method, path, options) {
  const f = { summary: "Fix the build", description: "It fails.", reporter: ann,
    updated: "2026-10-05T11:00:00.000+0000", attachment: [older, secret],
    comment: { startAt: 0, maxResults: 50, total: 4, comments: said } }
  if (path === "/issue/PROJ-7") return { id: "10001", key: "PROJ-7", fields: f }
  if (path !== "/issue/PROJ-7/comment") return options.maybe ? null : {}
  return { startAt: 0, maxResults: 50, total: 4, comments: said.slice().reverse() }
}

const read = issue.read(call, "PROJ-7")
const more = (m, p, o) => Object.assign(call(m, p, o), p.endsWith("/comment") ? { total: 60 } : {})
const lines = (entries) => entries.map((e) => e.line)
const checks = {
  "an issue's path is its key": [issue.path("PROJ-7"), "/issue/PROJ-7"],
  "an issue's path is its ID": [issue.path(10001), "/issue/10001"],
  "Jira's time is read with its zone": [issue.when("2026-10-05T09:00:00.000+0200"),
    Date.UTC(2026, 9, 5, 7)],
  "a comment for a role is not open": [issue.open(hidden), false],
  "an internal comment is not open": [issue.open({ jsdPublic: false }), false],
  "a plain comment is open": [issue.open(comment("1", ann, "hi")), true],
  "a file is its name, type, size and ID": [issue.file(older),
    { name: "log.txt", type: "text/plain", size: 120, id: "10010" }],
  "a file with no type is bytes": [issue.file({ id: 1, filename: "a" }).type,
    "application/octet-stream"],
  "a file a restricted comment names is not shared": [issue.shared(fields).map((a) => a.id),
    ["10010"]],
  "a comment names a file shown or linked": [["!log.txt!", "!log.txt|thumbnail!", "[^log.txt]",
    "log.txt"].map((b) => issue.linked([older], b).length), [1, 1, 1, 0]],
  "of two files with one name, a comment names the newest":
    [issue.linked([newer, older], "[^log.txt]").map((f) => f.id), ["10011"]],
  "an issue read is its text, reporter and files": [[read.text, read.reporter, read.files.length],
    ["Fix the build\n\nIt fails.", { id: "a1", name: "Ann Lee" }, 1]],
  "an issue read has its open comments, oldest first": [read.comments.map((c) => c.id),
    ["10021", "10024"]],
  "an issue read with all its comments is complete": [read.complete, true],
  "an issue read with fewer comments than Jira has is not complete":
    [issue.read(more, "PROJ-7").complete, false],
  "an issue gone is null": [issue.read(call, "PROJ-8"), null],
  "an issue's own message has the comments before it": [lines(issue.history(read, null, "b0")),
    ["Ann Lee: hi", "you: On it."]],
  "a comment's message has the issue and the comments before it":
    [lines(issue.history(read, 10024, "b0")), ["Ann Lee: Fix the build\n\nIt fails.",
      "Ann Lee: hi"]],
  "the issue in a history has its files": [issue.history(read, 10024, "b0")[0].attachments,
    [{ name: "log.txt", type: "text/plain", size: 120, id: "10010" }]],
}

const wrong = (name) => JSON.stringify(checks[name][0]) !== JSON.stringify(checks[name][1])
const gave = (name) => `${name}: gave ${JSON.stringify(checks[name][0])}`
const failed = Object.keys(checks).filter(wrong)
if (failed.length) throw new Error(failed.map(gave).join("; "))
return `${Object.keys(checks).length} checks passed`
