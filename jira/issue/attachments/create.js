// Attaches input.file to the issue input.issue, then writes a comment that
// shows it, so the issue's readers see it: !name! for a PNG, JPEG or GIF,
// which Jira shows in the comment, and [^name] for any other. The comment
// names the file as Jira keeps it. Each [, ], |, ! and ^ in input.name is sent
// as _, since they end the markup.
const { api } = require("../../api.js")
const { path } = require("../../issue.js")

const call = api(input.site, input.email)

// shown gives the markup that shows the file Jira keeps as name.
function shown(name) {
  return /^image\/(png|jpeg|gif)$/.test(input.file.type) ? `!${name}!` : `[^${name}]`
}

const upload = { file: { data: input.file, name: String(input.name).replace(/[\[\]|!^]/g, "_") } }
const options = { upload, headers: { "X-Atlassian-Token": "no-check" }, timeout: 120 }
const [kept] = call("POST", path(input.issue) + "/attachments", options)
const body = shown(kept.filename)
return { sent: "comment:" + call("POST", path(input.issue) + "/comment", { json: { body } }).id }
