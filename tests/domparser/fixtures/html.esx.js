// html.esx.js
// DOMParser on text/html: the html, head and body a document gets, the doctype and
// title, the case of names, entities, void, raw-text and RCDATA elements, implied end
// tags, the parts of a table a page leaves out, and innerHTML and outerHTML. Text
// outside ASCII prints as \u escapes.

const show = (value) => String(value).replace(/[^ -~]/g, (ch, $$, $_) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
const parse = (text) => new DOMParser().parseFromString(text, 'text/html');

/*
 * tree
 * Prints a node and everything under it, one node a line.
 */
function tree(node, depth = 0) {
    let line = '  '.repeat(depth) + node.nodeName;

    if(node.nodeType === 1)
        line += Array.from(node.attributes).map((attribute) => ' ' + attribute.name + '="' + show(attribute.value) + '"').join('');
    else if(node.nodeType === 3 || node.nodeType === 8)
        line += ' "' + show(node.data) + '"';
    else if(node.nodeType === 10)
        line += ' ' + node.name;

    console.log(line);

    children: for(const child of Array.from(node.childNodes))
        tree(child, depth + 1);
}

console.log('-- a fragment gets html, head and body');
tree(parse('<p>Hello'));

console.log('-- a whole document');
const page = parse('<!DOCTYPE html><html lang="en"><head><title>A &amp; B</title><meta charset="utf-8"></head><body><P CLASS="Big" ID="top">x</P></body></html>');
const top = page.getElementById('top');

console.log(page.doctype.name, page.title, page.documentElement.getAttribute('lang'), page.head.childNodes.length);
console.log(top.tagName, top.nodeName, top.localName, top.namespaceURI);
console.log(top.getAttribute('class'), top.getAttribute('CLASS'), top.className, top.id, top.hasAttribute('Id'));
console.log(page.documentElement.nodeName, page.body.nodeName, page.nodeName, page.nodeType);

console.log('-- entities');
console.log(show(parse('<p>&lt;&gt;&amp;&quot;&apos;&#65;&#x42;&#X43;&copy;&nbsp;&hellip;&euro;</p>').body.textContent));
console.log(show(parse('<p title="a &amp; b &lt; c">t</p>').body.firstChild.getAttribute('title')));

console.log('-- void elements');
tree(parse('<p>a<br>b<img src=x.png alt="">c<hr/>d<input disabled>').body);

const input = parse('<input disabled type=checkbox>').body.firstChild;
console.log(input.getAttribute('disabled') === '', input.hasAttribute('disabled'), input.getAttribute('type'), input.getAttributeNames().join(','));

console.log('-- raw text and RCDATA');
const scripted = parse('<script>if(a < b && c > d) x = "</p>";</script><style>p > b { color: red }</style><textarea>&lt;b&gt; &amp;</textarea><title>x &lt; y</title>');

console.log(show(scripted.querySelector('script').textContent));
console.log(show(scripted.querySelector('style').textContent));
console.log(show(scripted.querySelector('textarea').textContent));
console.log(show(scripted.title), scripted.head.childNodes.length, scripted.body.childNodes.length);

console.log('-- a line break after pre, and noscript');
tree(parse('<noscript><i>head</i></noscript><pre>\nfirst\n</pre><listing>\nl</listing><textarea>\nt</textarea><noscript><b>x</b></noscript>'));

console.log('-- implied end tags');
tree(parse('<ul><li>one<li>two</ul><p>a<p>b<div>c</div><dl><dt>t<dd>d</dl>').body);

console.log('-- attributes');
const attributes = parse('<p a=1 a=2 b=\'two words\' c="x&quot;y" D=4>t</p>').body.firstChild;
console.log(attributes.getAttributeNames().join(','), attributes.getAttribute('a'), attributes.getAttribute('b'), show(attributes.getAttribute('c')), attributes.getAttribute('d'));

const foreign = parse('<div xml:lang="de" xlink:href="h"></div><svg VIEWBOX="0 0 1 1" FOO="1" xlink:href="#a" xml:lang="it" xlink:bogus="b"><RECT/><foreignObject><P DATA-X="1"></P></foreignObject></svg><math DefinitionUrl="u" XMLNS:XLINK="l"><MI>x</MI></math>').body;
const spelled = (attribute) => attribute.name + (attribute.namespaceURI === null ? '' : '=' + attribute.prefix + ':' + attribute.localName);

foreign: for(const element of Array.from(foreign.querySelectorAll('*')))
    console.log([element.localName].concat(Array.from(element.attributes).map(spelled)).join(' '));

console.log('-- comments');
tree(parse('<p>x<!-- inside --></p>'));

console.log('-- innerHTML and outerHTML');
const written = parse('<div id="w" title="say &quot;hi&quot; &amp; go">a &lt; b &amp; c &gt; d&nbsp;e<br><span class="s">f</span><!--c--></div>');
const w = written.getElementById('w');

console.log(show(w.outerHTML));
console.log(show(w.innerHTML));
console.log(show(written.body.innerHTML === w.outerHTML));

const script = parse('<div><script>a < b && "c"</script></div>').body.firstChild;
console.log(show(script.innerHTML));

w.innerHTML = '<b>bold</b> and <i>italic<br></i>';
tree(w);
console.log(show(w.outerHTML));

w.innerHTML = '';
console.log(w.childNodes.length, show(w.outerHTML));

w.setAttribute('data-x', '<a> & "b"' + String.fromCharCode(0xA0) + '\t\n');
w.appendChild(written.createTextNode('"quoted" \'single\''));
console.log(show(w.outerHTML));

console.log('-- textContent');
const text = parse('<div><p>one</p><p>two <b>three</b></p></div>').body.firstChild;
console.log(text.textContent, text.childNodes.length);
text.textContent = 'plain <b>';
console.log(text.childNodes.length, text.firstChild.nodeName, show(text.innerHTML));

console.log('-- the parts of a table a page leaves out');
const tables = [
    '<table id="t"><tr><td>a</td></tr></table>'
    , '<table><td>x<td>y</table>'
    , '<table><thead><tr><th>h</th></tr></thead><tr><td>b</td></tr></table>'
    , '<table><col><col><tr><td>c</td></tr></table>'
    , '<table><caption>c</caption><tr><td>d</td></tr></table>'
    , '<table><tbody><tr><td>e</td></tr></tbody></table>'
    , '<table><colgroup><col></colgroup><tr><td>f</td></tr></table>'
];

tables: for(const html of tables)
    console.log(parse(html).body.innerHTML);

console.log(parse(tables[0]).querySelectorAll('#t > tbody > tr > td').length, parse(tables[0]).querySelectorAll('#t > tr').length);
