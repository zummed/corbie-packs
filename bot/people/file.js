// The person of input in people/scopes.yaml, as { name, email, scopes }. A row's
// key is an email, matched ignoring case, or a service and the person's ID
// there, as slack:U0123456789, matched as written. The row of the ID is taken
// before the email's. A person the table does not hold gives no scopes and
// the name the service gave, and the log says which keys were looked for. A
// table that is empty is a table with no rows. A row that is not { name,
// scopes } fails every lookup, naming the row, so that a mistake in the table
// is seen at once.
const table = require("../../../people/scopes.yaml") || {}

// isRow says whether a row is { name, scopes }, each of them optional.
function isRow(row) {
  if (row === null || typeof row !== "object" || Array.isArray(row)) return false
  if (!Object.keys(row).every((k) => k === "name" || k === "scopes")) return false
  const scopes = row.scopes === undefined ||
    (Array.isArray(row.scopes) && row.scopes.every((s) => typeof s === "string"))
  return (row.name === undefined || typeof row.name === "string") && scopes
}

// checked throws when the table is not a mapping of rows, naming the row that is not one.
function checked() {
  if (typeof table !== "object" || Array.isArray(table)) {
    throw new Error("people/scopes.yaml is not a mapping of each person to { name, scopes }")
  }
  const want = "{ name: <text>, scopes: [<scope>, ...] }"
  for (const [key, row] of Object.entries(table)) {
    if (!isRow(row)) throw new Error(`people/scopes.yaml: the row of ${key} is not ${want}`)
  }
}

// rowKey gives the key of the person's row, by their ID, then by their email, or undefined.
function rowKey(id, email) {
  if (id && id in table) return id
  if (email) return Object.keys(table).find((e) => e.toLowerCase() === email)
  return undefined
}

checked()
const id = input.service && input.user ? `${input.service}:${input.user}` : ""
const found = rowKey(id, input.email.toLowerCase())
if (found === undefined) {
  const keys = [id, input.email].filter(Boolean).join(" or ")
  log(`people/scopes.yaml holds no row for ${keys}: no scopes`)
  return { name: input.name, email: input.email, scopes: [] }
}
const row = table[found]
const email = found === id ? input.email : found
return { name: row.name || input.name, email, scopes: row.scopes || [] }
