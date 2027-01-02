// @wsh-only
// JSONL.write, JSONL.append and JSONL.read, in a folder of their own under %TEMP%,
// under xscript only, since they use Windows Script Host's streams. This file names
// JSONL without importing it, so xscript loads the folder for it. The bytes written
// are checked as bytes: UTF-8 with no byte order mark, and "\n", never "\r\n".

const files  = new ActiveXObject('Scripting.FileSystemObject')
    , folder = files.BuildPath(files.GetSpecialFolder(2).Path, 'baseline-jsonl-test')
    , path   = (name) => files.BuildPath(folder, name);

// A value's JSON, with each character outside printable ASCII as an escape.
const show = (value) => String(JSON.stringify(value)).replace(/[^\x20-\x7E]/g, (character, $$, $_) => '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'));

/*
 * bytesOf
 * A file's bytes, as hex digits, through MSXML's bin.hex.
 */
function bytesOf(file) {
    const stream  = new ActiveXObject('ADODB.Stream')
        , element = new ActiveXObject('MSXML2.DOMDocument').createElement('bytes');

    stream.Type = 1;
    stream.Open();
    stream.LoadFromFile(file);
    element.dataType = 'bin.hex';
    element.nodeTypedValue = stream.Size > 0 ? stream.Read() : null;
    stream.Close();

    return element.text;
}

function attempt(label, run) {
    try {
        console.log(label, '->', show(run()));
    } catch(error) {
        const message = error.message.split(folder).join('%TEMP%\\baseline-jsonl-test')
            , where   = message.indexOf(': ');

        console.log(label, '->', error.name + ':', where < 0 ? message : message.slice(0, where));
    }
}

const E     = String.fromCharCode(0xE9)
    , EMOJI = String.fromCodePoint(0x1F600);

if(files.FolderExists(folder))
    files.DeleteFolder(folder, true);

files.CreateFolder(folder);

try {
    JSONL.write(path('log.jsonl'), [{ name: 'caf' + E }, [1, 2], 'x']);

    console.log('written:', bytesOf(path('log.jsonl')));

    JSONL.append(path('log.jsonl'), { name: E + ' ' + EMOJI });

    console.log('appended:', bytesOf(path('log.jsonl')));
    attempt('read back', () => [...JSONL.read(path('log.jsonl'))]);

    JSONL.append(path('new.jsonl'), 'first');
    console.log('a file append made:', bytesOf(path('new.jsonl')));

    JSONL.write(path('empty.jsonl'), []);
    console.log('no values, bytes:', files.GetFile(path('empty.jsonl')).Size);
    attempt('read an empty file', () => [...JSONL.read(path('empty.jsonl'))]);

    // A file another tool wrote: a byte order mark, CRLF and a blank line.
    const other = new ActiveXObject('ADODB.Stream');

    other.Type = 2;
    other.Charset = 'utf-8';
    other.Open();
    other.WriteText('{"a":1}\r\n\r\n{"b":"' + String.fromCharCode(0xFC) + '"}\r\n');
    other.SaveToFile(path('other.jsonl'), 2);
    other.Close();

    console.log('another tool wrote:', bytesOf(path('other.jsonl')));
    attempt('read it', () => [...JSONL.read(path('other.jsonl'))]);

    JSONL.write(path('bad.jsonl'), [1]);
    JSONL.append(path('bad.jsonl'), 2);

    const text = new ActiveXObject('Scripting.FileSystemObject').OpenTextFile(path('bad.jsonl'), 8);

    text.Write('{oops}\n');
    text.Close();

    attempt('a bad line', () => [...JSONL.read(path('bad.jsonl'))]);

    const first = [];

    reading: for(const value of JSONL.read(path('log.jsonl'))) {
        first.push(value);

        break reading;
    } // :reading

    console.log('a loop that breaks:', show(first));
    attempt('a reviver', () => [...JSONL.read(path('log.jsonl'), (key, value) => typeof value === 'number' ? -value : value)]);
    attempt('a missing file', () => [...JSONL.read(path('missing.jsonl'))].length);
} finally {
    files.DeleteFolder(folder, true);
}
