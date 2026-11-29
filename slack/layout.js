// A text in Markdown as the messages Slack takes, each { plain, blocks },
// blocks only for one with charts or a layout, as .packs/shared/rich.js reads
// them. A message holds at most 12000 characters of Markdown, two charts and
// 50 blocks. A chart Slack cannot draw is shown as its table, and plain is the
// Markdown with each chart as its table and each layout as its text.
const rich = require("../shared/rich.js")

const longest = 12000
const mostCharts = 2
const mostBlocks = 50

// short is true for a text that is absent or at most n characters.
function short(s, n) {
  return s === undefined || String(s).length <= n
}

// unique is true for a list that holds no value twice.
function unique(list) {
  return new Set(list).size === list.length
}

// fits is true for a chart Slack can draw.
function fits(c) {
  const pie = c.type === "pie"
  const series = pie ? c.series.slice(0, 1) : c.series
  const labels = c.labels.map(String)
  const names = series.map((s) => s.name)
  return [c.title, c.x, c.y].every((s) => short(s, 50)) &&
    labels.length <= (pie ? 12 : 20) && labels.every((l) => short(l, 20)) && unique(labels) &&
    series.length <= 12 && names.every((n) => short(n, 20)) && unique(names) &&
    (!pie || series[0].values.every((v) => v > 0))
}

// named gives a series' name: its own, its place among several, or the chart's y.
function named(c, s, n) {
  return s.name || (c.series.length > 1 ? `Series ${n + 1}` : c.y || "Value")
}

// plotted gives a bar, line or area chart as Slack's chart.
function plotted(c, labels) {
  const points = (s) => labels.map((label, i) => ({ label, value: s.values[i] }))
  const series = c.series.map((s, n) => ({ name: named(c, s, n), data: points(s) }))
  const axis = { categories: labels }
  if (c.x) axis.x_label = c.x
  if (c.y) axis.y_label = c.y
  return { type: c.type, series, axis_config: axis }
}

// drawn gives a chart as Slack's data_visualization block.
function drawn(c) {
  const labels = c.labels.map(String)
  const segments = labels.map((label, n) => ({ label, value: c.series[0].values[n] }))
  const chart = c.type === "pie" ? { type: "pie", segments } : plotted(c, labels)
  return { type: "data_visualization", title: c.title || c.y || "Chart", chart }
}

// fence gives the line that opens the code block a text ends inside, such as
// ```js, or "" for a text that ends outside one.
function fence(text) {
  const fences = text.match(/^```.*$/gm) || []
  return fences.length % 2 ? fences[fences.length - 1].slice(0, 100) : ""
}

// pieces cuts Markdown into texts of at most 12000 characters, each at a
// line's end in its second half where there is one. A cut inside a code block
// closes the block, and the next text opens it again.
function pieces(text) {
  const out = []
  const room = longest - "\n```".length
  while (text.length > longest) {
    let at = text.lastIndexOf("\n", room - 1) + 1
    if (at < longest / 2) at = room
    const open = fence(text.slice(0, at))
    out.push(open ? text.slice(0, at).replace(/\n?$/, "\n```") : text.slice(0, at))
    text = (open && open + "\n") + text.slice(at)
  }
  return text ? out.concat(text) : out
}

// shown gives a text's parts as Slack shows them, each { markdown }, { chart }
// or { blocks }: a layout's first 50 blocks, a chart Slack draws, and Markdown
// in pieces, a chart Slack cannot draw as its table.
function shown(text) {
  return rich.parts(text).flatMap((p) => {
    if (p.blocks) return [{ blocks: p.blocks.slice(0, mostBlocks) }]
    if (p.chart && fits(p.chart)) return [p]
    return pieces(p.chart ? rich.table(p.chart) : p.markdown).map((markdown) => ({ markdown }))
  })
}

// blocks gives the blocks a message's parts take: a layout its own, and a
// chart or Markdown one.
function blocks(m) {
  return m.reduce((n, p) => n + (p.blocks ? p.blocks.length : 1), 0)
}

// room is true when a message has room for a part. Each part of Markdown
// takes its length and a blank line.
function room(m, part) {
  if (part.blocks) return blocks(m) + part.blocks.length <= mostBlocks
  if (blocks(m) >= mostBlocks) return false
  if (part.chart) return m.filter((p) => p.chart).length < mostCharts
  const chars = m.reduce((n, p) => n + (p.markdown === undefined ? 0 : p.markdown.length + 2), 0)
  return chars + part.markdown.length <= longest
}

// grouped gives parts as messages, each a list of parts, a part in the last
// message where it has room.
function grouped(parts) {
  const messages = [[]]
  for (const part of parts) {
    if (!room(messages[messages.length - 1], part)) messages.push([])
    messages[messages.length - 1].push(part)
  }
  return messages.filter((m) => m.length)
}

// words gives a part as plain Markdown.
function words(p) {
  if (p.chart) return rich.table(p.chart)
  return p.blocks ? rich.words(p.blocks) : p.markdown
}

// block gives a part as Slack's blocks.
function block(p) {
  if (p.chart) return [drawn(p.chart)]
  return p.blocks ? p.blocks : [{ type: "markdown", text: p.markdown }]
}

// message gives a message's parts as { plain, blocks }.
function message(m) {
  const plain = m.map(words).filter((s) => s).join("\n\n") || "(A layout with no text.)"
  if (!m.some((p) => p.chart || p.blocks)) return { plain }
  return { plain, blocks: m.flatMap(block) }
}

// messages gives a text as the messages Slack takes.
function messages(text) {
  return grouped(shown(String(text))).map(message)
}

exports.fits = fits
exports.messages = messages
