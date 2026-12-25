// headers.esx.js
// Headers: filling, case, combining, sorting, Set-Cookie, iteration while changing,
// and the TypeErrors for bad names, values and arguments.

// Characters outside ASCII print as escapes, since a redirected console would change them.
const say = (...parts) => console.log(parts.map(String).join(' ').replace(/[^\x20-\x7E]/g, (character) => '\\u' + (0x10000 + character.charCodeAt(0)).toString(16).slice(1)));

const attempt = (label, action) => {
    try {
        say(label, action());
    } catch(error) {
        say(label, error.name);
    }
};

const headers = new Headers([['B', '2'], ['a', ' 1 '], ['b', '3']]);

say('pairs', [...headers].map((pair) => pair.join('=')).join(' | '));
say('get', headers.get('B'), headers.get('A'), headers.get('missing'));
say('has', headers.has('a'), headers.has('c'));

headers.set('b', 'only');
say('set', [...headers.entries()].map((pair) => pair.join('=')).join(' | '));

headers.append('Set-Cookie', 'x=1');
headers.append('set-cookie', 'y=2');
say('cookies', headers.getSetCookie().join(' & '), headers.get('set-cookie'));
say('keys', [...headers.keys()].join(','));
say('values', [...headers.values()].join(','));

headers.delete('SET-COOKIE');
say('deleted', [...headers.keys()].join(','));

const record = new Headers({ 'Content-Type': 'text/plain', 'X-Number': 5 });

say('record', [...record].map((pair) => pair.join('=')).join(' | '));
say('copy', [...new Headers(record)].length);

const seen = [];

new Headers([['a', '1'], ['b', '2'], ['c', '3']]).forEach(function(value, name, object) {
    seen.push(name + '=' + value);

    if(name === 'a')
        object.delete('b');
});

say('forEach', seen.join(' '));
say('tag', Object.prototype.toString.call(headers));
say('iterator', typeof headers[Symbol.iterator], headers[Symbol.iterator] === headers.entries);

attempt('bad name', () => new Headers([['a b', '1']]));
attempt('bad value', () => new Headers({ a: 'x\ny' }));
attempt('bad pair', () => new Headers([['a', '1', '2']]));
attempt('not object', () => new Headers(5));
attempt('wide char', () => new Headers({ a: 'Ā' }));
attempt('trimmed', () => new Headers({ a: '\t padded \r\n' }).get('a') + '|');
attempt('empty value', () => new Headers({ a: '' }).get('a') === '');
