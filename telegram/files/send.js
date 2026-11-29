// Sends input.file in the chat input.in as a document named input.name, which
// Telegram shows an image of. A photo is not used: Telegram refuses one past
// 10 MB or of an odd shape. It gives the message as chat:id.
const api = require("../api.js")

const document = { data: input.file, name: input.name }
const m = api.upload("sendDocument", { chat_id: String(input.in), document })
return { sent: `${input.in}:${m.message_id}` }
