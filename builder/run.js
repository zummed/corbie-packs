// Gives the run input.run, with its record's entries in place of the blob that holds them.
const run = input.run
if (run.record) run.record = blobs.read(run.record, { as: "json" })
return run
