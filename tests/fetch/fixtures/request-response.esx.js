// request-response.esx.js
// Request and Response: their defaults, what the constructors refuse, the static
// Response methods, bodies read every way, bodyUsed, and clone.

// Characters outside ASCII print as escapes, since a redirected console would change them.
const say = (...parts) => console.log(parts.map(String).join(' ').replace(/[^\x20-\x7E]/g, (character) => '\\u' + (0x10000 + character.charCodeAt(0)).toString(16).slice(1)));

const attempt = (label, action) => {
    try {
        say(label, action());
    } catch(error) {
        say(label, error.name);
    }
};

const BASE = 'http://example.test';

const request = new Request(BASE + '/a/./b/../c?q=1#frag');

say('url', request.url);
say('defaults', request.method, request.mode, request.credentials, request.cache, request.redirect, request.referrer, request.destination, request.integrity, request.keepalive);
say('body', request.body, request.bodyUsed);

say('method', new Request(BASE, { method: 'post' }).method, new Request(BASE, { method: 'patch' }).method, new Request(BASE, { method: 'Custom' }).method);
say('host', new Request('HTTP://EXAMPLE.test:80').url, new Request('https://example.test:443/x').url, new Request('http://example.test:8080').url);

attempt('get body', () => new Request(BASE, { body: 'x' }));
attempt('head body', () => new Request(BASE, { method: 'HEAD', body: 'x' }));
attempt('connect', () => new Request(BASE, { method: 'CONNECT' }));
attempt('bad method', () => new Request(BASE, { method: 'a b' }));
attempt('credentials', () => new Request('http://user:pass@example.test/'));
attempt('bad mode', () => new Request(BASE, { mode: 'navigate' }));
attempt('bad enum', () => new Request(BASE, { redirect: 'sometimes' }));
attempt('cached', () => new Request(BASE, { cache: 'only-if-cached' }));
attempt('no-cors put', () => new Request(BASE, { mode: 'no-cors', method: 'PUT' }));
attempt('bad url', () => new Request('http://'));

const posted = new Request(BASE, { method: 'POST', body: 'café', headers: { 'X-Test': '1' } });

say('posted', posted.headers.get('content-type'), posted.headers.get('x-test'));

const copy = new Request(posted, { method: 'PUT' });

say('copied', copy.method, copy.url, copy.headers.get('x-test'), posted.bodyUsed);
attempt('reuse', () => new Request(posted));

const response = new Response('hello', { status: 201, statusText: 'Made', headers: { 'X-One': '1' } });

say('response', response.status, response.statusText, response.ok, response.type, response.url, response.redirected);
say('response headers', response.headers.get('content-type'), response.headers.get('x-one'));

attempt('status low', () => new Response(null, { status: 100 }));
attempt('status high', () => new Response(null, { status: 600 }));
attempt('null body', () => new Response('x', { status: 204 }));
attempt('bad text', () => new Response(null, { statusText: 'a\nb' }));
attempt('empty 204', () => new Response(null, { status: 204 }).status);

const failed = Response.error();

say('error', failed.type, failed.status, failed.ok, failed.statusText === '', failed.body);
attempt('error headers', () => failed.headers.set('a', '1'));

const moved = Response.redirect(BASE + '/next', 301);

say('redirect', moved.status, moved.headers.get('location'), moved.body);
attempt('redirect status', () => Response.redirect(BASE, 200));

const json = Response.json({ a: [1, 2] }, { status: 202 });

say('json', json.status, json.headers.get('content-type'));
attempt('json undefined', () => Response.json(undefined));

const bytes = new Response(new Uint8Array([104, 105, 0xE2, 0x98, 0x83]));

say('bytes type', bytes.headers.get('content-type'));

const results = [
    await response.text()
    , JSON.stringify(await json.json())
    , Array.from(new Uint8Array(await bytes.clone().arrayBuffer())).join(',')
    , await bytes.text()
    , Array.from(await new Response('ab').bytes()).join(',')
    , await new Response(null).text() === ''
    , await new Request(BASE, { method: 'POST', body: '{"x":1}' }).json().then((value) => value.x)
];

say('read', results.join(' | '));
say('used', response.bodyUsed, json.bodyUsed, bytes.bodyUsed);

try {
    await response.text();
} catch(error) {
    say('read twice', error.name);
}

attempt('clone used', () => response.clone());

const original = new Response('twice');
const cloned   = original.clone();

say('clone', await original.text(), await cloned.text());

try {
    await new Response('x').json();
} catch(error) {
    say('bad json', error.name);
}

const tags = [Object.prototype.toString.call(request), Object.prototype.toString.call(response)];

say('tags', tags.join(' '));
