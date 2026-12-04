// What the people asked about a held job, input.job, are shown: what the agent
// said as it asked and the job's arguments, then who asked and what was asked.
// What the agent said, what was asked and an argument of more than one line
// are quoted, each line after "> ", so that no line of them reads as the
// bot's own. The job's name is in the question's first line.

// A value of one line longer than this, such as a link or a file's content,
// is shown as its first and last 150 characters, with its length: whole, it
// can make the question longer than a service takes. Its end is shown, since
// what a command does can be at its end. A value of several lines, such as a
// diff, is shown whole.
const LONG = 300

// quoted gives a text with each line after "> ".
function quoted(text) {
  return String(text).split("\n").map((line) => "> " + line).join("\n")
}

// cut gives a text's first `at` characters, without half a character.
function cut(text, at) {
  return text.slice(0, /[\uDC00-\uDFFF]/.test(text[at] || "") ? at - 1 : at)
}

// short gives a value of one line longer than LONG as its first and last 150
// characters, with its length, and any other value whole.
function short(value) {
  if (value.length <= LONG || value.includes("\n")) return value
  const end = value.slice(cut(value, value.length - 150).length)
  return `${cut(value, 150)} … (${value.length} characters, the middle left out) … ${end}`
}

// flat gives each argument as [path, value], a nested key joined by dots. A
// list that holds a map is given item by item, each under its number from 1,
// and an empty text as "".
function flat(value, path) {
  if (Array.isArray(value) && value.some((item) => item && typeof item === "object")) {
    return value.flatMap((item, i) => flat(item, `${path}.${i + 1}`))
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    const plain = typeof value === "string" && value !== ""
    return [[path, short(plain ? value : JSON.stringify(value))]]
  }
  return Object.entries(value).flatMap(([key, inner]) => flat(inner, path ? `${path}.${key}` : key))
}

// WIDE is the longest the arguments are on one line.
const WIDE = 80

// shown gives the arguments on one line, where they are short, or a line
// for each, with those of several lines quoted under their name.
function shown(args) {
  const pairs = flat(args, "").map(([path, value]) => [path ? path + ":" : "", value])
  const together = pairs.map((pair) => pair.join(" ").trim()).join(" · ")
  if (together.length <= WIDE && !together.includes("\n")) return together
  const line = ([label, value]) =>
    (value.includes("\n") ? `${label}\n${quoted(value)}` : `${label} ${value}`).trim()
  return pairs.map(line).join("\n")
}

const tool = input.job.tool || {}
const blocks = []
const lines = []
if (tool.said) lines.push(quoted(tool.said))
const args = shown(tool.args || input.job.input || {})
if (args) lines.push(args)
if (lines.length) blocks.push(lines.join("\n"))
const request = []
if (input.asker) request.push("Asked by " + input.asker + ".")
if (input.request) request.push(quoted(input.request))
if (request.length) blocks.push(request.join("\n"))
return blocks.join("\n\n")
