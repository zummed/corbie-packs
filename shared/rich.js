// Charts and layouts in a text, shared by the services. A chart is a fenced block
// marked chart that holds one JSON object:
//
//   { "type": "bar", "title": "Tickets", "labels": ["Jan", "Feb"],
//     "series": [{ "name": "Email", "values": [140, 165] }], "x": "Month", "y": "Tickets" }
//
// type is bar, line, area or pie; a pie takes the first series. A layout is a
// fenced block marked blocks that holds a JSON list of Slack's Block Kit blocks.
// parts cuts a text into its markdown, its charts and its layouts. table gives a
// chart as a table, in markdown or in Jira's markup, and words gives a layout's
// text. plain gives the text with every chart as its table and every layout as
// its text.
const fence = /^```(chart|blocks)[ \t]*\n([\s\S]*?)\n```[ \t]*$/gm
const chartTypes = ["bar", "line", "area", "pie"]
const textTypes = ["plain_text", "mrkdwn", "markdown"]

// json gives the value a text holds as JSON, or null when it holds none.
function json(text) {
  try {
    return JSON.parse(text)
  } catch (e) {
    return null
  }
}

// fits gives whether a series has a number for each of a chart's labels.
function fits(series, labels) {
  const values = series && series.values
  return Array.isArray(values) && values.length === labels.length &&
    values.every((v) => typeof v === "number")
}

// chart reads a chart's JSON, or gives null for one that does not fit.
function chart(text) {
  const c = json(text)
  const ok = c && chartTypes.includes(c.type) && Array.isArray(c.labels) &&
    Array.isArray(c.series) && c.series.length > 0 && c.series.every((s) => fits(s, c.labels))
  return ok ? c : null
}

// layout reads a layout's JSON, or gives null for one that is not a list of blocks.
function layout(text) {
  const b = json(text)
  const ok = Array.isArray(b) && b.length > 0 && b.every((x) => x && typeof x.type === "string")
  return ok ? b : null
}

// block reads a fenced block of a kind, chart or blocks, as { chart } or
// { blocks }, or gives null for one that does not fit.
function block(kind, text) {
  const value = kind === "chart" ? chart(text) : layout(text)
  return value ? { [kind]: value } : null
}

// markdown gives the text between blocks without its blank lines around it,
// as { markdown }, or null when nothing is left.
function markdown(text) {
  const trimmed = text.replace(/^\n+|\n+$/g, "")
  return trimmed ? { markdown: trimmed } : null
}

// parts gives a text's markdown, charts and layouts, in order.
function parts(text) {
  text = String(text)
  const found = []
  let from = 0
  for (const m of text.matchAll(fence)) {
    const part = block(m[1], m[2])
    if (!part) continue
    found.push(markdown(text.slice(from, m.index)), part)
    from = m.index + m[0].length
  }
  found.push(markdown(text.slice(from)))
  return found.filter((p) => p)
}

// heading gives the name of the chart's nth series, among the series shown.
function heading(c, series, n) {
  if (series[n].name) return series[n].name
  return series.length > 1 ? "Series " + (n + 1) : c.y || "Value"
}

// cell gives a value as a table's cell, with each | escaped.
function cell(value) {
  return String(value).replace(/\|/g, "\\|")
}

// markdownLines gives a table in Markdown: its head, a rule, then its rows.
function markdownLines(head, rows) {
  const line = (r) => "| " + r.map(cell).join(" | ") + " |"
  return [line(head), "|" + head.map(() => " --- |").join(""), ...rows.map(line)]
}

// jiraLines gives a table in Jira's markup: its head, then its rows.
function jiraLines(head, rows) {
  const line = (r) => "|" + r.map(cell).join("|") + "|"
  return ["||" + head.map(cell).join("||") + "||", ...rows.map(line)]
}

// title gives the chart's title in bold, and a blank line, or "" when it has none.
function title(c, markup) {
  if (!c.title) return ""
  return (markup === "jira" ? "*" + c.title + "*" : "**" + c.title + "**") + "\n\n"
}

// table gives a chart as a table, in Markdown, or in Jira's markup when markup is jira.
function table(c, markup) {
  const series = c.type === "pie" ? c.series.slice(0, 1) : c.series
  const head = [c.x || "", ...series.map((s, n) => heading(c, series, n))]
  const row = (label, n) => [String(label), ...series.map((s) => String(s.values[n]))]
  const rows = c.labels.map(row)
  const lines = markup === "jira" ? jiraLines(head, rows) : markdownLines(head, rows)
  return title(c, markup) + lines.join("\n")
}

// texts gives each text in a layout's value: a header's, a section's and its
// fields', a context's.
function texts(x) {
  if (Array.isArray(x)) return x.flatMap((y) => texts(y))
  if (!x || typeof x !== "object") return []
  if (textTypes.includes(x.type) && typeof x.text === "string") return [x.text]
  return Object.values(x).flatMap((y) => texts(y))
}

// words gives each text in a layout's blocks, a line each.
function words(blocks) {
  return texts(blocks).join("\n")
}

// shown gives a part as text: a chart as its table, a layout as its words.
function shown(part, markup) {
  if (part.chart) return table(part.chart, markup)
  if (part.blocks) return words(part.blocks)
  return part.markdown
}

// plain gives a text with every chart as its table and every layout as its text.
function plain(text, markup) {
  return parts(text).map((p) => shown(p, markup)).filter((s) => s).join("\n\n")
}

exports.parts = parts
exports.table = table
exports.words = words
exports.plain = plain
