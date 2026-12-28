// data-urls.esx.js
// fetch() of data: URLs: plain and base64 bodies, the media type and its default,
// escapes, bytes that are not UTF-8, and the URLs that are network errors.

// Characters outside ASCII print as escapes, since a redirected console would change them.
const say = (...parts) => console.log(parts.map(String).join(' ').replace(/[^\x20-\x7E]/g, (character) => '\\u' + (0x10000 + character.charCodeAt(0)).toString(16).slice(1)));

const show = async (url) => {
    try {
        const response = await fetch(url);

        say(JSON.stringify(url), response.status, response.headers.get('content-type'), JSON.stringify(await response.text()));
    } catch(error) {
        say(JSON.stringify(url), error.name, error.message);
    }
};

await show('data:,hello');
await show('data:text/plain;base64,aGVsbG8=');
await show('data:text/HTML;charset=utf-8,%3Cb%3Ebold%3C/b%3E');
await show('data:;charset=utf-8,caf%C3%A9');
await show('data:application/json;base64, eyJhIjox fQ==');
await show('data:text/plain,a#fragment');
await show('data:,a%FFb%C0%80c%ED%A0%80d%E2%98');
await show('data:,a\u00E9\uD83D\uDE00b%41');
await show('data:text/plain;base64,a');
await show('data:no comma');

const bytes = new Uint8Array(await (await fetch('data:application/octet-stream;base64,AAH+/w==')).arrayBuffer());

say('bytes', Array.from(bytes).join(','));
