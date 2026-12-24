// Unicode property escapes (§22.2.2.9.7-8): General_Category, binary
// properties, Script and Script_Extensions, with their aliases, in atoms,
// classes, v-flag set operations, negated, and case-insensitive.

const sample = 'aZ5_ é Ж 中 ٣ ٫ ₤ 😀 ​́ ǅ';
const matches = (pattern) => (sample.match(pattern) || []).join('|');

log(matches(/\p{Lu}/gu), matches(/\p{Ll}/gu), matches(/\p{Lt}/gu), matches(/\p{L}/gu).length);
log(matches(/\p{Nd}/gu), matches(/\p{N}/gu), matches(/\p{gc=Decimal_Number}/gu), matches(/\p{General_Category=digit}/gu));
log(matches(/\p{Sc}/gu), matches(/\p{Emoji_Presentation}/gu), matches(/\p{Extended_Pictographic}/gu), matches(/\p{Mn}/gu).length, matches(/\p{Cf}/gu).length);
log(matches(/\p{Script=Cyrillic}/gu), matches(/\p{sc=Han}/gu), matches(/\p{scx=Arab}/gu), matches(/\p{Script=Latn}/gu).length);
log(/\p{White_Space}/u.test('　'), /\p{space}/u.test('x'), /\p{ASCII_Hex_Digit}+/u.exec('xx0aFg')[0], /\p{Any}/u.test('\u{10FFFF}'), /\p{Assigned}/u.test('͸'));

// Negated, in classes, and in v-flag set operations.
log(matches(/\P{L}/gu).length, matches(/[\p{Lu}\p{Nd}]/gu), matches(/[^\p{L}\p{N}\s]/gu));
log(matches(/[\p{L}--\p{Script=Latin}]/gv), matches(/[\p{L}&&\p{Lu}]/gv), matches(/[\p{Nd}--[0-9]]/gv));

// Case-insensitive: \p{Lu} with i matches what folds to an uppercase letter.
log(/^\p{Lu}+$/iu.test('abc'), /^\p{Lu}+$/u.test('abc'), /^\P{Ll}$/iu.test('a'));

// Errors: unknown names and values are SyntaxErrors; \p needs u or v.
const errors = [];

for(const source of ['\\p{Letterz}', '\\p{gc=Foo}', '\\p{Lowercase=Yes}', '\\p{sc}', '\\p{ L }'])
    try {
        new RegExp(source, 'u');
        errors.push('none');
    } catch(error) {
        errors.push(error.constructor.name);
    }

log(errors.join(), /\p{L}/.test('p{L}'));
