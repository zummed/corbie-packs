// Markdown as Jira's wiki markup, for the pack's Jira scripts. wiki gives a
// text's headings, bold, italic, struck text, code, links, images, lists,
// quotes, rules and tables. A { and a [ that starts no link are escaped, since
// Jira reads them as markup; a mention, as [~accountid:…], and a link to an
// attachment, as [^name], are left as they are. comments gives a text as the
// comments Jira takes, with each chart as its table. A job that loads it lists
// .packs/jira/wiki.js and .packs/shared/rich.js under files.
const rich = require("../shared/rich.js")

const longest = 32767
const listItem = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/
const tableRow = /^\s*\|/
const separator = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/

// wiki gives a text in Markdown as wiki markup.
function wiki(markdown) {
  const lines = String(markdown).split("\n")
  const out = []
  const kinds = []
  let i = 0
  while (i < lines.length) {
    const block = fence(lines, i) || table(lines, i)
    if (block) {
      out.push(...block.lines)
      i = block.next
    } else {
      out.push(line(lines[i], kinds))
      i++
    }
  }
  return out.join("\n")
}

// fence gives the fenced code that starts at lines[i] as {noformat}, with the
// index after it, or null when none starts there.
function fence(lines, i) {
  const open = /^\s*(```|~~~)/.exec(lines[i])
  if (!open) return null
  let end = i + 1
  while (end < lines.length && !lines[end].trim().startsWith(open[1])) end++
  return { lines: ["{noformat}", ...lines.slice(i + 1, end), "{noformat}"], next: end + 1 }
}

// table gives the table that starts at lines[i], its head and its rows, with
// the index after it, or null when none starts there.
function table(lines, i) {
  if (!tableRow.test(lines[i]) || !separator.test(lines[i + 1] || "")) return null
  const out = ["||" + cells(lines[i]).join("||") + "||"]
  let end = i + 2
  for (; end < lines.length && tableRow.test(lines[end]); end++) {
    out.push("|" + cells(lines[end]).join("|") + "|")
  }
  return { lines: out, next: end }
}

// cells gives the cells of a table's row, each as wiki markup.
function cells(row) {
  const inside = row.trim().replace(/^\||\|$/g, "")
  return inside.split(/(?<!\\)\|/).map((c) => inline(c.trim()) || " ")
}

// line gives one line that is no fence and no table. kinds holds the marks
// of the list the lines before it make, and is emptied by a line outside one.
function line(text, kinds) {
  const item = listItem.exec(text)
  if (!item) kinds.length = 0
  const heading = /^(#{1,6})\s+(.*?)(\s+#+)?\s*$/.exec(text)
  if (heading) return `h${heading[1].length}. ${inline(heading[2])}`
  if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(text)) return "----"
  const quote = /^\s*>\s?(.*)$/.exec(text)
  if (quote) return quote[1] ? "bq. " + inline(quote[1]) : ""
  if (item) return listed(item, kinds)
  return inline(text)
}

// listed gives a list's item with a mark for each depth: * for a bullet and #
// for a number. Two spaces or a tab of indent are one depth.
function listed(item, kinds) {
  const depth = Math.floor(item[1].replace(/\t/g, "    ").length / 2) + 1
  kinds.length = depth
  kinds[depth - 1] = /\d/.test(item[2]) ? "#" : "*"
  const marks = Array.from(kinds, (k) => k || kinds[depth - 1]).join("")
  return marks + " " + inline(item[3])
}

// inline gives one line's Markdown as wiki markup.
function inline(text) {
  const kept = []
  const keep = (s) => "\u0000" + (kept.push(s) - 1) + "\u0000"
  const marked = emphasis(literals(String(text), keep).replace(/[{[]/g, "\\$&"))
  return marked.replace(/\u0000(\d+)\u0000/g, (_, n) => kept[Number(n)])
}

// literals gives a line with its code, images, links, mentions and links to
// files as wiki markup, each replaced by keep's mark so nothing after reads it.
function literals(text, keep) {
  const code = (_, c) => keep("{{" + c.replace(/[{}]/g, "\\$&") + "}}")
  const link = (_, words, url) => keep("[" + words.replace(/[|\]]/g, " ") + "|" + url + "]")
  return text
    .replace(/`([^`]+)`/g, code)
    .replace(/!\[[^\]]*\]\(([^)\s]+)[^)]*\)/g, (_, url) => keep("!" + url + "!"))
    .replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, link)
    .replace(/<(https?:\/\/[^>\s]+)>/g, (_, url) => keep("[" + url + "]"))
    .replace(/\[(?=[~^])[^\]]*\]/g, (s) => keep(s))
}

// emphasis gives a line's bold, italic and struck text in Jira's marks.
function emphasis(text) {
  return text
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, "\u0001$2\u0001")
    .replace(/(?<![*\w])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![*\w])/g, "_$1_")
    .replace(/~~(?=\S)(.+?)(?<=\S)~~/g, "-$1-")
    .replace(/\u0001/g, "*")
}

// part gives one part of a text as wiki markup: a chart as its table, and a
// layout as its words.
function part(p) {
  if (p.chart) return rich.table(p.chart, "jira")
  return wiki(p.blocks ? rich.words(p.blocks) : p.markdown)
}

// comments gives a text in Markdown as the comments Jira takes, each at most
// 32767 characters.
function comments(markdown) {
  if (!markdown) throw new Error("there is nothing to say")
  let rest = rich.parts(String(markdown)).map(part).filter((s) => s).join("\n\n")
  const out = []
  for (; rest.length; rest = rest.slice(longest)) out.push(rest.slice(0, longest))
  return out
}

exports.wiki = wiki
exports.inline = inline
exports.comments = comments
