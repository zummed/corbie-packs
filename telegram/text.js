// Text as Telegram takes it: at most 4096 characters a message.
const most = 4096

// bytes gives the number of bytes of a text in UTF-8.
function bytes(text) {
  let n = 0
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c < 0x80) n += 1
    else if (c < 0x800) n += 2
    else if (c >= 0xd800 && c < 0xdc00 && i + 1 < text.length) {
      n += 4
      i++
    } else n += 3
  }
  return n
}

// whole moves a cut at n one character back where it would cut an emoji in two.
function whole(text, n) {
  return /[\uDC00-\uDFFF]/.test(text[n] || "") ? n - 1 : n
}

// fit gives a text as one message. A longer one loses part of its middle, and
// says how much, and keeps its end, which gives what was asked or how a
// question was answered.
function fit(text) {
  text = String(text)
  if (text.length <= most) return text
  const head = whole(text, most - 400 - 80)
  const tail = whole(text, text.length - 400)
  const note = `[${tail - head} characters left out: Telegram takes at most ${most}]`
  return `${text.slice(0, head)}\n\n${note}\n\n${text.slice(tail)}`
}

// cut gives where the first message of a text ends: at a line's end in its
// second half, or else at the most Telegram takes.
function cut(text) {
  if (text.length <= most) return text.length
  const line = text.lastIndexOf("\n", most - 1) + 1
  return line < most / 2 ? whole(text, most) : line
}

// parts cuts a text into messages Telegram takes.
function parts(text) {
  const out = []
  while (text.length) {
    const at = cut(text)
    out.push(text.slice(0, at))
    text = text.slice(at)
  }
  return out
}

exports.bytes = bytes
exports.fit = fit
exports.parts = parts
