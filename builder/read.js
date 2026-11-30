// Gives the text of the file input.path of the tree at input.at.
const { tree } = require("./gateway.js")

const held = tree(input.gateway, input.at)
const file = held.files[input.path]
if (!file) throw new Error(`the tree ${input.at} holds no file ${input.path}`)
if (file.text === undefined) throw new Error(`the file ${input.path} is not text`)
return { version: held.version, text: file.text }
