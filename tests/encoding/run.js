// run.js
// Runs the encoding fixtures under Node, whose own TextEncoder and TextDecoder are the
// reference, and under xscript.bat, which loads the encoding folder for them, and
// compares each run with the fixture's expected output (tests\tools\helper-run.js).
//
// Usage: node tests\encoding\run.js [--record] [--compiled] [NAME …]
//   --record    write each run's output as the expected output instead of comparing
//   --compiled  compile the encoding folder first (xscript //C encoding), so xscript
//               loads encoding\dist; otherwise any encoding\dist is moved aside
//   NAME        run only these fixtures (file names without .esx.js)

'use strict';

require('../tools/helper-run.js')(__dirname, 'encoding');
