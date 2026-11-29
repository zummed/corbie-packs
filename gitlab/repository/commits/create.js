// Commits input.actions to the branch input.branch of the project
// input.project, with the message input.message, starting a new branch from
// input.start_branch when it is given.
const call = require("../../api.js").api(input.site)
const { projectPath } = require("../../issue.js")

const body = { branch: input.branch, commit_message: input.message, actions: input.actions }
if (input.start_branch) body.start_branch = input.start_branch
const c = call("POST", `${projectPath(input.project)}/repository/commits`, { json: body })
return { id: c.id, short_id: c.short_id, title: c.title, url: c.web_url || null }
