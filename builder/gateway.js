// A gateway's routes for a tree's files, for the pack's scripts and a
// project's own. Each function takes gateway, the host and port the value
// GATEWAY gives, and signs in with the secret GATEWAY_TOKEN, which it holds
// only as a handle. The token names the client that owns the tree. A job
// that loads it lists .packs/builder/gateway.js under files and allows
// secret:GATEWAY_TOKEN@net.unencrypted:<gateway>.

// signed gives the Authorization header that shows the token.
function signed() {
  return { Authorization: secrets.text`Bearer ${secrets.get("GATEWAY_TOKEN")}` }
}

// answered gives a reply's JSON, and throws the gateway's words for a refusal.
function answered(reply, what) {
  let said = { error: String(reply.body).slice(0, 300) }
  try { said = JSON.parse(reply.body) } catch (e) { /* the body is no JSON */ }
  if (reply.status === 200) return said
  throw new Error(`the gateway answered ${reply.status} for ${what}: ${said.error || ""}`)
}

// tree gives the files of the tree at a prefix, as { version, files }.
function tree(gateway, at) {
  const where = "http://" + gateway + "/trees"
  const reply = http.get(where, { query: { at }, headers: signed(), timeout: "60s" })
  return answered(reply, "the files of " + at)
}

// part gives a file of a tree as a file of an upload form.
function part(path, file) {
  if (file.text !== undefined) return { data: file.text, name: path }
  return { data: crypto.decode(file.base64, { from: "base64", as: "bytes" }), name: path }
}

// submit records files as the tree at a prefix, if the tree is at the version from.
function submit(gateway, at, from, files) {
  const upload = { submit: JSON.stringify({ at, from }) }
  for (const path of Object.keys(files).sort()) upload["file:" + path] = part(path, files[path])
  const where = "http://" + gateway + "/trees"
  const reply = http.post(where, { upload, headers: signed(), timeout: "5m" })
  return answered(reply, "the submit of " + at)
}

exports.tree = tree
exports.submit = submit
