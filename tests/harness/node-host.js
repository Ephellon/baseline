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

// Unhandled rejections are not observable in WSH either; ignore them here.
process.on('unhandledRejection', () => {});
process.on('uncaughtException', (error) => {
    failed = true;
    emit('@@uncaught ' + errorName(error));
    process.exit(0);
});
process.on('exit', () => {
    if(!failed)
        emit('@@done');
});

try {
    vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: path.basename(file) });
} catch(error) {
    failed = true;
    emit('@@uncaught ' + errorName(error));
}
