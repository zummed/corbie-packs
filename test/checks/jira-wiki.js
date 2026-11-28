// Each check is what the library gave, then what it should give.
const { wiki, inline, comments } = require("../.packs/jira/wiki.js")

const bar = { type: "bar", labels: ["Jan"], series: [{ name: "A", values: [1] }] }
const chart = "```chart\n" + JSON.stringify(bar) + "\n```"
const checks = {
  "a heading": [wiki("## Release ##"), "h2. Release"],
  "bold, italic and struck text": [inline("**a**, *b*, _c_ and ~~d~~"), "*a*, _b_, _c_ and -d-"],
  "code keeps its stars and escapes its braces": [inline("`*p* {x}`"), "{{*p* \\{x\\}}}"],
  "a link and an image": [inline("[docs](https://e.com) ![](https://e.com/l.png)"),
    "[docs|https://e.com] !https://e.com/l.png!"],
  "a mention and a file are kept, and a [ escaped": [inline("[~accountid:a1] [^log.txt] [x]"),
    "[~accountid:a1] [^log.txt] \\[x]"],
  "a nested list": [wiki("- a\n  1. b\n- c"), "* a\n*# b\n* c"],
  "a quote and a rule": [wiki("> said\n---"), "bq. said\n----"],
  "a table": [wiki("| a | b |\n| --- | :-: |\n| 1 | |"), "||a||b||\n|1| |"],
  "fenced code is kept": [wiki("```\n**x**\n```\n**y**"), "{noformat}\n**x**\n{noformat}\n*y*"],
  "a chart is its table": [comments(chart), ["||||A||\n|Jan|1|"]],
  "a long text is two comments": [comments("x".repeat(40000)).map((c) => c.length), [32767, 7233]],
}

const wrong = (name) => JSON.stringify(checks[name][0]) !== JSON.stringify(checks[name][1])
const failed = Object.keys(checks).filter(wrong)
if (failed.length) {
  const gave = (name) => `${name}: gave ${JSON.stringify(checks[name][0])}`
  throw new Error(failed.map(gave).join("; "))
}
return `${Object.keys(checks).length} checks passed`
