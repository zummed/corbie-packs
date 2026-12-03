// Each check is what the library gave, then what it should give.
const message = require("./.packs/telegram/message.js")

const ann = { id: 111, is_bot: false, first_name: "Ann", last_name: "Lee", language_code: "en" }
const bo = { id: 222, is_bot: false, first_name: "Bo" }
const dm = { id: 111, type: "private", first_name: "Ann" }

// sent gives a message Ann sent in her chat with the bot, with more fields.
function sent(more) {
  return Object.assign({ message_id: 5, from: ann, chat: dm, date: 1790000000 }, more)
}

// size gives one of a photo's sizes, width by height.
function size(id, width, height) {
  return { file_id: id, file_unique_id: "u" + id, file_size: width * height, width, height }
}

const photo = sent({ photo: [size("s", 90, 60), size("l", 1280, 853), size("m", 320, 213)] })
const animation = { file_id: "an", file_name: "cat.mp4", mime_type: "video/mp4", file_size: 9 }
const gif = sent({ animation, document: Object.assign({}, animation, { file_id: "doc" }) })
const voice = sent({ voice: { file_id: "v", mime_type: "audio/ogg", file_size: 7, duration: 2 } })
const note = sent({ video_note: { file_id: "vn", file_size: 8, length: 240, duration: 3 } })
const tap = (data) => ({ id: "4382", from: bo, message: sent({}), chat_instance: "9", data })
const file = { name: "photo.jpg", type: "image/jpeg", size: 1091840, id: "l" }

const checks = {
  "a person is named by their first and last names": [message.person(sent({ text: "hi" })),
    { service: "telegram", chat: "111", user: "111", name: "Ann Lee", place: "dm",
      answers: "111:5" }],
  "a person with no last name is named by their first":
    [message.person(sent({ from: bo, chat: { id: 222, type: "private" } })).name, "Bo"],
  "a text carries no file": [message.attachment(sent({ text: "hi" })), null],
  "a photo is its largest size": [message.attachment(photo), file],
  "an animation is taken once, not as its document too": [message.attachment(gif),
    { name: "cat.mp4", type: "video/mp4", size: 9, id: "an" }],
  "a file with no name is named by its kind": [message.attachment(voice),
    { name: "voice", type: "audio/ogg", size: 7, id: "v" }],
  "a file with no type is bytes": [message.attachment(note).type, "application/octet-stream"],
  "a tap is an answer": [message.answer(tap("k1a2b3c4d5e6 yes please")),
    { service: "telegram", question: "k1a2b3c4d5e6", user: "222", name: "Bo",
      choice: "yes please", tap: "4382" }],
  "a tap with no choice names no question": [message.answer(tap("k1a2b3c4d5e6")), null],
  "a tap with another key names no question": [message.answer(tap("deploy yes")), null],
  "a key in capitals names no question": [message.answer(tap("K1A2B3C4D5E6 yes")), null],
  "/start and /start with words are a start":
    [["/start", "/start ref1", "/started"].map(message.isStart), [true, true, false]],
  "/stop, to the bot or with words, is a stop":
    [["/stop", "/stop@grouse_bot", "/stop now", "/stopper", "stop"].map(message.isStop),
      [true, true, true, false, false]],
  "an entry is the person's name and text": [message.entry({ name: "Ann Lee" }, "hi", null),
    { line: "Ann Lee: hi", attachments: [] }],
  "an entry of a file alone names the file": [message.entry({ name: "Ann Lee" }, "", file),
    { line: "Ann Lee: (photo.jpg)", attachments: [file] }],
  "a reply in the chat answered": [message.replyTo("111:5", 111),
    { message_id: 5, allow_sending_without_reply: true }],
  "a reply in a group's chat answered": [message.replyTo("-1001234:7", "-1001234").message_id, 7],
  "no reply to another chat": [message.replyTo("111:5", 222), null],
  "no reply with nothing answered": [message.replyTo(undefined, 111), null],
}

const wrong = (name) => JSON.stringify(checks[name][0]) !== JSON.stringify(checks[name][1])
const gave = (name) => `${name}: gave ${JSON.stringify(checks[name][0])}`
const failed = Object.keys(checks).filter(wrong)
if (failed.length) throw new Error(failed.map(gave).join("; "))
return `${Object.keys(checks).length} checks passed`
