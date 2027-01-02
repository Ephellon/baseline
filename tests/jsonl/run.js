// run.js
// Runs the jsonl fixtures under Node and under xscript.bat, which loads the jsonl
// folder for them, and compares each run with the fixture's expected output
// (tests\tools\helper-run.js). Node has no JSONL, so it loads the folder's own module
// first and runs it natively: the reference for baseline compiling and interpreting
// it. The files fixture runs under xscript only, since it uses Windows Script Host's
// streams.
//
// Usage: node tests\jsonl\run.js [--record] [--compiled] [NAME …]
//   --record    write each run's output as the expected output instead of comparing
//   --compiled  compile the jsonl folder first (xscript //C jsonl), so xscript loads
//               jsonl\dist; otherwise any jsonl\dist is moved aside
//   NAME        run only these fixtures (file names without .esx.js)

'use strict';

require('../tools/helper-run.js')(__dirname, 'jsonl', { preload: 'jsonl/jsonl.esx.js' });
