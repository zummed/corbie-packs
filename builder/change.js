// Writes input.write and removes input.remove in the files of the exported
// tree input.tree, if it is at the version input.from, and builds the tree.
const tree = input.tree
if (tree.version !== input.from) {
  const now = `the tree ${tree.at} is at version ${tree.version}`
  throw new Error(`${now}, and the change was made from ${input.from}: read the files again`)
}
const files = {}
for (const path of Object.keys(input.write)) files[path] = String(input.write[path])
for (const path of input.remove) files[path] = null
return trees.build(tree, { files })
