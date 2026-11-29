// Each check is what the library gave, then what it should give.
const layout = require("../.packs/slack/layout.js")

// chart gives a fenced chart of a type with one label.
function chart(type, label) {
  const c = { type, title: type, labels: [label], series: [{ name: "n", values: [1] }] }
  return "```chart\n" + JSON.stringify(c) + "\n```"
}

const lines = layout.messages("a".repeat(7000) + "\n" + "b".repeat(7000))
const code = "intro\n```js\n" + "let n = 1\n".repeat(1900) + "```\nend"
const fenced = layout.messages(code).map((m) => m.plain)
const fences = (s) => s.match(/^```/gm).length
const drawn = layout.messages(chart("bar", "Jan"))[0]
const table = layout.messages(chart("bar", "a label far longer than twenty"))[0]
const charts = [chart("bar", "a"), chart("line", "b"), chart("pie", "c")]
const three = layout.messages(charts.join("\n\n"))
const blocks = Array.from({ length: 60 }, () => ({ type: "divider" }))
const big = layout.messages("```blocks\n" + JSON.stringify(blocks) + "\n```")
const checks = {
  "a short text is one message": [layout.messages("hello"), [{ plain: "hello" }]],
  "a long text is cut at a line's end": [lines.map((m) => m.plain.length), [7001, 7000]],
  "a long code block is whole in each message": [fenced.map(fences), [2, 2]],
  "a code block cut in two opens again as it began": [fenced[1].startsWith("```js\nlet n"), true],
  "a cut code block keeps to 12000 characters": [fenced.every((s) => s.length <= 12000), true],
  "a cut code block loses no line": [fenced.join("").match(/let n = 1/g).length, 1900],
  "a chart Slack draws is a block": [drawn.blocks.map((b) => b.type), ["data_visualization"]],
  "a chart Slack cannot draw has no block": [table.blocks, undefined],
  "a chart Slack cannot draw is its table": [table.plain.startsWith("**bar**\n\n| "), true],
  "a message holds two charts": [three.map((m) => m.blocks.length), [2, 1]],
  "a layout keeps 50 blocks": [big.map((m) => m.blocks.length), [50]],
  "a layout with no text says so": [big[0].plain, "(A layout with no text.)"],
}

const wrong = (name) => JSON.stringify(checks[name][0]) !== JSON.stringify(checks[name][1])
const failed = Object.keys(checks).filter(wrong)
if (failed.length) {
  const gave = (name) => `${name}: gave ${JSON.stringify(checks[name][0])}`
  throw new Error(failed.map(gave).join("; "))
}
return `${Object.keys(checks).length} checks passed`
