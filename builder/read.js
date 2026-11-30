// Gives the text of the file input.path of the tree at input.at.
const text = trees.read(input.at, { path: input.path })
return { version: trees.list(input.at).version, text }
