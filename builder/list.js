// Gives the version of the tree at input.at, and the path of each of its files.
const { tree } = require("./gateway.js")

const held = tree(input.gateway, input.at)
return { version: held.version, paths: Object.keys(held.files).sort() }
