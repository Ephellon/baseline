// dom.esx.js
// Building and changing documents: creating nodes, attributes, moving, inserting,
// replacing and removing children, fragments, clones, text and the CharacterData
// methods, importNode, and the DOM errors each misuse throws.

const show = (value) => String(value).replace(/[^ -~]/g, (ch, $$, $_) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
const html = new DOMParser().parseFromString('<div id="root"></div>', 'text/html');
const xml = new DOMParser().parseFromString('<root/>', 'application/xml');
const root = html.getElementById('root');
const names = (nodes) => Array.from(nodes).map((node) => node.nodeName + (node.nodeType === 3 ? ':' + node.data : '')).join(' ');

/*
 * attempt
 * Runs a misuse and prints the name of what it throws.
 */
function attempt(label, action) {
    try {
        action();
        console.log(label, 'no error');
    } catch(error) {
        console.log(label, error.name);
    }
}

console.log('-- attributes');
const a = html.createElement('A');
a.setAttribute('HREF', '/x');
a.setAttribute('data-n', 1);
a.id = 'link';
a.className = 'one two';
console.log(a.tagName, a.getAttribute('href'), typeof a.getAttribute('data-n'), a.getAttributeNames().join(','), a.id, a.className);
a.removeAttribute('Data-N');
console.log(a.hasAttribute('data-n'), a.attributes.length, a.getAttribute('missing'));
a.setAttribute('href', '/y');
console.log(a.getAttribute('href'), a.attributes.length, a.attributes[0].name, a.attributes[0].value);

const colon = html.createElement('b');
colon.setAttribute('x:y', 'v');
console.log(colon.attributes[0].prefix, colon.attributes[0].localName, colon.attributes[0].namespaceURI, colon.getAttributeNS(null, 'x:y'), colon.outerHTML);

console.log('-- children');
const one = html.createElement('p');
const two = html.createElement('p');
const three = html.createElement('span');

console.log(root.appendChild(one) === one, root.appendChild(two) === two, root.insertBefore(three, two) === three);
console.log(names(root.childNodes), root.childElementCount, root.children.length);
console.log(one.nextSibling === three, three.previousSibling === one, two.nextSibling, one.previousSibling, root.firstChild === one, root.lastChild === two);
console.log(root.firstElementChild === one, root.lastElementChild === two, three.nextElementSibling === two, three.previousElementSibling === one);
root.insertBefore(html.createTextNode('t'), null);
console.log(names(root.childNodes), root.childElementCount);
console.log(root.replaceChild(html.createElement('b'), three) === three, three.parentNode, names(root.childNodes));
console.log(root.removeChild(one) === one, one.parentNode, names(root.childNodes));
root.appendChild(two);
console.log(names(root.childNodes), two.parentNode === root);

console.log('-- fragments');
const fragment = html.createDocumentFragment();
fragment.appendChild(html.createElement('i'));
fragment.appendChild(html.createTextNode('x'));
console.log(fragment.nodeName, fragment.nodeType, fragment.childNodes.length);
root.appendChild(fragment);
console.log(fragment.childNodes.length, names(root.childNodes));

console.log('-- clones');
const original = html.createElement('section');
original.setAttribute('k', 'v');
original.appendChild(html.createElement('h1')).appendChild(html.createTextNode('title'));
const shallow = original.cloneNode(false);
const deep = original.cloneNode(true);
console.log(shallow.childNodes.length, shallow.getAttribute('k'), deep.childNodes.length, deep.textContent, deep.firstChild === original.firstChild);
deep.setAttribute('k', 'changed');
console.log(original.getAttribute('k'), deep.ownerDocument === html, deep.parentNode);

console.log('-- contains and roots');
root.appendChild(original);
console.log(root.contains(original.firstChild), original.contains(root), root.contains(root), root.contains(null));
console.log(original.firstChild.getRootNode() === html, shallow.getRootNode() === shallow, root.hasChildNodes(), shallow.hasChildNodes());
console.log(html.contains(original), original.ownerDocument === html, html.ownerDocument);

console.log('-- text');
const text = html.createTextNode('Hello, world');
console.log(text.nodeName, text.nodeValue, text.length, text.substringData(7, 5));
text.appendData('!');
text.insertData(0, '>> ');
text.deleteData(3, 7);
text.replaceData(0, 2, '<<');
console.log(show(text.data), text.length);
const box = html.createElement('p');
box.appendChild(text);
const rest = text.splitText(4);
console.log(show(text.data), show(rest.data), box.childNodes.length, text.nextSibling === rest);
text.nodeValue = 'set';
console.log(text.data, box.textContent);
const comment = html.createComment('note');
console.log(comment.nodeName, comment.nodeValue, comment.data, comment.length);
console.log(root.nodeValue, html.textContent, html.nodeValue);

console.log('-- textContent');
box.textContent = '';
console.log(box.childNodes.length);
box.textContent = 'a<b>';
console.log(box.childNodes.length, box.firstChild.nodeType, box.firstChild.data);

console.log('-- other documents');
const outside = xml.createElement('Item');
console.log(outside.tagName, outside.namespaceURI, outside.ownerDocument === xml);
const imported = html.importNode(outside, true);
console.log(imported.tagName, imported.ownerDocument === html, outside.ownerDocument === xml);
const pi = xml.createProcessingInstruction('target', 'data');
console.log(pi.nodeName, pi.target, pi.data, pi.nodeType);
const cdata = xml.createCDATASection('x');
console.log(cdata.nodeName, cdata.data, cdata.nodeType);
xml.documentElement.appendChild(html.createElement('moved'));
console.log(xml.documentElement.firstChild.ownerDocument === xml, xml.documentElement.firstChild.tagName);

console.log('-- errors');
attempt('child into itself', () => root.appendChild(root));
attempt('ancestor into a child', () => original.appendChild(root));
attempt('remove a stranger', () => root.removeChild(html.createElement('x')));
attempt('insert before a stranger', () => root.insertBefore(html.createElement('x'), html.createElement('y')));
attempt('replace a stranger', () => root.replaceChild(html.createElement('x'), html.createElement('y')));
attempt('element named 1a', () => html.createElement('1a'));
attempt('element named a b', () => html.createElement('a b'));
attempt('attribute named a b', () => root.setAttribute('a b', 'x'));
attempt('prefix without namespace', () => html.createElementNS(null, 'a:b'));
attempt('xmlns prefix elsewhere', () => html.createElementNS('urn:x', 'xmlns:b'));
attempt('CDATA in HTML', () => html.createCDATASection('x'));
attempt('split past the end', () => html.createTextNode('ab').splitText(5));
attempt('substring past the end', () => html.createTextNode('ab').substringData(5, 1));
attempt('a document as a child', () => root.appendChild(xml));
attempt('text into a document', () => xml.appendChild(xml.createTextNode('x')));
attempt('a second root', () => xml.appendChild(xml.createElement('second')));
