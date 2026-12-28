// run.js
// Runs the debugger's program side (debugger/program.esx.js) under cscript, with
// this script playing the inspector through the session folder, and checks what
// it says at each step: hello, start, stops and why, scopes, evaluation (in two
// frames, and code that throws), expanding an object and reading its getter,
// breakpoints set and cleared, stepping out, a stop at a throw, a pause asked for
// while the program runs, a request made while it runs, a script's source,
// detaching, an inspector window that goes quiet, and how the program ended.
//
// Then it plays each scenario of screens/ through the inspector (screens.js,
// under cscript) and compares the screens and messages with expected/.
//
// Usage: node tests\debugger\run.js [--screens] [--record]
//   --screens   only the inspector's screens
//   --record    write the screens as the expected output instead of comparing

'use strict';

const fs           = require('fs');
const os           = require('os');
const path         = require('path');
const childProcess = require('child_process');

const ROOT     = path.join(__dirname, '..', '..');
const RUN      = path.join(ROOT, 'run.js');
const HOST     = path.join(__dirname, 'program.js');
const FIXTURES = path.join(__dirname, 'fixtures');
const TIMEOUT  = 90000;

/*
 * asciiJSON
 * JSON with every character outside printable ASCII escaped, as the program
 * side writes and reads it.
 */
function asciiJSON(value) {
    return JSON.stringify(value).replace(/[^\x20-\x7e]/g, (character) => '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'));
}

/*
 * channel
 * The inspector's side of a session's folder (debugger/channel.esx.js).
 */
function channel(folder) {
    let sent = 0, read = 0, ids = 0;
    const named = (prefix, number) => path.join(folder, `${prefix}-${String(number).padStart(6, '0')}.json`);

    const self = {
        send(message) {
            const file = named('to-program', ++sent);

            fs.writeFileSync(file + '.tmp', asciiJSON(message));
            fs.renameSync(file + '.tmp', file);
        },

        async next(type) {
            const file = named('to-inspector', read + 1), started = Date.now();

            while(!fs.existsSync(file)) {
                if(Date.now() - started > TIMEOUT)
                    throw new Error(`no message after ${TIMEOUT / 1000} s, waiting for ${type || 'any'}`);

                await new Promise((resolve) => setTimeout(resolve, 20));
            }

            const message = JSON.parse(fs.readFileSync(file, 'latin1'));

            fs.unlinkSync(file);
            ++read;

            if(type && message.type !== type)
                throw new Error(`expected ${type}, got ${JSON.stringify(message).slice(0, 300)}`);

            return message;
        },

        async request(method, params) {
            const id = ++ids;

            self.send({ type: 'request', id, method, params });

            const reply = await self.next('reply');

            if(reply.id !== id)
                throw new Error(`reply ${reply.id} for request ${id}`);

            if(reply.error)
                return { error: reply.error };

            return reply.result;
        }
    };

    return self;
}

/*
 * stop / scope
 * A paused message, and one of its scopes, as lines of the log.
 */
function stop(message) {
    return `${message.reason} ${message.frames.map((frame) => frame.name + '@' + frame.line).join(' < ')}`;
}

function scope(entry) {
    const head = entry.kind + (entry.name ? ' ' + entry.name : '');

    if(entry.object)
        return `${head}: (object)`;

    return `${head}: ${entry.variables.filter((variable) => variable.name !== 'this').map((variable) => variable.name + '=' + variable.value.description).sort().join(', ')}`;
}

/*
 * session
 * Runs one fixture with `play` as the inspector; the log, then how cscript exited.
 */
async function session(fixture, play, stale) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-debugger-'));
    const args = ['//nologo', RUN, HOST, folder, path.join(FIXTURES, fixture)].concat(stale ? [String(stale)] : []);
    const child = childProcess.spawn('cscript', args, { windowsHide: true });
    const exited = new Promise((resolve) => child.on('exit', (code) => resolve(code)));
    const beat = () => fs.writeFileSync(path.join(folder, 'inspector.alive'), String(Date.now()));
    const log = [];
    let output = '', heart = setInterval(beat, 300);

    child.stdout.on('data', (data) => { output += data; });
    child.stderr.on('data', (data) => { output += data; });
    beat();

    try {
        await play(channel(folder), log, () => { clearInterval(heart); heart = null; });
    } catch(error) {
        log.push('! ' + error.message);
        child.kill();
    } finally {
        if(heart !== null)
            clearInterval(heart);
    }

    const code = await exited;

    log.push(`exit ${code}${output.trim() ? ': ' + output.trim().replace(/\r?\n/g, ' | ') : ''}`);
    fs.rmSync(folder, { recursive: true, force: true });

    return log;
}

const SCENARIOS = [
    ['a whole session on shop.js', 'shop.js', async (channel, log) => {
        const hello = await channel.next('hello');

        log.push(`hello ${path.basename(hello.path)}, ${hello.source.split('\n').length} lines`);
        channel.send({ type: 'start', breakpoints: [{ path: hello.path, line: 6 }], exceptions: 'none' });

        log.push(stop(await channel.next('paused')));
        channel.send({ type: 'continue' });
        log.push('resumed ' + (await channel.next('resumed')).action);

        const paused = await channel.next('paused');

        log.push(stop(paused), ...paused.scopes.map((entry) => '  ' + scope(entry)));

        const sum = await channel.request('evaluate', { frame: 0, code: 'sum + item.price' });
        const name = await channel.request('evaluate', { frame: 1, code: 'shop.name' });
        const missing = await channel.request('evaluate', { frame: 0, code: 'nothing.here' });

        log.push(`  sum + item.price = ${sum.value.description}; shop.name = ${name.value.description}; nothing.here threw ${missing.thrown} ${missing.error.name}`);

        const shop = await channel.request('evaluate', { frame: 1, code: 'shop' });
        const members = await channel.request('properties', { handle: shop.value.handle });
        const count = await channel.request('getter', { handle: shop.value.handle, name: 'count' });

        log.push('  shop: ' + members.map((member) => member.name + (member.getter ? ' (getter)' : '=' + member.value.description)).join(', '));
        log.push('  shop.count = ' + count.description);

        const stale = await channel.request('properties', { handle: 999 });

        log.push('  handle 999: ' + stale.error.name);

        // What the Console changes shows when the scopes are asked for again,
        // and an object sent again keeps its handle.
        await channel.request('evaluate', { frame: 0, code: 'sum = 10' });

        const changed = await channel.request('scopes', { frame: 0 });
        const again = (await channel.request('scopes', { frame: 1 })).find((entry) => entry.kind === 'module').variables.find((variable) => variable.name === 'shop');

        await channel.request('evaluate', { frame: 0, code: 'sum = 0' });
        log.push('  after sum = 10: ' + scope(changed.find((entry) => entry.kind === 'local')) + '; shop sent again, same handle: ' + (again.value.handle === shop.value.handle));

        channel.send({ type: 'clearBreakpoint', path: hello.path, line: 6 });
        channel.send({ type: 'out' });
        log.push('resumed ' + (await channel.next('resumed')).action);
        log.push(stop(await channel.next('paused')));

        channel.send({ type: 'exceptions', mode: 'all' });
        channel.send({ type: 'continue' });
        await channel.next('resumed');

        const thrown = await channel.next('paused');

        log.push(stop(thrown), '  exception ' + thrown.exception.description.split('\n')[0]);
        channel.send({ type: 'continue' });
        await channel.next('resumed');

        const ended = await channel.next('ended');

        log.push('ended ' + ended.value.description);
    }, null],

    ['a pause while loop.js runs, a source, and detaching', 'loop.js', async (channel, log) => {
        const hello = await channel.next('hello');

        channel.send({ type: 'start' });
        log.push(stop(await channel.next('paused')));
        channel.send({ type: 'continue' });
        await channel.next('resumed');

        const running = await channel.request('evaluate', { frame: 0, code: 'n' });

        log.push('while running: ' + running.error.message);
        channel.send({ type: 'pause' });

        const paused = await channel.next('paused');
        const source = await channel.request('source', { path: hello.path });
        const scripts = await channel.request('scripts', {});

        log.push(stop(paused), '  source line 1: ' + source.split('\n')[0], '  scripts: ' + scripts.map((script) => path.basename(script)).join(' '));
        channel.send({ type: 'detach' });
        log.push('resumed ' + (await channel.next('resumed')).action);
        log.push('ended ' + (await channel.next('ended')).value.description);
    }, null],

    ['an inspector that goes quiet is let go', 'loop.js', async (channel, log, quiet) => {
        await channel.next('hello');
        channel.send({ type: 'start' });
        log.push(stop(await channel.next('paused')));
        quiet();
        log.push('ended ' + (await channel.next('ended')).value.description);
    }, 1500]
];

const EXPECTED = {
    'a whole session on shop.js': [
        'hello shop.js, 16 lines',
        'entry (module)@2',
        'resumed continue',
        'breakpoint total@6 < (module)@9',
        '  block: item={ name: "tea", price: 3 }',
        '  local total: list=Array(2) [[Object], [Object]], sum=0',
        '  module: bill=<uninitialized>, shop={ count: [Getter], items: [Array], name: "corner" }, total=ƒ total(list)',
        '  global: (object)',
        '  sum + item.price = 3; shop.name = "corner"; nothing.here threw true ReferenceError',
        '  shop: name="corner", items=Array(2) [[Object], [Object]], count (getter), [[Prototype]]=Object',
        '  shop.count = 2',
        '  handle 999: RangeError',
        '  after sum = 10: local total: list=Array(2) [[Object], [Object]], sum=10; shop sent again, same handle: true',
        'resumed out',
        'step (module)@10',
        'exception (module)@11',
        '  exception SyntaxError: JSON.parse: expected a string key at position 2',
        'ended 16',
        'exit 0'
    ],
    'a pause while loop.js runs, a source, and detaching': [
        'entry (module)@2',
        'while running: The program is running; evaluate works while it is stopped',
        'pause (module)@4',
        '  source line 1: // A long loop for tests/debugger, to pause while it runs.',
        '  scripts: loop.js',
        'resumed continue',
        'ended 59997',
        'exit 0'
    ],
    'an inspector that goes quiet is let go': [
        'entry (module)@2',
        'ended 59997',
        'exit 0'
    ]
};

// The copies of the inspector a window's start finds beside its own, as
// [name, days since used (the `used` file's date, or the folder's when it has
// none), has a `used` file]; WINDOW_EXPECTED says which the start sweeps.
const STALE_COPIES = [['00000000', 8, true], ['11111111', 1, true], ['22222222', 8, false], ['33333333-1.tmp', 2 / 24, false], ['44444444-2.tmp', 0, false]];

/*
 * cacheFolder
 * A scratch %LOCALAPPDATA% for the inspector: the real cache's copies (so the
 * window need not compile one), and the copies of STALE_COPIES, with their dates.
 */
function cacheFolder() {
    const local = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-cache-'));
    const base = path.join(local, 'baseline', 'debugger');
    const real = path.join(process.env.LOCALAPPDATA, 'baseline', 'debugger');

    fs.mkdirSync(base, { recursive: true });

    if(fs.existsSync(real))
        for(const name of fs.readdirSync(real))
            if(!name.endsWith('.tmp'))
                fs.cpSync(path.join(real, name), path.join(base, name), { recursive: true });

    for(const [name, days, used] of STALE_COPIES) {
        const copy = path.join(base, name);
        const when = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

        fs.mkdirSync(path.join(copy, 'debugger'), { recursive: true });
        fs.writeFileSync(path.join(copy, 'debugger', 'window.esx.js'), '');

        if(used) {
            fs.writeFileSync(path.join(copy, 'used'), '');
            fs.utimesSync(path.join(copy, 'used'), when, when);
        }

        fs.utimesSync(copy, when, when);
    }

    return local;
}

/*
 * windowSession
 * Both sides for real, without a window: the program side under cscript, and the
 * inspector window's own script (debugger/inspector.js, compiled copy and all),
 * with this script writing what keys.ps1 would (a size, ticks, keys) and reading
 * the screens it draws. Each step waits for a text on the screen, then types.
 * The inspector's cache is a scratch one, to see what its start sweeps.
 */
async function windowSession() {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-debugger-'));
    const local = cacheFolder();
    const program = childProcess.spawn('cscript', ['//nologo', RUN, HOST, folder, path.join(FIXTURES, 'shop.js')], { windowsHide: true });
    const inspector = childProcess.spawn('cscript', ['//nologo', '//U', path.join(ROOT, 'debugger', 'inspector.js'), folder], { windowsHide: true, env: { ...process.env, LOCALAPPDATA: local } });
    const exits = [program, inspector].map((child) => new Promise((resolve) => child.on('exit', (code) => resolve(code))));
    const log = [];
    let screen = '', programOutput = '';

    const type = (line) => inspector.stdin.write(Buffer.from(line + '\r\n', 'utf16le'));
    const plain = () => screen.replace(/\x1B\[[0-9;?]*[A-Za-z]|\x1B\][^\x07]*\x07/g, '');
    const until = async (text, timeout = TIMEOUT) => {
        const started = Date.now();

        while(!plain().includes(text)) {
            if(Date.now() - started > timeout)
                throw new Error(`the screen never showed ${JSON.stringify(text)}`);

            await new Promise((resolve) => setTimeout(resolve, 50));
        }

        screen = '';
        log.push('saw ' + text);
    };

    inspector.stdout.on('data', (data) => { screen += data.toString('utf16le'); });
    program.stdout.on('data', (data) => { programOutput += data; });
    program.stderr.on('data', (data) => { programOutput += data; });
    type('size 100x28');

    const ticks = setInterval(() => type('tick'), 100);

    try {
        await until('Paused before the first statement at shop.js:2');

        for(const key of ['Down', 'Down', 'Down', 'Down', 'Ctrl+B', 'F8'])
            type(key);

        await until('Paused on a breakpoint at shop.js:6');
        type('Escape');

        for(const character of "'tea!' + sum")
            type('code:' + character.charCodeAt(0).toString(16).padStart(4, '0'));

        type('Enter');
        await until('"tea!0"');
        type('Ctrl+B');
        type('F8');
        await until('The program ended: 16');
        type('Ctrl+Q');
    } catch(error) {
        log.push('! ' + error.message);
        inspector.kill();
        program.kill();
    } finally {
        clearInterval(ticks);
        inspector.stdin.end();
    }

    const [programCode, inspectorCode] = await Promise.all(exits);

    log.push(`program exit ${programCode}${programOutput.trim() ? ': ' + programOutput.trim() : ''}`, `inspector exit ${inspectorCode}`, 'folder ' + (fs.existsSync(folder) ? 'left' : 'cleared'));

    const base = path.join(local, 'baseline', 'debugger');
    const left = fs.readdirSync(base);
    const fakes = new Set(STALE_COPIES.map(([name]) => name));
    const current = left.filter((name) => !fakes.has(name) && fs.existsSync(path.join(base, name, 'used')) && fs.existsSync(path.join(base, name, 'debugger', 'window.esx.js')));

    log.push('cache: swept ' + STALE_COPIES.map(([name]) => name).filter((name) => !left.includes(name)).join(' ') + '; kept ' + STALE_COPIES.map(([name]) => name).filter((name) => left.includes(name)).join(' ') + '; ' + (current.length > 0 ? 'its own copy marked used' : 'no copy marked used'));

    // A copy the window had to make goes into the real cache, for the next run.
    const real = path.join(process.env.LOCALAPPDATA, 'baseline', 'debugger');

    for(const name of current)
        if(!fs.existsSync(path.join(real, name)))
            fs.cpSync(path.join(base, name), path.join(real, name), { recursive: true });

    fs.rmSync(folder, { recursive: true, force: true });
    fs.rmSync(local, { recursive: true, force: true });

    return log;
}

const WINDOW_EXPECTED = [
    'saw Paused before the first statement at shop.js:2',
    'saw Paused on a breakpoint at shop.js:6',
    'saw "tea!0"',
    'saw The program ended: 16',
    'program exit 0',
    'inspector exit 0',
    'folder cleared',
    'cache: swept 00000000 22222222 33333333-1.tmp; kept 11111111 44444444-2.tmp; its own copy marked used'
];

const OPTIONS  = process.argv.slice(2);
const SCREENS  = path.join(__dirname, 'screens');
const RECORDED = path.join(__dirname, 'expected');

/*
 * screens
 * Plays each scenario of screens/ through the inspector; the number that differ
 * from expected/ (none when recording).
 */
function screens() {
    let failures = 0;

    for(const file of fs.readdirSync(SCREENS).filter((name) => name.endsWith('.json'))) {
        const name = file.slice(0, -5);
        const output = childProcess.execFileSync('cscript', ['//nologo', '//U', RUN, path.join(__dirname, 'screens.js'), path.join(SCREENS, file)], { windowsHide: true, maxBuffer: 1 << 26 }).toString('utf16le').replace(/\r\n/g, '\n');
        const target = path.join(RECORDED, name + '.txt');

        if(OPTIONS.includes('--record')) {
            fs.mkdirSync(RECORDED, { recursive: true });
            fs.writeFileSync(target, output);
            console.log('recorded screens ' + name);

            continue;
        }

        const wanted = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;

        if(output === wanted) {
            console.log('PASS  screens ' + name);

            continue;
        }

        ++failures;

        const got = output.split('\n'), want = (wanted ?? '').split('\n');
        const line = got.findIndex((text, index) => text !== want[index]);

        console.log('FAIL  screens ' + name + (wanted === null ? ': nothing recorded' : `: line ${line + 1}: expected ${JSON.stringify(want[line])}, got ${JSON.stringify(got[line])}`));
    }

    return failures;
}

(async () => {
    let failures = screens();

    if(OPTIONS.includes('--screens') || OPTIONS.includes('--record')) {
        console.log(failures ? failures + ' failed' : 'all passed');
        process.exitCode = failures ? 1 : 0;

        return;
    }

    for(const [label, fixture, play, stale] of SCENARIOS) {
        const log = await session(fixture, play, stale);
        const expected = EXPECTED[label];

        if(JSON.stringify(log) === JSON.stringify(expected)) {
            console.log('PASS  ' + label);

            continue;
        }

        ++failures;
        console.log('FAIL  ' + label);

        for(let index = 0; index < Math.max(log.length, expected.length); ++index)
            if(log[index] !== expected[index])
                console.log(`      line ${index + 1}: expected ${JSON.stringify(expected[index])}, got ${JSON.stringify(log[index])}`);
    }

    const both = await windowSession();

    if(JSON.stringify(both) === JSON.stringify(WINDOW_EXPECTED)) {
        console.log('PASS  both sides, the inspector window\'s own script included');
    } else {
        ++failures;
        console.log('FAIL  both sides, the inspector window\'s own script included');

        for(let index = 0; index < Math.max(both.length, WINDOW_EXPECTED.length); ++index)
            if(both[index] !== WINDOW_EXPECTED[index])
                console.log(`      line ${index + 1}: expected ${JSON.stringify(WINDOW_EXPECTED[index])}, got ${JSON.stringify(both[index])}`);
    }

    console.log(failures ? failures + ' failed' : 'all passed');
    process.exitCode = failures ? 1 : 0;
})();
