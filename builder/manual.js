// Gives the page input.page of the manual, or with none a line for each page.
if (input.page) return manual.page(input.page)
return manual.pages().map((p) => p.name + "   " + p.summary).join("\n")
