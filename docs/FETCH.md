# fetch

Windows Script Host has no `fetch`. The `fetch/` folder is one: the `fetch()` method of the WHATWG Fetch Living Standard, with its `Headers`, `Request` and `Response` classes and the `ReadableStream` a body is, written in ESX and run through baseline. It reads files beside your script, web pages and `data:` URLs, and it never blocks: timers and other fetches run while an answer is on its way.

## Using it

- **With `xscript` or `run.js`:** do nothing. A file that uses `fetch`, `Headers`, `Request`, `Response` or `ReadableStream` gets them, as it gets the console.
- **It needs the `encoding` folder beside it,** whose UTF-8 encoder and decoder it uses ([ENCODING.md](ENCODING.md)); loading `fetch` installs `TextEncoder` and `TextDecoder` too.
- **Faster start:** compile the folder once with `xscript //C fetch`, and again after updating `baseline.js`. That compiles the `encoding` module it imports too, and xscript then uses `fetch\dist` and `encoding\dist`.
- **From your own module:** `import "./fetch/fetch.esx.js";` (the path relative to your file). Importing it installs each of the five names on the global object when there is none.

```js
const settings = await (await fetch("./settings.json")).json();

const page = await fetch("https://example.com/");

console.log(page.status, page.headers.get("content-type"));
console.log((await page.text()).length);
```

## What it fetches

| Written as | Fetches |
|---|---|
| `./data.json`, `../shared/data.json` | a file, from the folder of the script you ran, as a page's relative links go from the page |
| `/data/list.txt` | a file, from the root of that script's drive |
| `C:\games\data.json`, `\\server\share\data.json` | a file, by its full path |
| `file:///C:/games/data.json` | a file, by its URL |
| `http://…`, `https://…` | a web address, through WinHttp |
| `data:text/plain,hello` | the text or bytes in the URL itself |

- **A bare name is refused:** `fetch("data.json")` rejects with `TypeError: Failed to parse URL from data.json; a file beside the program is written "./data.json"`. A name with no `./` could be taken for a web address, so, as with `import`, a file beside yours starts with `./`.
- **"The script you ran"** is the file given to `xscript` or `run.js`, or under plain `cscript` the script itself. A module elsewhere that calls `fetch("./x")` still reads from that folder, not its own, as a module in a page does; use `import.meta.url` for a file beside the module.
- **A file's response** has status 200, `Content-Length`, and a `Content-Type` from its extension (`json`, `txt`, `html`, `css`, `js`, `svg`, `png`, `jpg`, … and `application/octet-stream` for others). A query or fragment is kept in the URL but not in the file's name: `./data.json?v=2` reads `data.json`. Only `GET` and `HEAD` read a file.
- **Failures** reject with `TypeError: fetch failed`, whose `cause` says what went wrong: `no file C:\…\missing.json`, `C:\…\assets is a folder`, the network's own message, and so on. A status like 404 is not a failure: the response comes back, with `ok` false.

## Reading a response

`text()`, `json()`, `arrayBuffer()` and `bytes()` each return a promise of the whole body, read once: a second read rejects with a `TypeError`, unless you `clone()` the response first. `body` is the same bytes as a `ReadableStream`, for `for await (const chunk of response.body)` or `getReader()`. Text is decoded as UTF-8, with a byte order mark dropped and each byte that is not UTF-8 shown as U+FFFD.

`text()` and `json()` are the fast way: a body is kept as a string of hex digits, and turned into text by Windows' own UTF-8 decoder, in milliseconds per megabyte. `bytes()`, `arrayBuffer()` and `body` make a `Uint8Array`, which baseline's typed arrays fill slowly: a few seconds for a large file.

## Files

| File | Holds |
|---|---|
| `fetch/fetch.esx.js` | `fetch(input, init)`, `Headers`, `Request`, `Response`, `parseLocation(input)`; installs them, and `ReadableStream`, on the global object where there are none |
| `fetch/streams.esx.js` | `ReadableStream`, `ReadableStreamDefaultReader`, and what fetch needs of them: `teeStream`, `readAll`, `disturbed`, `closedStream` |

## Following the standard

The algorithms are followed about three calls deep from `fetch()`, and each function names the one it implements: constructing requests and responses, the header list (validating, sorting and combining, Set-Cookie), extracting, consuming and cloning bodies, the data: URL processor, and each scheme's fetch. Below that, the host does the work.

- **Headers:** the forbidden request and response header names are not enforced, as in Node: a script is not a page, with a user to protect. A response's headers from `fetch()`, `Response.error()` and `Response.redirect()` cannot change, as the standard says.
- **Requests:** every `RequestInit` member is checked and kept, and the constructor throws where the standard does (a body on `GET`, `CONNECT`, a URL with a user name, `navigate` mode, …). `mode`, `credentials`, `cache`, `referrer`, `integrity`, `keepalive` and `priority` change nothing: there are no origins, cookies or caches. `signal` takes any object with `aborted`, `reason` and `addEventListener` (this folder has no `AbortController`); an aborted signal rejects the fetch, and aborting stops a web request.
- **Redirects:** WinHttp follows them for `redirect: "follow"`, and `response.redirected` and `url` show where it ended. `"error"` turns a redirect into a network error, and `"manual"` gives an opaque-redirect response (type `opaqueredirect`, status 0), as the standard and browsers do; Node gives the redirect itself there.
- **Bodies:** a string, an `ArrayBuffer`, a typed array or `DataView`, or a `ReadableStream` of `Uint8Array` chunks (with `duplex: "half"`, as the standard asks). There is no `Blob`, `FormData` or `URLSearchParams` here, so `blob()` and `formData()` reject.
- **Web requests:** every few milliseconds the event loop asks WinHttp whether the answer has come, so a request never stops the script. A request without `Accept` sends `Accept: */*`. WinHttp adds its own `User-Agent`.
- **Streams:** default readers, a count of chunks as the only queuing strategy, `tee()`, `cancel()` and async iteration. Byte streams, BYOB readers, `pipeTo` / `pipeThrough`, and writable and transform streams are left out.
- **URLs:** http and https URLs are tidied as the URL standard does (lower-case scheme and host, no default port, `/` for an empty path, `.` and `..` applied, unsafe characters escaped), but there is no `URL` class, and host names are not converted with IDNA.

## Tests

`node tests\fetch\run.js [--record] [--compiled] [NAME …]` runs each fixture in `tests/fetch/fixtures/` under Node, whose own `fetch` is the reference, and under `xscript`, and compares the output with `expected/NAME.txt`. A small HTTP server on `127.0.0.1:47913` answers both. `--compiled` compiles the folder first, so xscript uses `fetch\dist`; otherwise a `fetch\dist` is set aside for the run. Where xscript must differ, its run has its own `expected/NAME.wsh.txt`: so far only the `manual` redirect. `files.esx.js` reads files, which Node's `fetch` refuses, so it runs under xscript only.
