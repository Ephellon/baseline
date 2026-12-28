// screens.js: cscript //nologo //U run.js tests\debugger\screens.js SCENARIO.json
// Plays one scenario through the inspector (debugger/inspector.esx.js) at 100 by
// 28 columns, without colors: each step is a message from the program side
// ({ "message": … }), a key ({ "key": "F10" }, or { "type": "sum + 1" } for one
// key per character), a new size ({ "size": [80, 24] }), or a look:
// { "sent": true } prints what the inspector sent since the last look, and
// { "screen": "label" } prints the window. A scenario with "colors": true is
// drawn in color, each escape character printed as ␛.

import { Inspector } from "../../debugger/inspector.esx.js";

const files = new ActiveXObject("Scripting.FileSystemObject");
const path = files.GetAbsolutePathName(WScript.Arguments.Item(1));
const scenario = JSON.parse(baseline.loader(path));
const sent = [];

// A hello may name its source by file, beside the scenario, as `sourceFile`.
for(const step of scenario.steps)
    if(step.message !== undefined && step.message.sourceFile !== undefined)
        step.message.source = baseline.loader(files.BuildPath(files.GetParentFolderName(path), step.message.sourceFile)).replace(/\r\n/g, '\n');

const inspector = new Inspector({ send: (message) => sent.push(message), width: 100, height: 28, colors: scenario.colors === true, terminal: scenario.terminal === true });
const out = [];

for(const step of scenario.steps) {
    if(step.message !== undefined)
        inspector.message(step.message);
    else if(step.key !== undefined)
        inspector.key(step.key);
    else if(step.type !== undefined)
        for(const character of step.type)
            inspector.key('text:' + character);
    else if(step.size !== undefined)
        [inspector.width, inspector.height] = step.size;
    else if(step.sent !== undefined)
        out.push(...sent.splice(0).map((message) => 'sent ' + JSON.stringify(message)));
    else if(step.screen !== undefined)
        out.push('--- ' + step.screen + ' ---', ...inspector.screen().map((line) => line.replace(/\s+$/, '').replace(/\x1B/g, '␛')));
}

out.push(...sent.splice(0).map((message) => 'sent ' + JSON.stringify(message)));
out.push('done ' + inspector.done);
WScript.StdOut.WriteLine(out.join('\n'));
