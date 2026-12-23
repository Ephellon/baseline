// Corpus §13: rest parameters.
function sum(first, ...rest) {
    return rest.reduce((acc, v) => acc + v, first);
}

function tag2(strings, ...vals) {
    return strings.raw.join('') + vals.join('');
}

const spreadLen = (...args) => args.length;

log(sum(1), sum(1, 2, 3), spreadLen(), spreadLen(1, 2, 3));
log(tag2`a${1}b${2}c`);

function restIsArray(...r) {
    return Array.isArray(r);
}

log(restIsArray(1));
