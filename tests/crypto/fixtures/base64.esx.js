// btoa and atob (HTML §8.3), and forgiving-base64 decode (Infra §7).

// JSON, with every character past ASCII as an escape, so both hosts print it alike.
const show = (text) => JSON.stringify(text).replace(/[^ -~]/g, (character) => '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'));

function attempt(label, run) {
    try {
        console.log(label, '->', show(run()));
    } catch(error) {
        console.log(label, '->', error.name, error.code, error instanceof DOMException);
    }
}

// Encoding: each remainder of 3, and the empty string.
for(const text of ['', 'f', 'fo', 'foo', 'foob', 'fooba', 'foobar', 'Hello, world!'])
    attempt('btoa ' + show(text), () => btoa(text));

// Every byte, there and back.
let bytes = '';

for(let code = 0; code < 256; ++code)
    bytes += String.fromCharCode(code);

console.log('every byte encodes to', btoa(bytes).length, 'characters and back:', atob(btoa(bytes)) === bytes);

// Values become strings first.
attempt('btoa(null)', () => btoa(null));
attempt('btoa(12345)', () => btoa(12345));
attempt('btoa(undefined)', () => btoa(undefined));

// Characters past U+00FF.
attempt('btoa "\\u0100"', () => btoa('\u0100'));
attempt('btoa "\\u20AC"', () => btoa('\u20AC'));
attempt('btoa a lone surrogate', () => btoa('a\uD800'));

// Decoding: padding is optional, and whitespace is skipped.
for(const text of ['', 'Zg==', 'Zg', 'Zm8=', 'Zm8', 'Zm9v', 'Zm9vYg==', ' Zm9v\tYmFy\n', 'Zm9v\fYg\r=='])
    attempt('atob ' + show(text), () => atob(text));

// Bits after the last whole byte are dropped: "YQ" and "YR" are both "a".
attempt('atob "YQ"', () => atob('YQ'));
attempt('atob "YR"', () => atob('YR'));

// Zero bytes at the end are kept.
attempt('atob "AA=="', () => atob('AA=='));
attempt('atob "AAAA"', () => atob('AAAA'));

// Not base64: a length that leaves 1 over, "=" that is not padding, other characters.
for(const text of ['a', 'abcde', 'YQ=', 'YQ===', 'Y=Q=', '====', '=', 'ab*c', 'ab-c', 'ab_c', 'Zm9v\u00A0', 'Zm9v\u3000'])
    attempt('atob ' + show(text), () => atob(text));

attempt('atob(undefined)', () => atob(undefined));
attempt('atob(null)', () => atob(null));
