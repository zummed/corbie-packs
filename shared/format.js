// How to write for the service a message came from, which the conversation
// gives an agent as `format`: the paragraphs format.yaml gives the service.
const paragraphs = require("./format.yaml")[input.service]
return paragraphs ? paragraphs.flat().join("\n\n") : ""
