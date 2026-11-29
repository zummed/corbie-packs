// What the services share to give a thread's history, from entries, oldest
// first, each { line, attachments }. text gives them as one text that names
// each entry's files. history gives { text, attachments, complete }: the latest
// entries as text, no more than a model needs, and the latest twenty files on
// any entry, each once, without their contents. complete is true when no entry
// and no character was left out. With no entries it gives null. A thread's
// words cannot close the <thread> tag the prompt puts them in. whole keeps a
// cut from parting an emoji, for every text a service cuts.
const mostLines = 20
const mostChars = 8000
const mostFiles = 20

// line gives an entry as its line, then the names of its files.
function line(entry) {
  const names = (entry.attachments || []).map((a) => a.name)
  return names.length ? entry.line + " (files: " + names.join(", ") + ")" : entry.line
}

// text gives the entries as one text, in which no word opens or closes a <thread> tag.
function text(entries) {
  return entries.map(line).join("\n\n").replace(/<\/?thread/gi, "(thread")
}

// files gives each file on the entries once, by its ID, the latest mostFiles of them.
function files(entries) {
  const byId = new Map(entries.flatMap((e) => e.attachments || []).map((a) => [a.id, a]))
  return [...byId.values()].slice(-mostFiles)
}

// whole moves a cut at n one character back where it would cut an emoji in two.
function whole(text, n) {
  return /[\uDC00-\uDFFF]/.test(text[n] || "") ? n - 1 : n
}

// history gives the latest entries as { text, attachments, complete }, or null with none.
function history(entries) {
  if (!entries.length) return null
  const latest = text(entries.slice(-mostLines))
  const from = whole(latest, latest.length - mostChars + 1)
  return {
    text: latest.length > mostChars ? "…" + latest.slice(from) : latest,
    attachments: files(entries),
    complete: entries.length <= mostLines && latest.length <= mostChars,
  }
}

exports.text = text
exports.whole = whole
exports.history = history
