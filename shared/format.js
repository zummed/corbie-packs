// How to write for the service a message came from, which the conversation
// gives an agent as `format`: the paragraphs format.yaml gives the service.
const format = require("./format.yaml")
const paragraphs = Object.hasOwn(format, input.service) ? format[input.service] : []
return paragraphs.flat().join("\n\n")
