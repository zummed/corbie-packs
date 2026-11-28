// Gives the latest hundred public comments on the issue input.iid of
// input.project, oldest first.
const call = require("../../api.js").api(input.site)
const { issuePath, attachments, isPublic } = require("../../issue.js")

// shown gives a note as this call gives a comment.
function shown(n) {
  const { id, author } = n
  const files = attachments(n.body, input.project)
  const who = { user: String(author.id), name: author.name, username: author.username }
  return Object.assign({ id }, who, { text: n.body, created: n.created_at, attachments: files })
}

const query = { sort: "desc", order_by: "created_at", per_page: "100" }
const notes = call("GET", `${issuePath(input.project, input.iid)}/notes`, { query })
return notes.filter(isPublic).reverse().map(shown)
