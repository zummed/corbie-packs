// Reads the issue input.key, which the round hears something on, as issue.js
// reads it: its text, files and public comments. It gives null for an issue
// gone or out of the token's sight.
const { api } = require("../api.js")
const { read } = require("../issue.js")

return read(api(input.site, input.email), input.key)
