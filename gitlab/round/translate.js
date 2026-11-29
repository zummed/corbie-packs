// Emits each message and answer of input.heard, in order, with the email of
// the person who wrote it as input.people holds it, or "" when GitLab gives none.
for (const { event, data } of input.heard) {
  emit(event, Object.assign(data, { email: input.people[data.user]?.email ?? "" }))
}
