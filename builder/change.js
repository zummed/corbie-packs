// Writes input.write and removes input.remove in the files of the tree at
// input.at, and submits the tree if it is at the version input.from and no
// file of it is wrong.
const held = trees.list(input.at)
if (held.version !== input.from) {
  const now = `the tree ${input.at} is at version ${held.version}`
  throw new Error(`${now}, and the change was made from ${input.from}: read the files again`)
}
const files = {}
for (const path of Object.keys(input.write)) files[path] = String(input.write[path])
for (const path of input.remove) files[path] = null
const problems = trees.check(input.at, { files })
if (problems.length > 0) return { submitted: false, problems }
trees.submit(input.at, { files })
return { submitted: true, problems }
