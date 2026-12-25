// node-host.js
// Runs one fixture under Node as the reference result.
//
// Usage: node node-host.js FIXTURE
//
// The fixture runs as a sloppy Script in a fresh context that has only the
// language's own globals plus log(), the timer functions and queueMicrotask(),
// so a fixture cannot lean on anything Node-specific. Node exits once its event
// loop is empty, which matches the WSH host draining baseline's queues.
//
// Prints one line per log() call, then '@@done'. An uncaught error prints
// '@@uncaught NAME' instead of '@@done'.

'use strict';

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');

const file    = process.argv[2];
const context = vm.createContext({});
const emit    = (line) => process.stdout.write(line + '\n');

let failed = false;

/*
 * errorName
 * The observable part of a thrown value: its constructor name, or its type.
 */
function errorName(error) {
    return (error != null && typeof error.name == 'string')
        ? error.name
        : typeof error;
}

vm.runInContext(fs.readFileSync(path.join(__dirname, 'describe.js'), 'utf8'), context, { filename: 'describe.js' });

context.log            = context.makeLog(emit);
context.setTimeout     = setTimeout;
context.clearTimeout   = clearTimeout;
context.setInterval    = setInterval;
context.clearInterval  = clearInterval;
context.queueMicrotask = queueMicrotask;

// Node would end the run at a rejection nothing handled. The runtime prints one
// on the standard error stream instead, which the compared output includes, so
// a fixture that left one would not match; none does. Ignore them here.
process.on('unhandledRejection', () => { /* INTENTIONALLY LEFT BLANK */ });
process.on('uncaughtException', (error) => {
    failed = true;
    emit('@@uncaught ' + errorName(error));
    process.exit(0);
});
process.on('exit', () => {
    if(!failed)
        emit('@@done');
});

/*
 * runModule
 * A `// @module` fixture runs as a Module (vm.SourceTextModule, so node needs
 * --experimental-vm-modules), its imports read relative to the importing file
 * and each file evaluated once.
 */
async function runModule(entry) {
    const cache = new Map();

    function load(file) {
        if(!cache.has(file))
            cache.set(file, new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), { context, identifier: file }));

        return cache.get(file);
    }

    const root = load(entry);

    await root.link((specifier, referrer) => load(path.resolve(path.dirname(referrer.identifier), specifier)));
    await root.evaluate();
}

const source = fs.readFileSync(file, 'utf8');

if(/^\/\/ @module/m.test(source.split(/\r?\n/).slice(0, 5).join('\n'))) {
    runModule(file).catch((error) => {
        failed = true;
        emit('@@uncaught ' + errorName(error));
    });
} else {
    try {
        vm.runInContext(source, context, { filename: path.basename(file) });
    } catch(error) {
        failed = true;
        emit('@@uncaught ' + errorName(error));
    }
}
