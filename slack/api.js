// Slack's Web API client, which every Slack script uses. It sends the bot token
// SLACK_TOKEN, or the app-level token SLACK_APP_TOKEN where a call names it,
// and holds each only as a handle. A refusal is thrown with Slack's word as
// the error's `slack`, so the job fails and says why.
const site = "https://slack.com/api"

// bearer gives the headers that carry the token of a secret.
function bearer(token) {
  return { Authorization: secrets.text`Bearer ${secrets.get(token)}` }
}

// answer reads Slack's answer to a method, and throws a refusal in Slack's words.
function answer(method, reply) {
  if (reply.status === 429) throw new Error(`Slack answered ${method} with 429, too many calls`)
  let found
  try {
    found = JSON.parse(reply.body)
  } catch (e) {
    const status = `status ${reply.status}`
    throw new Error(`Slack answered ${method} with ${status} and no answer it could read`)
  }
  if (found.ok) return found
  const e = new Error(`Slack refused ${method}: ${found.error}`)
  e.slack = found.error
  throw e
}

// get calls a method that reads, with its query, and gives Slack's answer.
function get(method, query = {}) {
  const options = { headers: bearer("SLACK_TOKEN"), query, as: "text", timeout: 30 }
  return answer(method, http.get(`${site}/${method}`, options))
}

// post calls a method with body as JSON, and gives Slack's answer.
function post(method, body, token = "SLACK_TOKEN") {
  const options = { headers: bearer(token), json: body, as: "text", timeout: 30 }
  return answer(method, http.post(`${site}/${method}`, options))
}

// listed gives the ID of the channel called name, of those the bot can see.
function listed(name) {
  const query = { types: "public_channel,private_channel", exclude_archived: "true", limit: "200" }
  for (let page = 0; page < 20; page++) {
    const part = get("conversations.list", query)
    const found = (part.channels || []).find((c) => c.name === name)
    if (found) return found.id
    query.cursor = (part.response_metadata || {}).next_cursor
    if (!query.cursor) break
  }
  throw new Error(`Slack has no channel #${name} the bot can see`)
}

// channel gives the ID of the conversation `to` names: a conversation's ID as
// it is, the bot's direct message with the person a member ID names, and the
// channel a #name names.
function channel(to) {
  if (/^[UW][A-Z0-9]+$/.test(to)) return post("conversations.open", { users: to }).channel.id
  return to.startsWith("#") ? listed(to.slice(1)) : to
}

// place gives the conversation and thread `in` names, as { channel, thread }:
// a conversation, a channel's #name or a person's member ID, each with /thread.
function place(where) {
  const [to, thread] = String(where).split("/")
  return { channel: channel(to), thread }
}

// at gives the fields of a post in a place: its channel, and in a thread its thread_ts.
function at(where) {
  const fields = { channel: where.channel }
  if (where.thread) fields.thread_ts = where.thread
  return fields
}

// download gives the bytes of a file Slack keeps, at the address `id` of an
// attachment. Slack answers a token that may not read the file with its
// sign-in page.
function download(a) {
  const reply = http.get(a.id, { headers: bearer("SLACK_TOKEN"), as: "bytes", timeout: 120 })
  const type = reply.headers["content-type"] || ""
  const signIn = /^text\/html/.test(type) && !/^text\/html/.test(a.type)
  if (reply.status === 200 && !signIn) return reply.body
  const why = `status ${reply.status} and ${type || "no type"}`
  throw new Error(`Slack answered the download of ${a.name} with ${why}`)
}

exports.get = get
exports.post = post
exports.place = place
exports.at = at
exports.download = download
