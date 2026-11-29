// GitLab's REST API, for the service's scripts and for a toolkit's. api(site)
// gives call for the GitLab at site, with the token of the secret
// GITLAB_TOKEN, which it holds only as a handle. A job that loads it lists
// .packs/gitlab/api.js under files and allows secret:GITLAB_TOKEN@net:<site>.
//
//   call(method, path, options)    GitLab's answer, read as JSON
//   options.raw                    the answer as text
//   options.whole                  { headers, body }
//   options.maybe                  null for a thing gone or out of the token's sight
//   other options                  http.request's, such as query, json and timeout
//   call.limit                     the latest RateLimit-Remaining, -Limit and -Reset
//
// A refusal is thrown with GitLab's status, and no error holds the address
// called. A 429's error has wait, as long as GitLab's Retry-After asks, as 60s.

// checked throws when site is not a host name.
function checked(site) {
  if (!String(site).includes("/")) return
  const want = "a host name, such as gitlab.example.com, with no https:// and no path"
  throw new Error(`GITLAB_SITE is ${want}: it is ${site}`)
}

// limited keeps the RateLimit headers of an answer in limit.
function limited(headers, limit) {
  if (headers["ratelimit-remaining"] === undefined) return
  limit.remaining = Number(headers["ratelimit-remaining"])
  limit.limit = Number(headers["ratelimit-limit"])
  limit.reset = Number(headers["ratelimit-reset"])
}

// refusal gives GitLab's refusal of a call as an error.
function refusal(where, status, headers) {
  if (status !== 429) return new Error(`GitLab answered ${where} with ${status}`)
  const wait = `${Number(headers["retry-after"]) || 60}s`
  const e = new Error(`GitLab answered ${where} with 429, and asks to wait ${wait}`)
  return Object.assign(e, { wait })
}

// read gives an answer's body as options ask for it.
function read(reply, headers, options) {
  const body = options.raw ? reply.body : reply.body ? JSON.parse(reply.body) : null
  return options.whole ? { headers, body } : body
}

exports.api = (site) => {
  checked(site)
  const base = "https://" + site + "/api/v4"
  const headers = { "PRIVATE-TOKEN": secrets.get("GITLAB_TOKEN") }
  const limit = {}
  const call = (method, path, options = {}) => {
    const { maybe, whole, raw, ...rest } = options
    const asked = Object.assign({ method, headers, as: "text", timeout: 30 }, rest)
    const reply = http.request(base + path, asked)
    const h = reply.headers || {}
    limited(h, limit)
    if (maybe && (reply.status === 403 || reply.status === 404)) return null
    const ok = reply.status >= 200 && reply.status < 300
    if (!ok) throw refusal(`${method} ${path}`, reply.status, h)
    return read(reply, h, { whole, raw })
  }
  call.limit = limit
  return call
}
