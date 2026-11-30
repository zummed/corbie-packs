// Gives the text of the file input.path of the exported tree input.tree.
const file = input.tree.files[input.path]
if (!file) throw new Error(`the tree ${input.tree.at} holds no file ${input.path}`)
return { version: input.tree.version, text: blobs.read(file) }
