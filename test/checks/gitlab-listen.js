// Each check is what the library gave, then what it should give.
const cursor = require("../.packs/gitlab/cursor.js")
const heard = require("../.packs/gitlab/heard.js")

const bot = { id: 1, username: "grouse.bot" }
const ann = { id: 2, username: "ann", name: "Ann" }
const now = Date.parse("2026-03-01T12:00:00Z")
const minute = 60 * 1000
const time = (t) => new Date(t).toISOString()

// round gives what changes gives of a round at now, whose window began 3 minutes ago.
function round(more) {
  const window = { start: now - 60 * minute, from: now - 3 * minute, next: now - 2 * minute }
  const fixed = { bot, now, quiet: false, settle: 0, iids: { "g/p": 7 }, limit: {} }
  return Object.assign(fixed, window, more)
}

// note gives a public note of ann's made ago before now, or of author's.
function note(id, body, ago, author = ann) {
  return { id, body, author, created_at: time(now - ago), system: false }
}

// read gives what read gives of issue 7 with notes, listed and not opened, or as more says.
function read(notes, more) {
  const chat = "g/p#7"
  const made = { created_at: time(now - 30 * minute), updated_at: time(now - minute) }
  const issue = Object.assign({ project: "g/p", iid: 7, title: "Fix", description: "" }, made)
  Object.assign(issue, { author: ann, assignees: [], state: "opened" })
  const fields = { labels: [], milestone: null, state: "opened" }
  const output = { issue, fields, notes, whole: true, events: {}, limit: {} }
  return { item: Object.assign({ chat, issue, opened: false }, more), output }
}

// sorted gives what a round with one read hears: each event and text or choice, and the state.
function sorted(notes, before, changes, item) {
  const state = heard.sorted(round(changes), before, [read(notes, item)], false)
  const said = state.heard.map((h) => [h.event, h.data.text ?? h.data.choice])
  return Object.assign(state, { said })
}

const ask = note(11, "Deploy?\n<!-- bot question k1 yes no%20yet -->", 2.5 * minute, bot)
const asking = { questions: { "g/p#7": { key: "k1", choices: ["yes", "no yet"], at: 0 } } }
const named = sorted([note(12, "@grouse.bot hello", minute), note(13, "talk", minute)], {})
const waited = sorted([note(14, "@grouse.bot look", minute)], {}, { settle: 5 * minute },
  { opened: true })
const settled = sorted([note(14, "@grouse.bot look", minute)], { waiting: waited.waiting })
const few = [{}, { remaining: 5, limit: 600, reset: now / 1000 + 90 }]
const window = cursor.windowOf({ since: now - minute, start: now - 60 * minute }, now)
const kept = cursor.next(round(), named)
const issue = { project: "g/p", iid: 9 }
const waiting = { waiting: [{ chat: "g/p#3", note: 5 }] }

const checks = {
  "a name is the bot's whole username": [heard.names(bot, "@grouse.bots hi"), false],
  "a name ends a sentence": [heard.names(bot, "ask @grouse.bot."), true],
  "a text loses the name": [heard.unnamed(bot, "@grouse.bot hello"), "hello"],
  "the latest entries are at most 20": [heard.latest(Array(30).fill({ line: "x" })).length, 20],
  "the latest entries hold at most 8000 characters":
    [heard.latest(Array(5).fill({ line: "x".repeat(3000) })).length, 2],
  "a comment that names the bot is heard, and another is not":
    [named.said, [["message", "hello"]]],
  "a message's history is its issue":
    [named.heard[0].data.history.map((e) => e.line), ["ann: Fix\n\n"]],
  "a note made since the next window is read again": [named.seen, ["note12", "note13"]],
  "a note seen is not heard again": [sorted([note(12, "@grouse.bot hello", minute)],
    { seen: ["note12"] }).said, []],
  "a quiet round hears nothing": [sorted([note(12, "@grouse.bot hello", minute)], null,
    { quiet: true }).said, []],
  "the bot's question waits": [sorted([ask], {}).questions["g/p#7"].choices, ["yes", "no yet"]],
  "a choice in any case is an answer": [sorted([note(15, "No yet.", minute)], asking).said,
    [["answer", "no yet"]]],
  "an opened issue waits, with the comment that names the bot":
    [[waited.said, waited.waiting], [[], [{ chat: "g/p#7", note: 14 }]]],
  "a settled issue is heard by that comment":
    [[settled.said, settled.waiting], [[["message", "look"]], []]],
  "the window starts two minutes before the last round": [window.from, now - 3 * minute],
  "the next window starts two minutes before now": [window.next, now - 2 * minute],
  "the cursor keeps the round's time and what was seen":
    [[kept.since, kept.seen, Object.keys(kept.issues)], [now, ["note12", "note13"], ["g/p#7"]]],
  "a project's highest IID moves":
    [cursor.marked({ iids: { "g/p": 7 } }, [issue], {}), { "g/p": 9 }],
  "an issue past its project's highest IID is opened":
    [cursor.items({}, [issue], { "g/p": 7 }).map((i) => i.opened), [true]],
  "a waiting issue not changed is read, with its note":
    [cursor.items(waiting, [], {}).map((i) => [i.chat, i.issue, i.waited]), [["g/p#3", null, 5]]],
  "the rest is 30 seconds": [cursor.rest([{}], now), { rest: "30s" }],
  "the rest is until GitLab takes more calls": [cursor.rest(few, now).rest, "90s"],
}

const wrong = (name) => JSON.stringify(checks[name][0]) !== JSON.stringify(checks[name][1])
const gave = (name) => `${name}: gave ${JSON.stringify(checks[name][0])}`
const failed = Object.keys(checks).filter(wrong)
if (failed.length) throw new Error(failed.map(gave).join("; "))
return `${Object.keys(checks).length} checks passed`
