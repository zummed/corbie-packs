// Listens to Slack over Socket Mode for four minutes, and emits each message,
// reaction, stop and press meant for the bot, as message.js gives them. Slack
// gives the app-level token the address of one connection, and sends each event
// in an envelope, again when it is not told the envelope was received. It gives
// the cursor the next job takes.
const api = require("../api.js")
const message = require("../message.js")

const listenFor = 4 * 60 * 1000
const seen = message.begun(input.cursor, input.overhear, log)

// parsed gives the envelope a text holds. What is not JSON is logged, and is {}.
function parsed(text) {
  try {
    return JSON.parse(text) || {}
  } catch (e) {
    log(`Slack sent what is not JSON: ${text.slice(0, 100)}`)
    return {}
  }
}

// received gives the next envelope Slack sends, or null once the time is up,
// Slack closes the connection or Slack asks the listener to disconnect.
function received(socket, until) {
  const left = until - Date.now()
  if (left <= 0) return null
  let text
  try {
    text = socket.receive({ timeout: Math.ceil(left / 1000) })
  } catch (e) {
    if (e.code === "timeout") return null
    throw e
  }
  if (text === null) return null
  const envelope = parsed(text)
  return envelope.type === "disconnect" ? null : envelope
}

// handled emits what an envelope is sent as, and is true. Any failure, such as
// a network error or Slack refusing a call, is logged and is false, so the
// envelope is not acknowledged and Slack sends it again, a few times at most.
function handled(envelope) {
  try {
    const sent = message.translated(seen, envelope)
    if (sent) emit(sent.event, sent.data)
    return true
  } catch (e) {
    log(e.message)
    return false
  }
}

const link = api.post("apps.connections.open", {}, "SLACK_APP_TOKEN")
const socket = websocket.connect(link.url, { timeout: 30 })
const until = Date.now() + listenFor
let envelope = received(socket, until)
while (envelope !== null) {
  const id = envelope.envelope_id
  if (id && handled(envelope)) socket.send(JSON.stringify({ envelope_id: id }))
  envelope = received(socket, until)
}
socket.close()
return { cursor: message.ended(seen) }
