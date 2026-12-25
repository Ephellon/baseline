// @wsh-only
// files.esx.js
// fetch() of files: dot paths from the program's folder, a path from the drive's root,
// absolute paths and file: URLs, escapes in names, a byte order mark, an empty file,
// HEAD, and the errors: a bare name, a missing file, a folder, a POST. Node's fetch
// reads no files, so this fixture runs under xscript only.

// Characters outside ASCII print as escapes, since a redirected console would change them.
const say = (...parts) => console.log(parts.map(String).join(' ').replace(/[^\x20-\x7E]/g, (character) => '\\u' + (0x10000 + character.charCodeAt(0)).toString(16).slice(1)));

// Paths print with the repository's folder as <root>, so the output is the same on any machine.
const here  = WScript.CreateObject('Scripting.FileSystemObject').GetParentFolderName(WScript.Arguments.Item(0));
const root  = here.slice(0, here.toLowerCase().lastIndexOf('\\tests\\'));
const shown = (text) => text.split(root).join('<root>').split(root.replace(/\\/g, '/')).join('<root>');

const show = async (input, init = undefined) => {
    try {
        const response = await fetch(input, init);
        const body     = response.body === null ? 'no body' : JSON.stringify(await response.text());

        say(response.status, response.statusText, shown(response.url), response.headers.get('content-type'), response.headers.get('content-length'), body);
    } catch(error) {
        say(error.name, error.message, error.cause ? shown(error.cause.message) : '');
    }
};

await show('./assets/hello.txt');
await show('./assets/../assets/./data.json');
await show('assets/hello.txt');
await show('./assets/two words.txt');
await show('./assets/two%20words.txt?version=2#top');
await show('./assets/bom.txt');
await show('./assets/empty.txt');
await show(here + '\\assets\\hello.txt');
await show('file:///' + here.replace(/\\/g, '/') + '/assets/hello.txt');
await show(here.slice(2).replace(/\\/g, '/') + '/assets/hello.txt');
await show('./assets/hello.txt', { method: 'HEAD' });
await show('./assets/missing.txt');
await show('./assets');
await show('./assets/hello.txt', { method: 'POST', body: 'x' });
await show('ftp://example.test/file');

const data = await (await fetch('./assets/data.json')).json();

say('json', data.name, data.list.join('+'));

const request = new Request('./assets/hello.txt');

say('request', shown(request.url), request.method);
say('text', await (await fetch(request)).text() === 'hello, file\n');
