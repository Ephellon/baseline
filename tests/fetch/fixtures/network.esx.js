// network.esx.js
// fetch() over http: against the test server on 127.0.0.1:47913: headers, bodies sent
// and received, statuses, the three redirect modes, HEAD, bytes, UTF-8, timers running
// while an answer is awaited, and a server that is not there.

// Characters outside ASCII print as escapes, since a redirected console would change them.
const say = (...parts) => console.log(parts.map(String).join(' ').replace(/[^\x20-\x7E]/g, (character) => '\\u' + (0x10000 + character.charCodeAt(0)).toString(16).slice(1)));
const SERVER = 'http://127.0.0.1:47913';

const text = await fetch(SERVER + '/text');

say('text', text.status, text.statusText, text.ok, text.url, text.type, text.redirected);
say('headers', text.headers.get('content-type'), text.headers.get('x-custom'), text.headers.getSetCookie().join(' & '));
say('body', await text.text());

const echoed = await (await fetch(SERVER + '/echo?x=1', {
    method: 'POST'
    , headers: { 'X-Test': 'sent', 'Content-Type': 'application/json' }
    , body: JSON.stringify({ caf: 'é' })
})).json();

say('echo', echoed.method, echoed.path, echoed.type, echoed.test, echoed.accept, echoed.length, echoed.body);

const plain = await (await fetch(SERVER + '/echo', { method: 'PUT', body: 'plain text' })).json();

say('plain', plain.method, plain.type, plain.body);

const binary = await (await fetch(SERVER + '/echo', { method: 'POST', body: new Uint8Array([0, 1, 254, 255]) })).json();

say('binary', binary.length, binary.type);

const missing = await fetch(SERVER + '/nowhere');

say('404', missing.status, missing.ok, missing.statusText, await missing.text());

const empty = await fetch(SERVER + '/status?code=204');

say('204', empty.status, empty.body, await empty.text() === '');

const followed = await fetch(SERVER + '/redirect');

say('follow', followed.status, followed.redirected, followed.url, await followed.text());

const manual = await fetch(SERVER + '/redirect', { redirect: 'manual' });

say('manual', manual.type, manual.status, manual.body);

try {
    await fetch(SERVER + '/redirect', { redirect: 'error' });
} catch(error) {
    say('error mode', error.name, error.message);
}

const head = await fetch(SERVER + '/text', { method: 'HEAD' });

say('head', head.status, head.body, head.headers.get('x-custom'));

const bytes = new Uint8Array(await (await fetch(SERVER + '/bytes')).arrayBuffer());

say('bytes', bytes.length, bytes[0], bytes[127], bytes[255]);
say('utf8', await (await fetch(SERVER + '/utf8')).text());

let ticks = 0;

const ticker = setInterval(() => ++ticks, 50);
const slow = await (await fetch(SERVER + '/slow')).text();

clearInterval(ticker);
say('slow', slow, ticks >= 2);

const both = await Promise.all([fetch(SERVER + '/text'), fetch(SERVER + '/utf8')]);

say('together', both.map((response) => response.status).join(','));

try {
    await fetch('http://127.0.0.1:1/');
} catch(error) {
    say('refused', error.name, error.message);
}
