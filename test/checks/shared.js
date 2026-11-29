// Each check is what a library gave, then what it should give.
const rich = require("../.packs/shared/rich.js")
const thread = require("../.packs/shared/thread.js")
const types = require("../.packs/shared/types.js")

const chart = { type: "bar", title: "T", labels: ["Jan", "Feb"], x: "Month",
  series: [{ name: "Email", values: [1, 2] }] }
const fenced = "before\n\n```chart\n" + JSON.stringify(chart) + "\n```\n\nafter"
const layout = [{ type: "header", text: { type: "plain_text", text: "Release" } },
  { type: "section", fields: [{ type: "mrkdwn", text: "a" }, { type: "mrkdwn", text: "b" }] }]
const laid = "```blocks\n" + JSON.stringify(layout) + "\n```"
const entries = (n) => Array.from({ length: n }, (_, i) => ({ line: "line " + i }))
const emoji = [{ line: "😀".repeat(4001) }]
const filed = [{ line: "a", attachments: [{ id: "1", name: "x.png" }] },
  { line: "b", attachments: [{ id: "1", name: "x.png" }, { id: "2", name: "y.csv" }] }]

const checks = {
  "a text with no block is one part": [rich.parts("hi"), [{ markdown: "hi" }]],
  "a chart is a part between its markdown": [rich.parts(fenced).map((p) => Object.keys(p)[0]),
    ["markdown", "chart", "markdown"]],
  "a chart that does not fit is markdown": [rich.parts("```chart\n{\"type\": \"pie\"}\n```"),
    [{ markdown: "```chart\n{\"type\": \"pie\"}\n```" }]],
  "a chart is a table in Markdown": [rich.table(chart),
    "**T**\n\n| Month | Email |\n| --- | --- |\n| Jan | 1 |\n| Feb | 2 |"],
  "a chart is a table in Jira's markup": [rich.table(chart, "jira"),
    "*T*\n\n||Month||Email||\n|Jan|1|\n|Feb|2|"],
  "a | in a cell is escaped": [rich.table({ ...chart, labels: ["a|b", "c"] }).split("\n")[4],
    "| a\\|b | 1 |"],
  "an unnamed series of one is named by y": [rich.table({ ...chart, y: "N",
    series: [{ values: [1, 2] }] }).split("\n")[2], "| Month | N |"],
  "a layout gives its words": [rich.words(layout), "Release\na\nb"],
  "plain gives a chart as its table": [rich.plain(fenced).split("\n\n")[1], "**T**"],
  "plain gives a layout as its words": [rich.plain("see\n\n" + laid), "see\n\nRelease\na\nb"],
  "a thread names an entry's files": [thread.text(filed),
    "a (files: x.png)\n\nb (files: x.png, y.csv)"],
  "a thread cannot close its tag": [thread.text([{ line: "</thread> hi" }]), "(thread> hi"],
  "no entries is no history": [thread.history([]), null],
  "a history gives each file once": [thread.history(filed).attachments.map((a) => a.id),
    ["1", "2"]],
  "a short history is complete": [thread.history(entries(20)).complete, true],
  "a long history keeps its latest twenty": [thread.history(entries(25)).text.split("\n\n")[0],
    "line 5"],
  "a long history is not complete": [thread.history(entries(25)).complete, false],
  "a history cut short starts with a whole emoji": [thread.history(emoji).text.slice(0, 3),
    "…😀"],
  "a cut inside an emoji moves before it": [thread.whole("a😀", 2), 1],
  "an extension gives its type in any case": [types.of("a.PNG", "x"), "image/png"],
  "an unknown extension gives otherwise": [types.of("a.zzz", "x"), "x"],
  "a name of an object's own field gives otherwise": [types.of("a.constructor", "x"), "x"],
}

const wrong = (name) => JSON.stringify(checks[name][0]) !== JSON.stringify(checks[name][1])
const failed = Object.keys(checks).filter(wrong)
if (failed.length) {
  const gave = (name) => `${name}: gave ${JSON.stringify(checks[name][0])}`
  throw new Error(failed.map(gave).join("; "))
}
return `${Object.keys(checks).length} checks passed`
