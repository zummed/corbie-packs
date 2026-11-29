// The history the listener keeps of each chat, by the chat's ID:
// { at, complete, entries }. `at` is the time of its latest message in
// seconds, and each entry is { line, attachments }, as shared/thread.js reads
// it. A history is complete when the listener heard the /start that began the
// chat and dropped none of the person's messages since.
//
// The history is both the listener's input and its output, and Corbie takes
// each at 256 KiB, sealed and base64-encoded, so about 190 KB of JSON. These
// bounds leave room for the rest of each, and Telegram's 4096 characters a
// message keep a chat's latest entry far under them.
const { bytes } = require("./text.js")

const mostEntries = 20        // entries a chat
const mostChat = 8000         // bytes of a chat's entries, though always its latest entry
const mostKept = 64 << 10     // bytes of every chat's history
const quiet = 24 * 60 * 60    // seconds after which a chat with no message is dropped

// size gives the bytes of a value's JSON in UTF-8, as Corbie sends it.
const size = (v) => bytes(JSON.stringify(v))

// of gives a chat's history at a time, or null for a chat quiet for a day.
function of(chats, chat, now) {
  const history = chats[chat]
  return history && history.at > now - quiet ? history : null
}

// begun gives a chat's history with no entry.
function begun(at, complete) {
  return { at, complete, entries: [] }
}

// added gives a chat's history with one entry more. Past the bounds, its oldest
// entries are dropped, which leaves it no longer complete.
function added(history, entry, at) {
  const entries = history.entries.concat([entry])
  let complete = history.complete
  while (entries.length > mostEntries || (entries.length > 1 && size(entries) > mostChat)) {
    entries.shift()
    complete = false
  }
  return { at, complete, entries }
}

// oldest gives the ID of the chat quiet longest.
function oldest(chats) {
  return Object.keys(chats).reduce((a, b) => (chats[b].at < chats[a].at ? b : a))
}

// put gives every chat's history with one chat's in place. It drops each chat
// quiet for a day and, past the bound in all, the chats quiet longest.
function put(chats, chat, history) {
  const kept = {}
  for (const id of Object.keys(chats)) {
    if (chats[id].at > history.at - quiet) kept[id] = chats[id]
  }
  kept[chat] = history
  while (size(kept) > mostKept) delete kept[oldest(kept)]
  return kept
}

exports.of = of
exports.begun = begun
exports.added = added
exports.put = put
