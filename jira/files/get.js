// Downloads each of input.attachments, a message's files, from the site
// itself: by default Jira answers with a redirect to another host, which the
// token may not go to, so each download asks for none and follows none.
const { api } = require("../api.js")

const call = api(input.site, input.email)

// download gives a file with its contents as a blob, or as it is when it is
// over input.most bytes.
function download(a) {
  if (a.size > input.most) return a
  const path = "/attachment/content/" + encodeURIComponent(a.id)
  const options = { query: { redirect: "false" }, redirects: false, as: "bytes", timeout: 120 }
  return Object.assign({}, a, { file: blobs.make(call("GET", path, options), { type: a.type }) })
}

return input.attachments.map(download)
