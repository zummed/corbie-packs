// Makes the change input.edit, input.write and input.remove in the files of
// the exported tree input.tree, if it is at the version input.from, and
// builds the tree. An edit that cannot be made is a problem, and nothing is
// built.
const tree = input.tree
if (tree.version !== input.from) {
  const now = `the tree ${tree.at} is at version ${tree.version}`
  throw new Error(`${now}, and the change was made from ${input.from}: read the files again`)
}
const files = {}
for (const path of Object.keys(input.write)) files[path] = String(input.write[path])

// text gives a file's text as the change has it so far, or null where the
// tree holds no such file.
function text(path) {
  if (path in files) return files[path]
  return tree.files[path] ? blobs.read(tree.files[path]) : null
}

const problems = []
for (const edit of input.edit) {
  const was = text(edit.file)
  const at = was === null || edit.find === "" ? -1 : was.indexOf(edit.find)
  if (was === null) {
    problems.push({ path: edit.file, text: "the tree holds no file at this path to edit: write a new file with `write`" })
  } else if (at < 0) {
    problems.push({ path: edit.file, text: "the text to find is not in the file: read the file again, and give the text exactly" })
  } else if (was.indexOf(edit.find, at + 1) >= 0) {
    problems.push({ path: edit.file, text: "the text to find is in the file more than once: give more of the text around it" })
  } else {
    files[edit.file] = was.slice(0, at) + edit.replace + was.slice(at + edit.find.length)
  }
}
if (problems.length > 0) return { problems, tree: null }
for (const path of input.remove) files[path] = null
return trees.build(tree, { files })
