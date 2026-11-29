// Sets the agent session of the thread input.in, conversation/thread, to
// processing for any input.text, under which Slack shows "Working..." and its
// stop button, and to active for an empty one. Slack keeps a session only in a
// thread.
const api = require("../api.js")

const [channel, threadTs] = String(input.in).split("/")
if (threadTs) {
  const status = input.text ? "processing" : "active"
  api.post("agents.sessions.setStatus", { channel_id: channel, thread_ts: threadTs, status })
}
return {}
