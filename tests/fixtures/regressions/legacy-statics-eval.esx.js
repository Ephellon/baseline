// A program that reads the legacy RegExp statics only through code it builds at
// run time still finds its own matches there: naming eval or Function turns the
// statics' copy on before the program runs.
/(\d+)-(\w)/.exec('id 42-x');
log((0, eval)('RegExp.$1 + "|" + RegExp.$2 + "|" + RegExp.lastMatch'));

'a1b22'.replace(/\d+$/, '#');
log(new Function('return RegExp.lastMatch + "|" + RegExp.leftContext')());

const run = eval;
'no digits here'.search(/(i)(g)/);
log(run('[RegExp.$1, RegExp.$2, RegExp.rightContext].join("|")'));
