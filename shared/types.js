// The media type a file's name gives by its extension, as types.yaml lists
// them, for a service that gives none. A job that loads this file lists
// types.yaml in its `files:` too.
const types = require("./types.yaml")

// of gives the type of a file named `name`, or `otherwise` for an extension types.yaml lacks.
exports.of = (name, otherwise) => {
  const extension = ((/\.(\w+)$/.exec(name) || [])[1] || "").toLowerCase()
  return Object.hasOwn(types, extension) ? types[extension] : otherwise
}
