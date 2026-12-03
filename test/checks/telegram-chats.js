// Each check is what the library gave, then what it should give.
const chats = require("./.packs/telegram/chats.js")

const now = 1790000000
const hour = 60 * 60
const entry = (line) => ({ line, attachments: [] })
const said = (n) => Array.from({ length: n }, (_, i) => entry("Ann: " + i))

// chat gives a history whose latest message came ago seconds before now.
function chat(ago, entries = [entry("Ann: hi")]) {
  return { at: now - ago, complete: true, entries }
}

const twenty = chats.added(chat(60, said(20)), entry("Ann: more"), now)
const long = chats.added(chat(60, [entry("x".repeat(5000))]), entry("y".repeat(5000)), now)
const huge = chats.added(chats.begun(now - 60, true), entry("z".repeat(9000)), now)
const quiet = chats.put({ "111": chat(25 * hour), "222": chat(hour) }, "333", chat(0))
const full = {}
for (let i = 1; i <= 9; i++) full[String(i)] = chat(i * 60, [entry("x".repeat(7000))])
const crowded = chats.put(full, "10", chat(0, [entry("x".repeat(7000))]))

const checks = {
  "a chat is its history": [chats.of({ "111": chat(hour) }, "111", now), chat(hour)],
  "a chat quiet for a day has none": [chats.of({ "111": chat(25 * hour) }, "111", now), null],
  "an unknown chat has none": [chats.of({}, "111", now), null],
  "a begun chat has no entry": [chats.begun(now, true), { at: now, complete: true, entries: [] }],
  "an entry is added last, at its time": [chats.added(chat(60), entry("Ann: again"), now),
    { at: now, complete: true, entries: [entry("Ann: hi"), entry("Ann: again")] }],
  "a chat keeps its latest 20 entries": [twenty.entries.map((e) => e.line).slice(0, 1),
    ["Ann: 1"]],
  "a chat that dropped an entry is not complete": [[twenty.entries.length, twenty.complete],
    [20, false]],
  "a chat keeps 8000 bytes of entries": [long.entries.map((e) => e.line[0]), ["y"]],
  "a chat keeps its latest entry, however long": [[huge.entries.length, huge.complete],
    [1, true]],
  "a chat quiet for a day is dropped": [Object.keys(quiet), ["222", "333"]],
  "past 64 KiB, the chat quiet longest is dropped": [Object.keys(crowded).length, 9],
  "the chat dropped is the one quiet longest": [Object.keys(crowded).includes("9"), false],
}

const wrong = (name) => JSON.stringify(checks[name][0]) !== JSON.stringify(checks[name][1])
const gave = (name) => `${name}: gave ${JSON.stringify(checks[name][0])}`
const failed = Object.keys(checks).filter(wrong)
if (failed.length) throw new Error(failed.map(gave).join("; "))
return `${Object.keys(checks).length} checks passed`
