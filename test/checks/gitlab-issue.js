// Each check is what the library gave, then what it should give.
const issue = require("./.packs/gitlab/issue.js")

const ann = { id: 2, username: "ann", name: "Ann Lee", state: "active" }
const secret = "0123456789abcdef0123456789abcdef"
const upload = (name) => `/uploads/${secret}/${name}`
const at = (name) => `/projects/g%2Fp/uploads/${secret}/${name}`
const ask = "Deploy?\n<!-- bot question k1 yes no%20yet -->"
const answered = "Deploying.\n<!-- bot answered k1 -->"

// thrown gives the message of what f throws, or null.
function thrown(f) {
  try {
    f()
    return null
  } catch (e) {
    return e.message
  }
}

// call gives what a comment sends GitLab: the method, the path and the JSON.
function call(method, path, options) {
  return { method, path, json: options.json }
}

const gitlab = {
  id: 501, iid: 7, project_id: 40, title: "Fix", description: null, state: "opened",
  created_at: "2026-03-01T11:00:00.000Z", updated_at: "2026-03-01T11:30:00.000Z",
  labels: ["bug"], author: ann, assignees: [ann], confidential: false,
  milestone: { id: 3, iid: 1, project_id: 40, title: "v1", state: "active" },
}
const linked = `![shot](${upload("shot.png")}) and [report](${upload("report.pdf")}), ` +
  `[again](${upload("report.pdf")})`
const outside = `[a](https://e.com${upload("a.txt")}) [b](${upload("..")}) ` +
  `[c](${upload("%2e%2e")}) [d](/uploads/12/d.txt)`

const checks = {
  "a project's path is escaped": [issue.projectPath("g/sub/p"), "/projects/g%2Fsub%2Fp"],
  "an issue's path is under its project's": [issue.issuePath("g/p", 7), "/projects/g%2Fp/issues/7"],
  "a chat is a project and an IID": [issue.chatOf("g/sub/p#12"), { project: "g/sub/p", iid: 12 }],
  "a chat with no IID is refused": [thrown(() => issue.chatOf("g/p")), "GitLab has no issue g/p: " +
    "a chat is a project's path, #, and an issue's number, as group/project#7"],
  "a text's uploads are its files, each once": [issue.attachments(linked, "g/p"),
    [{ name: "shot.png", type: "image/png", id: at("shot.png") },
      { name: "report.pdf", type: "application/pdf", id: at("report.pdf") }]],
  "a link to another host, a parent or a short secret is no file":
    [issue.attachments(outside, "g/p"), []],
  "an issue is what the listener reads of it": [issue.brief(gitlab, "g/p"), {
    project: "g/p", iid: 7, title: "Fix", description: "", state: "opened",
    created_at: "2026-03-01T11:00:00.000Z", updated_at: "2026-03-01T11:30:00.000Z",
    labels: ["bug"], author: { id: 2, username: "ann", name: "Ann Lee" },
    milestone: { id: 3, title: "v1" }, assignees: [{ username: "ann" }],
  }],
  "an issue with no milestone has null": [issue.brief({ ...gitlab, milestone: null }, "g/p")
    .milestone, null],
  "a system, internal or confidential note is not public":
    [[{ system: true }, { internal: true }, { confidential: true }, {}].map(issue.isPublic),
      [false, false, false, true]],
  "a question gives its key and choices": [issue.asked.exec(ask).slice(1), ["k1", " yes no%20yet"]],
  "an answered line gives its key": [issue.closed.exec(answered)[1], "k1"],
  "a text loses every question line": [issue.unmarked(ask + "\n" + answered),
    "Deploy?\n\nDeploying.\n"],
  "a comment loses question lines in its text and keeps its end":
    [issue.comment(call, { project: "g/p", iid: 7 }, ask, "\n<!-- bot answered k1 -->"), {
      method: "POST", path: "/projects/g%2Fp/issues/7/notes",
      json: { body: "Deploy?\n\n<!-- bot answered k1 -->" },
    }],
}

const wrong = (name) => JSON.stringify(checks[name][0]) !== JSON.stringify(checks[name][1])
const gave = (name) => `${name}: gave ${JSON.stringify(checks[name][0])}`
const failed = Object.keys(checks).filter(wrong)
if (failed.length) throw new Error(failed.map(gave).join("; "))
return `${Object.keys(checks).length} checks passed`
