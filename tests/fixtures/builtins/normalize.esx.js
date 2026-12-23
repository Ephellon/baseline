// String.prototype.normalize (§22.1.3.15): the four forms of UAX #15.

const points = (text) => [...text].map((each) => each.codePointAt(0).toString(16)).join(' ');
const forms = ['NFC', 'NFD', 'NFKC', 'NFKD'];
const samples = [
    'café', 'café', 'ẛ̣', 'Å', 'Ω', 'ﬁ', '⁵', 'Ḍ̇', 'ậ', 'ậ'
    , '가각', '각', '가', '욱', '𝅗𝅥', '̈́', 'ཱི', 'Ą̊', 'ȩ́'
    , 'ୋ', 'େ̀ା', '㈀', 'ﷺ', 'plain ascii', ' x', '', '́a', 'á́'
];

for(const sample of samples)
    log(points(sample) || '(empty)', forms.map((form) => points(sample.normalize(form))).join(' | '));

// The default form is NFC, and only the four names are accepted.
log('Å'.normalize() === 'Å', 'Å'.normalize(undefined) === 'Å');

for(const form of ['nfc', 'NFX', '', null])
    try {
        'x'.normalize(form);
        log(form, 'none');
    } catch(error) {
        log(form, error.constructor.name);
    }

// Lone surrogates pass through, and the receiver must be coercible.
log(points('a\ud800́'.normalize('NFC')), points('\udc00é'.normalize()));

try {
    String.prototype.normalize.call(null);
} catch(error) {
    log(error.constructor.name);
}

log(String.prototype.normalize.call(1234), typeof String.prototype.normalize, String.prototype.normalize.length);
