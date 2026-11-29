// Gives the file input.path of the project input.project's repository, at the
// branch, tag or commit input.ref, by default HEAD, as text.
const call = require("../../api.js").api(input.site)
const { projectPath } = require("../../issue.js")

const ref = input.ref || "HEAD"
const path = `${projectPath(input.project)}/repository/files/${encodeURIComponent(input.path)}/raw`
const text = call("GET", path, { query: { ref }, raw: true })
return { project: input.project, path: input.path, ref, text }
