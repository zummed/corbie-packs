// Each check is what the library gave, then what it should give.
const text = require("../.packs/telegram/text.js")

const lines = "a".repeat(3000) + "\n" + "b".repeat(3000)
const checks = {
  "an emoji is 4 bytes": [text.bytes("😀"), 4],
  "a CJK character is 3 bytes": [text.bytes("字"), 3],
  "a short text is one part": [text.parts("hello"), ["hello"]],
  "a long text is cut at a line's end": [text.parts(lines).map((p) => p.length), [3001, 3000]],
  "a cut never splits an emoji": [text.parts("a".repeat(4095) + "😀")[0].length, 4095],
  "fit keeps a short text": [text.fit("hi"), "hi"],
  "fit keeps a long text's end": [text.fit("x".repeat(5000) + "end").endsWith("end"), true],
}

const wrong = (name) => JSON.stringify(checks[name][0]) !== JSON.stringify(checks[name][1])
const gave = (name) => `${name}: gave ${JSON.stringify(checks[name][0])}`
const failed = Object.keys(checks).filter(wrong)
if (failed.length) throw new Error(failed.map(gave).join("; "))
return `${Object.keys(checks).length} checks passed`
