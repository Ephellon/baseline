// xml.esx.js
// DOMParser on the XML types: elements and their case, namespaces, CDATA sections,
// processing instructions, comments and entities, XMLSerializer's output, SVG and
// XHTML, and the parsererror document a malformed text gives.

const show = (value) => String(value).replace(/[^ -~]/g, (ch, $$, $_) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
const parse = (text, type = 'application/xml') => new DOMParser().parseFromString(text, type);
const serialize = (node) => new XMLSerializer().serializeToString(node);

/*
 * tree
 * Prints a node and everything under it, one node a line.
 */
function tree(node, depth = 0) {
    let line = '  '.repeat(depth) + node.nodeName;

    if(node.nodeType === 1)
        line += (node.namespaceURI === null ? '' : ' {' + node.namespaceURI + '}') + Array.from(node.attributes).map((attribute) => ' ' + attribute.name + '="' + show(attribute.value) + '"').join('');
    else if(false
        || node.nodeType === 3
        || node.nodeType === 4
        || node.nodeType === 8
    )
        line += ' "' + show(node.data) + '"';
    else if(node.nodeType === 7)
        line += ' ' + node.target + ' "' + show(node.data) + '"';

    console.log(line);

    children: for(const child of Array.from(node.childNodes))
        tree(child, depth + 1);
}

console.log('-- elements keep their case');
const plain = parse('<Root a="1"><Child>text</Child><empty/>\n  <x:y xmlns:x="urn:x"/></Root>');
tree(plain);
console.log(plain.documentElement.tagName, plain.documentElement.localName, plain.documentElement.namespaceURI, plain.childNodes.length);
console.log(plain.getElementsByTagName('child').length, plain.getElementsByTagName('Child').length);

console.log('-- namespaces');
const spaced = parse('<r xmlns="urn:d" xmlns:a="urn:a"><a:item a:n="1" m="2">x</a:item><plain/><other xmlns=""/></r>');
const item = spaced.documentElement.firstChild;

tree(spaced);
console.log(item.prefix, item.localName, item.namespaceURI, item.tagName);
console.log(item.getAttributeNS('urn:a', 'n'), item.getAttributeNS(null, 'm'), item.getAttribute('a:n'), item.attributes[0].namespaceURI, item.attributes[1].namespaceURI);
console.log(spaced.getElementsByTagNameNS('urn:a', 'item').length, spaced.getElementsByTagNameNS('urn:d', '*').length, spaced.getElementsByTagNameNS('*', 'other').length);
console.log(spaced.documentElement.attributes[0].namespaceURI, spaced.documentElement.attributes[1].namespaceURI, spaced.querySelectorAll('item').length, spaced.querySelectorAll('ITEM').length, spaced.querySelector('r > :first-child').tagName);

console.log('-- CDATA, processing instructions, comments');
const mixed = parse('<?xml version="1.0" encoding="utf-8"?><?style href="a.css"?><!-- top --><doc><![CDATA[<raw> & ]]>after<?pi some data?><!-- in --></doc>');
tree(mixed);
console.log(mixed.childNodes.length, mixed.documentElement.textContent);

console.log('-- entities');
console.log(show(parse('<t a="&lt;&amp;&quot;&apos;&gt;">&lt;&gt;&amp;&apos;&quot;&#65;&#x42;&#x20AC;</t>').documentElement.textContent));
console.log(show(parse('<t a="&lt;&amp;&quot;&apos;&gt;"/>').documentElement.getAttribute('a')));

console.log('-- XMLSerializer');
console.log(show(serialize(plain)));
console.log(show(serialize(spaced)));
console.log(show(serialize(mixed)));
console.log(show(serialize(parse('<t a="&lt;x&gt; &amp; &quot;q&quot;">1 &lt; 2 &amp;&amp; 3 &gt; 2</t>'))));

const made = plain.createElementNS('urn:m', 'm:made');
made.setAttribute('k', 'v');
made.appendChild(plain.createTextNode('t'));
made.appendChild(plain.createElementNS('urn:m', 'm:inner'));
made.appendChild(plain.createElementNS(null, 'bare'));
console.log(show(serialize(made)));

made.setAttribute('w', 'tab\there\nline\rreturn <>&"\'');
made.setAttributeNS('urn:q', 'q:extra', '1');
made.appendChild(plain.createTextNode('a > b \' "'));
console.log(show(serialize(made)));
console.log(show(item.outerHTML), '|', show(spaced.documentElement.innerHTML));

const clash = plain.createElementNS('urn:e', 'e');
clash.setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:q', 'urn:other');
clash.setAttributeNS('urn:q', 'q:one', '1');
clash.setAttributeNS('urn:q', 'q:two', '2');
console.log(show(serialize(clash)));

const page = new DOMParser().parseFromString('<p>x<br><img src="i"></p>', 'text/html');
console.log(show(serialize(page.body.firstChild)), show(serialize(page.createElement('br'))));

console.log('-- SVG');
const svg = parse('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"><circle r="4"/><use xlink:href="#c"/></svg>', 'image/svg+xml');
tree(svg);
console.log(svg.documentElement.getAttribute('viewBox'), svg.documentElement.firstChild.tagName, svg.querySelector('use').getAttributeNS('http://www.w3.org/1999/xlink', 'href'));
console.log(show(serialize(svg)));

console.log('-- XHTML');
const xhtml = parse('<html xmlns="http://www.w3.org/1999/xhtml"><body><P class="a">x<br/></P></body></html>', 'application/xhtml+xml');
tree(xhtml);
console.log(xhtml.documentElement.tagName, xhtml.body === null ? 'no body' : xhtml.body.nodeName);

console.log('-- malformed text');
const broken = [
    '<a><b></a>',
    '<a>',
    '<a/><b/>',
    '<a>&nbsp;</a>',
    '<a b=1/>',
    '<a b="1" b="2"/>',
    '',
    'text only',
    '<a/><!DOCTYPE a>',
    '<!DOCTYPE a><!DOCTYPE b><a/>'
];

checking: for(const text of broken) {
    const doc = parse(text);
    console.log(JSON.stringify(text), doc.getElementsByTagName('parsererror').length > 0 ? 'parsererror' : 'parsed');
} // :checking

console.log('-- types');

typing: for(const type of ['text/xml', 'application/xml', 'image/svg+xml', 'application/xhtml+xml', 'text/html', 'text/plain', 'TEXT/HTML']) {
    try {
        const doc = parse('<r/>', type);
        console.log(type, doc.documentElement.nodeName);
    } catch(error) {
        console.log(type, error.name);
    }
} // :typing
