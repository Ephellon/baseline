// parseInt finds its white space and "0x" without the runtime's replace and test,
// which cost a match each (and a copy of the legacy statics). Each branch: a string
// that starts with a digit, white space of every kind the spec strips, signs before
// "0x", radix 0, a radix that is an object, and values that are not strings.
log(parseInt('42'), parseInt('08'), parseInt('0x1F'), parseInt('0X1f', 16), parseInt('12px', 10));
log(parseInt('  7'), parseInt('\t\n\v\f\r 9'), parseInt('\u00A0\u2028\u2029\uFEFF\u3000' + '5'));
log(parseInt('-0x10'), parseInt('+0x10'), parseInt(' -0x10'), parseInt('-08'), parseInt('+5'));
log(parseInt('ff', 16), parseInt('11', 2), parseInt('z', 36), parseInt('10', 0), parseInt('0x10', 0));
log(parseInt('10', { valueOf: () => 8 }), parseInt('10', '16'), parseInt('9', 8));
log(parseInt(''), parseInt('   '), parseInt('-'), parseInt('0x'), parseInt('x10'));
log(parseInt(12.9), parseInt(-0.5), parseInt(null), parseInt({ toString: () => ' 33' }), parseInt(true));
log(Object.is(parseInt('-0'), -0), Number.parseInt === parseInt);

// parseInt's own work leaves the last match of the program's code where it was.
/(ab)(c)/.exec('xabc');
parseInt('  15');
log(RegExp.$1, RegExp.$2, RegExp.lastMatch);
