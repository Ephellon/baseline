// run.js
// Runs the domparser fixtures under Node and under xscript.bat, which loads the
// domparser folder for them, and compares each run with the fixture's expected output
// (tests\tools\helper-run.js). Node has no DOMParser, so it loads the folder's own
// module first and runs it natively: the reference for baseline compiling and
// interpreting it. A browser's DOMParser checked the expected output (docs/DOMPARSER.md).
//
// Usage: node tests\domparser\run.js [--record] [--compiled] [NAME …]
//   --record    write each run's output as the expected output instead of comparing
//   --compiled  compile the domparser folder first (xscript //C domparser), so xscript
//               loads domparser\dist; otherwise any domparser\dist is moved aside
//   NAME        run only these fixtures (file names without .esx.js)

'use strict';

require('../tools/helper-run.js')(__dirname, 'domparser', { preload: 'domparser/domparser.esx.js' });
