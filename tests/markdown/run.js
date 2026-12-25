// run.js
// Renders each Markdown fixture under cscript, through baseline, with the markdown
// folder (tests\markdown\render.js: plain, then in color, at 60 columns), and
// compares the result with the fixture's expected output.
//
// Usage: node tests\markdown\run.js [--record] [NAME …]
//   --record    write each run's output as the expected output instead of comparing
//   NAME        run only these fixtures (file names without .md)
//
// expected\NAME.txt is the expected output of fixtures\NAME.md.

'use strict';

const fs           = require('fs');
const path         = require('path');
const childProcess = require('child_process');

const folder   = __dirname;
const root     = path.join(folder, '..', '..');
const fixtures = path.join(folder, 'fixtures');
const expected = path.join(folder, 'expected');

const options = process.argv.slice(2);
const record  = options.includes('--record');
const named   = options.filter((option) => !option.startsWith('--'));

/*
 * renderFixture
 * The text render.js prints for one fixture. cscript writes UTF-16 under //U.
 */
function renderFixture(file) {
    const output = childProcess.execFileSync('cscript', ['//nologo', '//U', path.join(root, 'run.js'), path.join(folder, 'render.js'), file], { windowsHide: true, maxBuffer: 1 << 26 });

    return output.toString('utf16le').replace(/\r\n/g, '\n');
}

let failures = 0;

const names = fs.readdirSync(fixtures).filter((name) => name.endsWith('.md')).map((name) => name.slice(0, -3)).filter((name) => !named.length || named.includes(name));

for(const name of names) {
    const actual = renderFixture(path.join(fixtures, name + '.md'));
    const target = path.join(expected, name + '.txt');

    if(record) {
        fs.mkdirSync(expected, { recursive: true });
        fs.writeFileSync(target, actual);
        console.log('recorded ' + name);

        continue;
    }

    const wanted = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;

    if(actual === wanted) {
        console.log('PASS  ' + name);

        continue;
    }

    ++failures;

    const got = actual.split('\n'), want = (wanted ?? '').split('\n');
    const line = got.findIndex((text, index) => text !== want[index]);

    console.log('FAIL  ' + name + (wanted === null ? ': no expected output' : `: line ${line + 1}: expected ${JSON.stringify(want[line])}, got ${JSON.stringify(got[line])}`));
}

console.log(failures ? failures + ' failed' : 'all passed');
process.exitCode = failures ? 1 : 0;
