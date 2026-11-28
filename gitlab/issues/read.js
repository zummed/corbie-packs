// Gives the issue input.iid of input.project: its title, description, state,
// labels, milestone, assignees, author, times, address and files.
const call = require("../api.js").api(input.site)
const { issuePath, attachments } = require("../issue.js")

const is = call("GET", issuePath(input.project, input.iid))
const description = is.description || ""
return {
  iid: is.iid,
  title: is.title,
  description,
  state: is.state,
  labels: is.labels || [],
  milestone: is.milestone ? is.milestone.title : null,
  assignees: (is.assignees || []).map((a) => a.username),
  author: is.author.username,
  created: is.created_at,
  updated: is.updated_at,
  url: is.web_url,
  attachments: attachments(description, input.project),
}
