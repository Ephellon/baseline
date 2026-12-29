// selectors.esx.js
// Finding elements: querySelector and querySelectorAll with type, id, class and
// attribute selectors, the descendant and child combinators and selector lists, and
// matches, closest, getElementsByClassName and getElementsByTagName.

const doc = new DOMParser().parseFromString(`
<main id="m">
  <ul class="list big" data-kind="menu">
    <li class="item first" lang="en-US"><a href="/home" title="Home page">Home</a></li>
    <li class="item"><a href="https://example.com/x.pdf" rel="nofollow external">Doc</a></li>
    <li class="item last" lang="fr"><span><a href="#top">Top</a></span></li>
  </ul>
  <p class="note">A <b>bold</b> note.</p>
  <section><p>Inner <b class="x">text</b></p></section>
</main>`, 'text/html');

const list = (selector, from = doc) => Array.from(from.querySelectorAll(selector)).map((element) => element.tagName + (element.className === '' ? '' : '.' + element.className.split(' ').join('.'))).join(' ');
const first = (selector, from = doc) => {
    const found = from.querySelector(selector);
    return found === null ? 'null' : found.tagName + ':' + found.textContent.trim().slice(0, 12);
};

console.log('-- simple selectors');
console.log(list('li'), '|', list('LI'), '|', list('*').split(' ').length);
console.log(first('#m'), '|', first('.note'), '|', list('.item'), '|', list('.item.last'), '|', list('li.first'));
console.log(first('#missing'), '|', list('.nothing') === '');

console.log('-- attributes');
console.log(list('[lang]'), '|', list('[LANG]'), '|', list('[lang="fr"]'), '|', list("[lang='fr']"), '|', list('[lang=fr]'));
console.log(list('a[rel~="external"]'), '|', list('[lang|="en"]'), '|', list('a[href^="https"]'), '|', list('a[href$=".pdf"]'), '|', list('a[title*="page"]'));
console.log(list('ul[data-kind=menu]'), '|', list('[class~=big]'), '|', list('[rel~=nofollow]'));

console.log('-- combinators');
console.log(list('ul a'), '|', list('li > a'), '|', list('li > span > a'), '|', list('main b'), '|', list('section > b'), '|', list('section b'));
console.log(list('p, li.first, b'), '|', list('b, p'), '|', list('a,a'));

console.log('-- from an element');
const ul = doc.querySelector('ul');
console.log(list('a', ul), '|', list('li', ul), '|', list('main li', ul), '|', first('span a', ul));

console.log('-- matches and closest');
const top = doc.querySelector('a[href="#top"]');
console.log(top.matches('a'), top.matches('li a'), top.matches('ul > a'), top.matches('span > a, p'), top.matches('.item a'));
console.log(top.closest('li').className, top.closest('ul').tagName, top.closest('a') === top, top.closest('section'), top.closest('.list').tagName);

console.log('-- by class and tag name');
const names = (nodes) => Array.from(nodes).map((element) => element.tagName).join(' ');
console.log(names(doc.getElementsByClassName('item')), '|', names(doc.getElementsByClassName('item first')), '|', names(doc.getElementsByClassName(' last  item ')), '|', names(doc.getElementsByClassName('')));
console.log(names(doc.getElementsByTagName('b')), '|', names(ul.getElementsByTagName('A')), '|', doc.getElementsByTagName('*').length, '|', names(doc.body.children));

console.log('-- bad selectors');

checking: for(const selector of ['', 'a >', '[', '#', '..x']) {
    try {
        doc.querySelector(selector);
        console.log(JSON.stringify(selector), 'no error');
    } catch(error) {
        console.log(JSON.stringify(selector), error.name);
    }
} // :checking
