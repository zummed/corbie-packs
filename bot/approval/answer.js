// Gives the approval's answer, { ok, note }: the first answer that counts in
// any place, of input.asked, the question stage's output, an item for each
// place. With no answer, the answer is no.
const asked = input.asked
const none = "No one was asked: the approval's ask names no place."
if (!asked.length) return { ok: false, note: none }
const answer = asked.map((p) => p.output).find((o) => o && o.by && !o.elsewhere)
if (answer) return { ok: answer.choice === "yes", note: `${answer.by} said ${answer.choice}.` }
if (asked.every((p) => p.error)) {
  const why = asked.map((p) => p.error).join("; ")
  return { ok: false, note: `The question could not be asked: ${why}` }
}
return { ok: false, note: "No one answered in time, so the answer is no." }
