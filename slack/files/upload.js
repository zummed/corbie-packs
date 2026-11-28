// Uploads input.file as input.name in input.in, which needs the scope
// files:write. Slack gives an address on files.slack.com that takes the file's
// bytes with no token, then shares the file where it is told.
const api = require("../api.js")

const where = api.place(input.in)
const query = { filename: input.name, length: String(input.file.size) }
const at = api.get("files.getUploadURLExternal", query)
const reply = http.post(at.upload_url, { body: input.file, timeout: 240 })
if (reply.status !== 200) {
  throw new Error(`Slack answered the upload of ${input.name} with status ${reply.status}`)
}
const shared = { files: [{ id: at.file_id, title: input.name }], channel_id: where.channel }
if (where.thread) shared.thread_ts = where.thread
api.post("files.completeUploadExternal", shared)
return { sent: `${where.channel}:${at.file_id}` }
