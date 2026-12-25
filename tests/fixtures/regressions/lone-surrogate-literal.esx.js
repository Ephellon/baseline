// A lone surrogate in a string literal was printed as it is, so a compiled
// file written as UTF-8 held U+FFFD in its place. The printer escapes it now,
// and keeps a surrogate pair as it is (internal-check checks every output).
const lone = ['\ud800', '\udfff', 'a\ud83db', '\ude00z', `\ud800${1}`];
const pair = '😀';

function codes(text) {
    return [...text].map((part) => part.codePointAt(0).toString(16)).join(' ');
}

for(const text of lone)
    log(text.length, codes(text), text.isWellFormed());

log(pair.length, codes(pair), pair.isWellFormed(), JSON.stringify('\ud800x'));
