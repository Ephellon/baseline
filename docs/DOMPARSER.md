# domparser

Windows Script Host has no `DOMParser` or `XMLSerializer`. The `domparser/` folder has them: it reads HTML and XML text, XHTML and SVG included, into a small DOM, the tree of nodes a browser builds from a page, and writes a tree back out as text. It is written in ESX, run through baseline, and uses no COM objects. It follows the WHATWG DOM Standard and HTML Standard and the W3C's DOM Parsing and Serialization, with the simplifications below.

## Using it

- **With `xscript` or `run.js`:** do nothing. A file that uses `DOMParser` or `XMLSerializer` gets them, as it gets the console.
- **Faster start:** compile the folder once with `xscript //C domparser`, and again after updating `baseline.js`. xscript then uses `domparser\dist`.
- **From your own module:** `import "./domparser/domparser.esx.js";` (the path relative to your file). Importing it installs both names on the global object when there are none; the module also exports the two classes.

```js
const page = new DOMParser().parseFromString('<ul><li>one<li>two</ul>', 'text/html');
page.querySelectorAll('li').map((li) => li.textContent);    // ["one", "two"]
page.body.innerHTML;                                        // "<ul><li>one</li><li>two</li></ul>"

const feed = new DOMParser().parseFromString('<feed><item id="1"/></feed>', 'application/xml');
new XMLSerializer().serializeToString(feed);                // "<feed><item id=\"1\"/></feed>"
```

## DOMParser

- **`parseFromString(text, type)`** gives a new document. The type is one of `"text/html"`, `"text/xml"`, `"application/xml"`, `"application/xhtml+xml"` and `"image/svg+xml"`, written exactly so; anything else, `"TEXT/HTML"` included, is a `TypeError`, as in a browser.
- **HTML** always gives a whole document: the `html`, `head` and `body` elements are made when the text leaves them out. Names of HTML elements and attributes are not case-sensitive, and `tagName` and `nodeName` are in capitals (`"P"`). It knows numeric character references and about 200 named ones, among them `&nbsp;`, `&copy;`, `&hellip;` and `&euro;` (the HTML Standard has over 2,000, and one the folder lacks stays as written); void elements (`br`, `img`, `input`, …); the raw text of `script` and `style`, and the text of `textarea` and `title`, whose references are decoded; and the end tags HTML lets a page leave out (`p`, `li`, `dt` and `dd`, `option`, table cells). Scripts never run, so a `noscript` element's content is markup, as in a browser's `DOMParser`.
- **XML** is strict. Names keep their case, namespaces are resolved, and CDATA sections, processing instructions and comments become nodes. It knows the five predefined entities (`&lt;`, `&gt;`, `&amp;`, `&quot;`, `&apos;`) and numeric references, and no others. The XML declaration (`<?xml version="1.0"?>`) is not a node, but the document keeps it for `XMLSerializer`, as browsers do.
- **Malformed XML** is not an error: it gives a document whose root is a `parsererror` element, in the namespace Firefox and Chrome use, holding the message. Firefox does the same; Chrome puts the `parsererror` inside what it parsed instead. `doc.getElementsByTagName("parsererror").length > 0` tells either way.

## Documents and nodes

- **Nodes:** `Document`, `DocumentType`, `DocumentFragment`, `Element`, `Attr`, `Text`, `CDATASection`, `Comment` and `ProcessingInstruction`, with `nodeType`, `nodeName`, `nodeValue`, `textContent`, `parentNode`, `childNodes`, the sibling and child getters, `appendChild`, `insertBefore`, `replaceChild`, `removeChild`, `cloneNode`, `contains`, `getRootNode` and `hasChildNodes`.
- **Documents:** `documentElement`, `doctype`, `head`, `body` and `title` (which can be set), the `create…` methods, `importNode`, `getElementById`, `getElementsByTagName`, `getElementsByTagNameNS`, `getElementsByClassName`, `querySelector` and `querySelectorAll`. An XHTML document has a `head` and `body` too.
- **Elements:** attributes by name and by namespace, `id`, `className`, `children`, `innerHTML` (which can be set) and `outerHTML`, `matches`, `closest`, and the same `getElementsBy…` and `querySelector` methods.
- **Text:** `length`, `substringData`, `appendData`, `insertData`, `deleteData`, `replaceData`, and `Text`'s `splitText`.
- **Moving nodes.** A node put into another document moves into it: its `ownerDocument` changes, and so do an element's `tagName` and whether `getAttribute` ignores case. A misplaced node throws what the DOM Standard says (§4.2.3): a `HierarchyRequestError` for a node put inside itself, a second root element, a document given text, or a doctype after the root, and a `NotFoundError` for a reference node that is not a child.
- **Lists are arrays.** `childNodes`, `children`, `attributes` and what `querySelectorAll` and the `getElementsBy…` methods give are arrays, so `map` and `filter` work on them, and they don't update when the tree changes. In a browser most of them are NodeLists, without `map`: code meant for both writes `Array.from(list)`.
- **Errors** are `Error` objects whose `name` is the DOM's (`error.name === "HierarchyRequestError"`), not `DOMException`s.

## Selectors

`querySelector`, `querySelectorAll`, `matches` and `closest` take a selector list, the selectors separated by commas, built from:

- type selectors (`li`, `*`), and `*|item` for an element in any namespace;
- `#id`, `.class`;
- attribute selectors: `[lang]`, and `=`, `~=`, `|=`, `^=`, `$=` and `*=` with a quoted or bare value;
- the descendant combinator (a space) and the child combinator (`>`).

Sibling combinators (`+`, `~`), pseudo-classes (`:first-child`, `:not(…)`) and pseudo-elements are a `SyntaxError`.

## Writing a tree out

- **`XMLSerializer.serializeToString(node)`** gives the XML of any node, as DOM Parsing and Serialization describes it: a namespace declaration where the element needs one, written before its attributes; an empty element as `<item/>`, and an empty HTML void element as `<br />`; `&`, `<`, `>` and `"` escaped in an attribute's value, with tabs and line breaks as character references, and `&`, `<` and `>` in text.
- **`innerHTML` and `outerHTML`** give HTML in an HTML document: no namespace declarations, no end tag for a void element, the text of `script` and `style` as it is, and U+00A0 as `&nbsp;`. In any other document they give XML.

## Following the standards

The HTML parser builds the tree more simply than the HTML Standard's tree construction (§13.2.6), so a page the standard repairs comes out otherwise:

- **Tables:** text inside a table stays there, where a browser moves it before the table. The parts a page leaves out are added as a browser adds them: a `tbody` around rows, a `tr` around a bare cell, and a `colgroup` around a `col`.
- **Misnested formatting:** `<b><i>x</b>y</i>` leaves `y` outside the `i`, where a browser repeats the `i` around it, and a `b` open at a new paragraph does not continue into it.
- **White space** between the elements of `head` is dropped.
- **`template`** has no content fragment: its children go into the body.

Not here at all: events, `MutationObserver`, shadow trees, `Range`, live collections, CSS and layout, and `DOMException`.

## Speed

Compiled, a 38 KB HTML page of 400 table rows parses in about 1.1 s, and the same rows as XML in 0.85 s; `querySelectorAll` finds the 400 links among their cells in 0.11 s, and `innerHTML` writes the body out in 0.35 s. A script that uses `DOMParser` starts in about 0.8 s with the compiled folder and 1.6 s with the source. Compiling the folder takes about 3 s, and makes the module's 123 KB into 561 KB.

## Tests

`node tests\domparser\run.js [--record] [--compiled] [NAME …]` runs each fixture in `tests/domparser/fixtures/` under Node and under `xscript`, and compares the output with `expected/NAME.txt`. Node has no `DOMParser`, so it loads the folder's module first and runs it natively: the reference for baseline compiling and interpreting it. `--compiled` compiles the folder first, so xscript uses `domparser\dist`; otherwise a `domparser\dist` is set aside for the run.

The expected output was also checked against a browser's own `DOMParser` and `XMLSerializer`: Chrome 152, on 2026-12-29, printed every line the same. The fixtures cover HTML (`html`), XML (`xml`), building and changing trees (`dom`) and selectors (`selectors`), and print text outside ASCII as `\u` escapes.
