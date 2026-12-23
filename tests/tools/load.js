// load.js
// Loads baseline.js into a fresh Node vm context, the way JScript would load it,
// and returns the `baseline` global. Used by the Node-side unit checks.

'use strict';

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');

/*
 * load
 * Evaluates the given build (default: baseline.js beside tests/) and returns its
 * `baseline` global together with the context it lives in.
 */
module.exports = function load(file = path.join(__dirname, '..', '..', 'baseline.js')) {
    const context = vm.createContext({});

    vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: path.basename(file) });

    return { baseline: context.baseline, context };
};
