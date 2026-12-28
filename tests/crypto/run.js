// run.js
// Runs the crypto fixtures under Node, whose own atob, btoa, crypto and DOMException are
// the reference, and under xscript.bat, which loads the crypto folder for them, and
// compares each run with the fixture's expected output (tests\tools\helper-run.js).
//
// Usage: node tests\crypto\run.js [--record] [--compiled] [NAME …]
//   --record    write each run's output as the expected output instead of comparing
//   --compiled  compile the crypto folder first (xscript //C crypto), so xscript loads
//               crypto\dist; otherwise any crypto\dist is moved aside for the run
//   NAME        run only these fixtures (file names without .esx.js)

'use strict';

require('../tools/helper-run.js')(__dirname, 'crypto');
