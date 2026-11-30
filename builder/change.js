// Writes input.write and removes input.remove in the files of the tree at
// input.at, and submits them from the version input.from.
const { tree, submit } = require("./gateway.js")

// changed gives a tree's files with the files of write in them and those of remove gone.
function changed(files, write, remove) {
  const out = Object.assign({}, files)
  for (const path of remove) {
    if (!out[path]) throw new Error(`the tree ${input.at} holds no file ${path} to remove`)
    delete out[path]
  }
  for (const path of Object.keys(write)) out[path] = { text: String(write[path]) }
  return out
}

const held = tree(input.gateway, input.at)
if (held.version !== input.from) {
  const now = `the tree ${input.at} is at version ${held.version}`
  throw new Error(`${now}, and the change was made from ${input.from}: read the files again`)
}
const files = changed(held.files, input.write, input.remove)
const said = submit(input.gateway, input.at, input.from, files)
if (!said.taken) throw new Error("the submit was refused: " + said.refused)
const done = (said.tree.locations || []).filter((row) => row.what !== "recorded")
return { version: said.tree.version, done, problems: said.problems || {} }
