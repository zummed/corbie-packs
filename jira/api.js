// Jira's REST API, for the pack's Jira scripts and a project's own. api gives
// call for the Jira Cloud at site, signed in as email with the API token
// JIRA_TOKEN, which it holds only as a handle. A job that loads it lists
// .packs/jira/api.js under files and allows secret:JIRA_TOKEN@net:<site>.
//
// call(method, path, options) calls Jira and gives its answer, or with options.as
// "bytes" the bytes it answered; a refusal is thrown with Jira's status, so the
// job fails and says why. No error holds the address called. A thing gone or out
// of the token's sight is null where options.maybe says so. options.headers are
// sent too.

// base gives the address of the API at site, a host name.
function base(site) {
  if (String(site).includes("/")) {
    const what = "a host name, such as example.atlassian.net, with no https:// and no path"
    throw new Error(`JIRA_SITE is ${what}: it is ${site}`)
  }
  return "https://" + site + "/rest/api/2"
}

// signed gives the Authorization header of email with the token.
function signed(email) {
  const pair = secrets.text`${email}:${secrets.get("JIRA_TOKEN")}`
  return secrets.text`Basic ${secrets.encoded(pair, { as: "base64" })}`
}

// answer reads Jira's reply to a call, and throws a refusal with its status.
function answer(method, path, reply, options) {
  if (options.maybe && (reply.status === 403 || reply.status === 404)) return null
  if (reply.status < 200 || reply.status >= 300) {
    throw new Error(`Jira answered ${method} ${path.split("?")[0]} with ${reply.status}`)
  }
  if (options.as === "bytes") return reply.body
  return reply.body ? JSON.parse(reply.body) : {}
}

exports.api = (site, email) => {
  const at = base(site)
  const auth = signed(email)
  return (method, path, options) => {
    const { maybe, headers, ...rest } = options || {}
    const accept = rest.as === "bytes" ? "*/*" : "application/json"
    const sent = Object.assign({ as: "text", timeout: 30 }, rest, { method })
    sent.headers = Object.assign({}, headers, { Authorization: auth, Accept: accept })
    return answer(method, path, http.request(at + path, sent), options || {})
  }
}
