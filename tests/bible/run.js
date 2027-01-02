// run.js
// Runs the bible (bible.esx.js), the program that mixes every part of baseline, with a
// small HTTP server on 127.0.0.1:47917 answering its requests. Three runs:
//   Node, the reference for the checks: its copy has each line that ends with a ref
//     comment replaced by the ref, since Node runs none of baseline's additions, and
//     the domparser and jsonl folders' modules loaded first, since Node has neither
//     DOMParser nor JSONL. Its
//     "ok" and "FAIL" lines must be the expected output's, every one "ok". The rest of
//     what it prints is Node's own console, which writes values its own way;
//   xscript, interpreted, and xscript //C //R, compiled: each must print exactly the
//     expected output, the console's lines included.
// A character outside ASCII in what cscript prints (a table's borders) counts as "?",
// since the code page it is written in is the machine's.
//
// Usage: node tests\bible\run.js [--record] [--serve]
//   --record  write the interpreted run's output as expected\bible.txt instead of
//             comparing; Node's checks must still all pass
//   --serve   only answer the bible's requests, until stopped, to run it by hand:
//             xscript tests\bible\bible.esx.js

'use strict';

const fs           = require('fs');
const path         = require('path');
const url          = require('url');
const http         = require('http');
const childProcess = require('child_process');

const folder   = __dirname;
const root     = path.join(folder, '..', '..');
const bible    = path.join(folder, 'bible.esx.js');
const expected = path.join(folder, 'expected', 'bible.txt');
const actual   = path.join(folder, 'actual');

const options = process.argv.slice(2);
const record  = options.includes('--record');
const serving = options.includes('--serve');

const PORT = 47917;

const LEDGER = {
    owner: 'Ada Lovelace'
    , opened: '2026-01-02T03:04:05.000Z'
    , big: '123456789012345678901234567890'
    , entries: [
        { id: 'e1', kind: 'deposit', amount: '120.50', tags: ['pay', 'june'] }
        , { id: 'e2', kind: 'withdrawal', amount: '20.25', tags: ['food'] }
        , { id: 'e3', kind: 'deposit', amount: '0.75', tags: [] }
        , { id: 'e4', kind: 'withdrawal', amount: '100.00', tags: ['rent', 'june'] }
    ]
};

const PAGE = [
    '<!DOCTYPE html>'
    , '<html><head><title>Price list &amp; notes</title><meta charset="utf-8"></head>'
    , '<body>'
    , '<h1 id="top" class="title main">Caf\xE9 menu</h1>'
    , '<table id="prices">'
    , '<tr data-price="3.50" class="hot"><td>Coffee</td><td>3.50</td></tr>'
    , '<tr data-price="2.25" class="hot sold"><td>Tea</td><td>2.25</td></tr>'
    , '<tr data-price="4.75" class="cold"><td>Juice &lt;fresh&gt;</td><td>4.75</td></tr>'
    , '</table>'
    , '<ul><li>one</li><li>two</li><li>three</li></ul>'
    , '<pre>'
    , '  kept spaces</pre>'
    , '<script>if (a < b && c > d) { note("</p>"); }</script>'
    , '<!-- a comment -->'
    , '<p>Snow: \u{2603}<br>Total: <b>10.50</b></p>'
    , '</body></html>'
].join('\n');

/*
 * serve
 * Answers the bible's requests: each path is one kind of answer.
 */
function serve(request, response) {
    const chunks = [];

    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
        const address = new URL(request.url, 'http://127.0.0.1:' + PORT)
            , body    = Buffer.concat(chunks);

        switch(address.pathname) {
            case '/ledger.json': {
                response.writeHead(200, { 'Content-Type': 'application/json' });
                response.end(JSON.stringify(LEDGER));
            } break;

            case '/page.html': {
                response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                response.end(PAGE);
            } break;

            case '/bytes': {
                response.writeHead(200, { 'Content-Type': 'application/octet-stream' });
                response.end(Buffer.from(Array.from({ length: 256 }, (_, index) => index)));
            } break;

            case '/echo': {
                response.writeHead(200, { 'Content-Type': 'application/json' });
                response.end(JSON.stringify({
                    method: request.method, type: request.headers['content-type'] || null
                    , test: request.headers['x-test'] || null, body: body.toString('utf8')
                }));
            } break;

            case '/status': {
                const code = Number(address.searchParams.get('code'));

                response.writeHead(code, { 'Content-Type': 'text/plain' });
                response.end("status " + code);
            } break;

            case '/redirect': {
                response.writeHead(302, { 'Location': '/ledger.json' });
                response.end();
            } break;

            case '/slow': {
                setTimeout(() => {
                    response.writeHead(200, { 'Content-Type': 'text/plain' });
                    response.end("slow");
                }, 500)
            } break;

            default: {
                response.writeHead(404, { 'Content-Type': 'text/plain' });
                response.end("not found");
            } break;
        } // :switch address.pathname
    });
}

/*
 * run
 * Runs a command and resolves with what it printed, both streams, line ends
 * normalized, and how many seconds it took. It runs asynchronously, so the server can
 * answer meanwhile.
 */
function run(command, args, env, encoding) {
    return new Promise((resolve) => {
        const started = Date.now()
            , child   = childProcess.spawn(command, args, { cwd: folder, env: Object.assign({}, process.env, env), windowsVerbatimArguments: command === 'cmd' })
            , output  = [];

        const timer = setTimeout(() => child.kill(), 600000);

        child.stdout.on('data', (chunk) => output.push(chunk));
        child.stderr.on('data', (chunk) => output.push(chunk));
        child.on('error', (error) => output.push(Buffer.from('@@host-error ' + error.message + '\n')));
        child.on('close', () => {
            clearTimeout(timer);
            resolve({ text: Buffer.concat(output).toString(encoding).replace(/\r\n/g, '\n'), seconds: (Date.now() - started) / 1000 });
        });
    });
}

/*
 * nodeCopy
 * The bible as Node runs it: each line with a ref comment after its code, or with
 * nothing before it, becomes the ref, at the line's own indent.
 */
function nodeCopy(source) {
    return source.split('\n').map((line) => {
        const at = line.indexOf('// ref:');

        if(at < 0 || line.slice(0, at).trimStart().startsWith('//'))
            return line;

        return line.match(/^\s*/)[0] + line.slice(at + '// ref:'.length).trim();
    }).join('\n');
}

/*
 * checks
 * The "ok" and "FAIL" lines of a run's output, without their indents.
 */
function checks(output) {
    return output.split('\n').map((line) => line.trim()).filter((line) => /^(ok|FAIL)  /.test(line));
}

/*
 * report
 * Prints one run's result; saves its output in actual\ when it failed.
 */
function report(name, run, passed) {
    const saved = 'bible.' + name + '.txt';

    if(passed) {
        fs.rmSync(path.join(actual, saved), { force: true });
        console.log('ok       bible (' + name + ', ' + run.seconds.toFixed(1) + ' s)');
    } else {
        fs.mkdirSync(actual, { recursive: true });
        fs.writeFileSync(path.join(actual, saved), run.text);
        console.log('FAILED   bible (' + name + ', ' + run.seconds.toFixed(1) + ' s): output saved in actual\\' + saved);
    }

    return passed;
}

/*
 * main
 * Serves the bible's requests, runs it the three ways, and checks each run; sets the
 * exit code.
 */
async function main() {
    const server = http.createServer(serve);

    await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));

    if(serving) {
        console.log('answering the bible on http://127.0.0.1:' + PORT + ' (Ctrl+C stops)');

        return;
    }

    let failures = 0;

    try {
        const copy = path.join(actual, 'bible.node.mjs');

        fs.mkdirSync(actual, { recursive: true });
        fs.writeFileSync(copy, nodeCopy(fs.readFileSync(bible, 'utf8')));

        const preload = url.pathToFileURL(path.join(root, 'domparser', 'domparser.esx.js')).href
            , jsonl   = url.pathToFileURL(path.join(root, 'jsonl', 'jsonl.esx.js')).href
            , node    = await run(process.execPath, ['--no-warnings', '--import', preload, '--import', jsonl, copy], {}, 'utf8')
            , ascii   = (text) => text.replace(/[^\x00-\x7F]/g, '?')
            , plain   = await run('cmd', ['/c', path.join(root, 'xscript.bat'), bible], { NO_COLOR: '1' }, 'latin1')
            , built   = await run('cmd', ['/c', path.join(root, 'xscript.bat'), '//C', '//R', bible], { NO_COLOR: '1' }, 'latin1');

        // //C names the copy it wrote before the copy runs.
        plain.text = ascii(plain.text);
        built.text = ascii(built.text).replace(/^compiled .*\n/, '');

        if(record) {
            fs.mkdirSync(path.dirname(expected), { recursive: true });
            fs.writeFileSync(expected, plain.text);
            console.log('recorded bible (interpreted, ' + plain.seconds.toFixed(1) + ' s)');
        }

        const wanted      = fs.existsSync(expected) ? fs.readFileSync(expected, 'utf8').replace(/\r\n/g, '\n') : ''
            , nodeChecks  = checks(node.text)
            , nodePassed  = nodeChecks.length > 0 && nodeChecks.every((line) => line.startsWith('ok')) && nodeChecks.join('\n') === checks(wanted).join('\n');

        if(!report('node', node, nodePassed))
            ++failures;

        if(!report('interpreted', plain, plain.text === wanted))
            ++failures;

        if(!report('compiled', built, built.text === wanted))
            ++failures;
    } finally {
        server.close();
    }

    console.log(failures === 0 ? 'all passed' : failures + ' failed');
    process.exitCode = failures === 0 ? 0 : 1;
}

main();
