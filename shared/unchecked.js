// The press as one that does not count, when the lookup of who pressed failed,
// with what the presser is told.
return {
  answer: input.answer,
  choice: input.answer.choice,
  by: input.answer.name || input.answer.user,
  counts: false,
  tell: "Your answer could not be checked, so it does not count.",
}
