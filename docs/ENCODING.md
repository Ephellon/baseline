# encoding

Windows Script Host has no `TextEncoder` or `TextDecoder`. The `encoding/` folder has them, from the WHATWG Encoding Standard (Living Standard, Last Updated 21 December 2026), §7, written in ESX and run through baseline. They turn text into bytes and bytes back into text: for `btoa`, for `crypto.subtle`, for a file's or a web page's bytes.

## Using it

- **With `xscript` or `run.js`:** do nothing. A file that uses `TextEncoder` or `TextDecoder` gets them, as it gets the console.
- **Faster start:** compile the folder once with `xscript //C encoding`, and again after updating `baseline.js`. xscript then uses `encoding\dist`.
- **From your own module:** `import "./encoding/encoding.esx.js";` (the path relative to your file). Importing it installs both names on the global object when there are none.

```js
const bytes = new TextEncoder().encode("café");          // Uint8Array [99, 97, 102, 195, 169]
const text  = new TextDecoder().decode(bytes);                // "café"
const latin = new TextDecoder("latin1").decode(new Uint8Array([0x80]));   // "€", as windows-1252 has it
```

## TextEncoder

- **`encode(text)`** gives a new `Uint8Array` of the text's UTF-8. A lone surrogate, half of a pair with no other half, becomes U+FFFD, as Web IDL's USVString conversion says. Any value is made a string first: `encode(null)` encodes `"null"`, and `encode()` gives an empty array.
- **`encodeInto(text, array)`** writes as much of the text's UTF-8 as fits into a `Uint8Array`, from its start, whole characters only, and returns `{ read, written }`: the text's code units it encoded, and the bytes it wrote. Any other kind of array is a `TypeError`.
- **`encoding`** is always `"utf-8"`.

## TextDecoder

- **`new TextDecoder(label, { fatal, ignoreBOM })`:** the label names the encoding, `"utf-8"` when left out. Case and whitespace around it do not matter. A label the standard does not know is a `RangeError`; so is one this folder does not decode (below).
- **`decode(bytes, { stream })`** decodes an `ArrayBuffer`, a typed array or a `DataView`; anything else is a `TypeError`. A byte that cannot start or continue a character becomes U+FFFD, or, with `fatal`, throws a `TypeError`, after which the decoder starts afresh. With `stream`, a character cut off at the end waits for the next call's bytes; the last call, without `stream` (or with no bytes at all), ends the stream, and a character still unfinished then is an error.
- **Byte order marks:** a UTF-8 or UTF-16 text that starts with U+FEFF loses it, unless `ignoreBOM`. One anywhere else stays.
- **`encoding`, `fatal`, `ignoreBOM`** say what the decoder was made with; `encoding` is the encoding's name in lower case, so `new TextDecoder("latin1").encoding` is `"windows-1252"`.

### The encodings

| Encoding | Labels (some of them) |
|---|---|
| UTF-8 | `utf-8`, `utf8`, `unicode-1-1-utf-8` |
| UTF-16LE | `utf-16le`, `utf-16`, `ucs-2`, `unicode` |
| UTF-16BE | `utf-16be`, `unicodefffe` |
| windows-1252 | `windows-1252`, `latin1`, `iso-8859-1`, `ascii`, `us-ascii`, `cp1252` |
| x-user-defined | `x-user-defined` |

The standard's other encodings (the other single-byte ones, such as ISO-8859-2 and KOI8-R, and the Chinese, Japanese and Korean ones) are not here: their tables would make the folder many times larger. Their labels are a `RangeError`, where a browser or Node decodes them. The labels `latin1` and `ascii` mean windows-1252, as the standard says, so bytes 0x80 to 0x9F give characters such as € and smart quotes, not control characters.

## Speed

Compiled, encoding 18000 characters (23000 bytes of UTF-8) takes about 0.25 s, and decoding them again about 0.15 s. Bytes are read out of a typed array through its `toHex()`, about twice as fast as reading each element.

## Following the standard

- **Not here:** `TextDecoderStream` and `TextEncoderStream` (§7.5, §7.6), which need `TransformStream`.
- **Attributes (D27):** baseline does not enforce `writable` or `configurable`.
- **For other modules:** `utf8Encode(text)` and `utf8Decode(bytes)`, exported beside the two classes, are the standard's "UTF-8 encode" and "UTF-8 decode" hooks for other standards (§6), over arrays of byte values: what a string's bytes are after the USVString conversion, and the text of some bytes with a leading byte order mark dropped. The `fetch` folder uses them, so it needs this folder beside it.

## Tests

`node tests\encoding\run.js [--record] [--compiled] [NAME …]` runs each fixture in `tests/encoding/fixtures/` under Node, whose own `TextEncoder` and `TextDecoder` are the reference, and under `xscript`, and compares the output with `expected/NAME.txt`. `--compiled` compiles the folder first, so xscript uses `encoding\dist`; otherwise an `encoding\dist` is set aside for the run. The fixtures print each string as its code units in hex, so the output stays ASCII.
