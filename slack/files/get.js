// Gives each of input.attachments with `file`, its contents as a blob,
// downloaded with the bot token, which needs the scope files:read. A file over
// input.most bytes is given back as it is.
const api = require("../api.js")

// downloaded gives an attachment with its contents.
function downloaded(a) {
  if (a.size > input.most) return a
  return Object.assign({}, a, { file: blobs.make(api.download(a), { type: a.type }) })
}

return input.attachments.map(downloaded)
