// Uploads input.file, named input.name, to the project input.project. With an
// issue, input.iid, a comment there is the link GitLab gives for it.
const call = require("../api.js").api(input.site)
const { projectPath, comment } = require("../issue.js")

const upload = { file: { data: input.file, name: input.name } }
const file = call("POST", `${projectPath(input.project)}/uploads`, { upload, timeout: 120 })
const out = { markdown: file.markdown, url: file.url }
if (input.iid) out.note = comment(call, input, file.markdown).id
return out
