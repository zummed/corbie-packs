// Gives the version of the exported tree input.tree, and the path of each of its files.
return { version: input.tree.version, paths: Object.keys(input.tree.files).sort() }
