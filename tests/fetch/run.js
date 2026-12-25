// run.js
// Runs the fetch fixtures under Node, whose own fetch, Headers, Request, Response and
// ReadableStream are the reference, and under xscript.bat, which loads the fetch folder
// for them, and compares each run with the fixture's expected output. A small HTTP
// server on 127.0.0.1:47913 answers both.
//
// Usage: node tests\fetch\run.js [--record] [--compiled] [NAME …]
//   --record    write each run's output as the expected output instead of comparing
//   --compiled  compile the fetch folder first (xscript //C fetch), so xscript loads
//               fetch\dist; otherwise any fetch\dist is moved aside for the run
//   NAME        run only these fixtures (file names without .esx.js)
//
// expected\NAME.txt is the expected output; where cscript must differ, its run has its
// own expected\NAME.wsh.txt. A fixture marked "// @wsh-only" runs only under xscript:
// Node's fetch reads no files.

'use strict';

const fs           = require('fs');
const path         = require('path');
const http         = require('http');
const childProcess = require('child_process');

const folder   = __dirname;
const root     = path.join(folder, '..', '..');
const fixtures = path.join(folder, 'fixtures');
const expected = path.join(folder, 'expected');
const dist     = path.join(root, 'fetch', 'dist');
const aside    = path.join(root, 'fetch', 'dist.aside');

const options  = process.argv.slice(2);
const record   = options.includes('--record');
const compiled = options.includes('--compiled');
const named    = options.filter((option) => !option.startsWith('--'));

const PORT = 47913;

/*
 * serve
 * Answers the fixtures' requests: each path is one kind of answer.
 */
function serve(request, response) {
    const chunks = [];

    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
        const url  = new URL(request.url, 'http://127.0.0.1:' + PORT)
            , body = Buffer.concat(chunks);

        switch(url.pathname) {
            case '/text': {
                response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Custom': 'yes', 'Set-Cookie': ['a=1', 'b=2'] });
                response.end("hello from the server");
            } break;

            case '/echo': {
                response.writeHead(200, { 'Content-Type': 'application/json' });
                response.end(JSON.stringify({
                    method: request.method, path: request.url, type: request.headers['content-type'] || null
                    , test: request.headers['x-test'] || null, accept: request.headers['accept'] || null
                    , length: body.length, body: body.toString('utf8')
                }));
            } break;

            case '/status': {
                const code = Number(url.searchParams.get('code'));

                response.writeHead(code, { 'Content-Type': 'text/plain' });
                response.end(code === 204 || code === 304 ? undefined : "status " + code);
            } break;

            case '/redirect': {
                response.writeHead(302, { 'Location': '/text' });
                response.end();
            } break;

            case '/slow': {
                setTimeout(() => {
                    response.writeHead(200, { 'Content-Type': 'text/plain' });
                    response.end("slow");
                }, 300);
            } break;

            case '/bytes': {
                response.writeHead(200, { 'Content-Type': 'application/octet-stream' });
                response.end(Buffer.from(Array.from({ length: 256 }, (_, index) => index)));
            } break;

            case '/utf8': {
                response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
                response.end("café ☃ \u{1F600}");
            } break;

            default: {
                response.writeHead(404, { 'Content-Type': 'text/plain' });
                response.end("not found");
            } break;
        }
    });
}

/*
 * run
 * Runs a command and resolves with its standard output, line ends normalized. It
 * runs asynchronously, so the server can answer meanwhile.
 */
function run(command, args, env) {
    return new Promise((resolve) => {
        const child  = childProcess.spawn(command, args, { cwd: fixtures, env: Object.assign({}, process.env, env), windowsVerbatimArguments: command === 'cmd' })
            , output = [];

        const timer = setTimeout(() => child.kill(), 120000);

        child.stdout.on('data', (chunk) => output.push(chunk));
        child.stderr.on('data', (chunk) => output.push(chunk));
        child.on('error', (error) => output.push(Buffer.from('@@host-error ' + error.message + '\n')));
        child.on('close', () => {
            clearTimeout(timer);
            resolve(Buffer.concat(output).toString('utf8').replace(/\r\n/g, '\n'));
        });
    });
}

/*
 * compare
 * Records or checks one run; returns whether it matched.
 */
function compare(name, host, output, file) {
    if(record) {
        fs.writeFileSync(file, output);
        console.log('recorded ' + name + ' (' + host + ')');

        return true;
    }

    const wanted = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null
        , actual = path.join(folder, 'actual')
        , saved  = name + '.' + host + '.txt';

    if(wanted === output) {
        fs.rmSync(path.join(actual, saved), { force: true });
        console.log('ok       ' + name + ' (' + host + ')');

        return true;
    }

    fs.mkdirSync(actual, { recursive: true });
    fs.writeFileSync(path.join(actual, saved), output);
    console.log('FAILED   ' + name + ' (' + host + '): output saved in actual\\' + saved);

    return false;
}

async function main() {
    const server = http.createServer(serve);

    await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
    fs.mkdirSync(expected, { recursive: true });

    // The fetch folder runs as source unless --compiled asks for its compiled copy.
    const hidden = !compiled && fs.existsSync(dist);

    if(hidden)
        fs.renameSync(dist, aside);

    let failures = 0;

    try {
        if(compiled)
            await run('cmd', ['/c', path.join(root, 'xscript.bat'), '//C', path.join(root, 'fetch')], {});

        for(const file of fs.readdirSync(fixtures).filter((entry) => entry.endsWith('.esx.js')).sort()) {
            const name   = file.slice(0, -'.esx.js'.length)
                , source = fs.readFileSync(path.join(fixtures, file), 'utf8')
                , full   = path.join(fixtures, file);

            if(named.length > 0 && !named.includes(name))
                continue;

            const wshOnly = /^\/\/ @wsh-only/m.test(source)
                , shared  = path.join(expected, name + '.txt')
                , own     = path.join(expected, name + '.wsh.txt');

            let nodeOutput = null;

            if(!wshOnly) {
                nodeOutput = await run(process.execPath, ['--no-warnings', full], {});

                if(!compare(name, 'node', nodeOutput, shared))
                    ++failures;
            }

            const wshOutput = await run('cmd', ['/c', path.join(root, 'xscript.bat'), full], { NO_COLOR: '1' });

            if(wshOnly) {
                if(!compare(name, 'cscript', wshOutput, shared))
                    ++failures;
            } else if(record) {
                if(wshOutput === nodeOutput) {
                    if(fs.existsSync(own))
                        fs.unlinkSync(own);
                } else {
                    compare(name, 'cscript', wshOutput, own);
                }
            } else if(!compare(name, 'cscript', wshOutput, fs.existsSync(own) ? own : shared)) {
                ++failures;
            }
        }
    } finally {
        if(hidden)
            fs.renameSync(aside, dist);

        server.close();
    }

    console.log(failures === 0 ? 'all passed' : failures + ' failed');
    process.exitCode = failures === 0 ? 0 : 1;
}

main();
