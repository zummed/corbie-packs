// Gives each of input.attachments with `file`, its contents as a blob. A file
// over input.most bytes is given back as it is.
const api = require("../api.js")

// downloaded gives an attachment with its contents: getFile gives its path.
function downloaded(a) {
  if (a.size > input.most) return a
  const path = api.call("getFile", { file_id: a.id }).file_path
  return Object.assign({}, a, { file: blobs.make(api.download(path, a.name), { type: a.type }) })
}

return input.attachments.map(downloaded)
