// Gives each of input.attachments with its size and `file`, its contents as a
// blob, downloaded through the API with the token. A file over input.most
// bytes, by HEAD's Content-Length or by what GET gave, is given with its size
// alone. GitLab answers every file as application/octet-stream, so each keeps
// the type its name gave it.
const call = require("../api.js").api(input.site)

// length gives a file's size by HEAD's Content-Length, or NaN with none.
function length(a) {
  return Number(call("HEAD", a.id, { whole: true, raw: true }).headers["content-length"])
}

// downloaded gives a file with its size, and with its contents when it is small enough.
function downloaded(a) {
  const size = length(a)
  if (size > input.most) return Object.assign({}, a, { size })
  const bytes = call("GET", a.id, { raw: true, as: "bytes", timeout: 120 })
  if (bytes.length > input.most) return Object.assign({}, a, { size: bytes.length })
  return Object.assign({}, a, { size: bytes.length, file: blobs.make(bytes, { type: a.type }) })
}

return input.attachments.map(downloaded)
