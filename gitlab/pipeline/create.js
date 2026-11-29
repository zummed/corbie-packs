// Starts a pipeline of the project input.project on input.ref, a branch or a
// tag, with input.variables, each a name and its text.
const call = require("../api.js").api(input.site)
const { projectPath } = require("../issue.js")

const given = Object.entries(input.variables || {})
const variables = given.map(([key, value]) => ({ key, value: String(value) }))
const json = { ref: input.ref, variables }
const p = call("POST", `${projectPath(input.project)}/pipeline`, { json })
return { id: p.id, status: p.status, ref: p.ref, url: p.web_url }
