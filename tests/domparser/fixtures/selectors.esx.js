// selectors.esx.js
// Finding elements: querySelector and querySelectorAll with type, id, class and
// attribute selectors, the four combinators, pseudo-classes and selector lists, and
// matches, closest, getElementsByClassName and getElementsByTagName. The last
// section is where a browser reads a selector differently.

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

console.log('-- sibling combinators');
console.log(list('li + li'), '|', list('li.first ~ li'), '|', list('ul + p'), '|', list('ul ~ *'), '|', list('p + section > p'), '|', list('li + li > a'));

console.log('-- structural pseudo-classes');
console.log(list('li:first-child'), '|', list('li:last-child'), '|', list('a:only-child'), '|', list('li:nth-child(2)'), '|', list('li:NTH-CHILD(odd)'), '|', list('li:nth-last-child(1)'));
console.log(list('main > :first-of-type'), '|', list('main > :last-of-type'), '|', list('section p:only-of-type'), '|', list(':nth-child(2 of .item)'), '|', list(':nth-child(-n + 2 of li)'), '|', list('b:empty'), '|', doc.querySelector(':root').tagName);

console.log('-- :not, :is, :where and :has');
console.log(list('li:not(.first)'), '|', list('li:not(.first, .last)'), '|', list(':is(ul, section) > :is(li, p)'), '|', list(':where(.note, section) b'), '|', list(':is(p, :unknown-thing)'));
console.log(list('li:has(> a)'), '|', list('li:has(span a)'), '|', list('ul:has(+ p)'), '|', list('li:has(~ .last)'), '|', list('section:has(b.x)'), '|', list('main > :not(:has(a))'));

console.log('-- :scope');
console.log(list(':scope > li', ul), '|', list(':scope', ul) === '', '|', doc.querySelector(':scope').tagName, '|', top.matches(':scope'), top.matches('li :scope'));

console.log('-- attribute values in any case');
console.log(list('[lang=FR]'), '|', list('[title*=PAGE]') === '', '|', list('[title*=PAGE i]'), '|', list('a[href$=".PDF" i]'), '|', list('[rel~=NOFOLLOW]'));

console.log('-- forms, links and languages');
const form = new DOMParser().parseFromString(`
<form>
  <fieldset id="set" disabled>
    <legend><input id="in-legend"></legend>
    <input id="in-set" required>
  </fieldset>
  <input type="checkbox" id="box" checked>
  <input type="radio" name="size" id="small" checked>
  <input type="radio" name="size" id="large" checked>
  <select id="pick"><option id="first">a</option><option id="second" disabled>b</option></select>
  <select id="many" multiple><option id="third">c</option></select>
  <a href="/next" id="next">next</a><a id="anchor">no link</a>
  <p id="para" lang="en-GB"><span id="british">colour</span></p>
  <my-widget id="widget"></my-widget>
</form>`, 'text/html');
const ids = (selector) => Array.from(form.querySelectorAll(selector)).map((element) => element.id).join(' ');
console.log(ids(':checked'), '|', ids(':disabled'), '|', ids('input:enabled'), '|', ids(':required'), '|', ids('input:optional'));
console.log(ids(':link'), '|', ids(':any-link'), '|', ids(':lang(en)'), '|', ids(':lang(EN-gb)'), '|', ids(':not(:defined)'), '|', ids(':hover, :focus, :visited') === '');

console.log('-- bad selectors');

checking: for(const selector of ['', 'a >', '[', '#', '..x', 'a,', '+ a', 'a ~', 'a ~ ~ b', ':not()', ':has()', ':has(:has(a))', ':nth-child(2n+)', ':nth-of-type(1 of a)', ':lang(en, fr)', ':first-child()', ':unknown-thing', '[a=b x]', ':is()']) {
    try {
        doc.querySelector(selector);
        console.log(JSON.stringify(selector), 'no error');
    } catch(error) {
        console.log(JSON.stringify(selector), error.name);
    }
} // :checking

console.log('-- what a browser reads differently');

// A browser accepts a pseudo-element (and matches nothing with it) and knows
// :read-only; Chrome 152 has no s flag yet, where Selectors 4 does.
differing: for(const selector of ['p::first-line', ':read-only', '[lang=FR s]', '[lang=fr s]']) {
    try {
        console.log(JSON.stringify(selector), list(selector) || '(none)');
    } catch(error) {
        console.log(JSON.stringify(selector), error.name);
    }
} // :differing
