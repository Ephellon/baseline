// Reference for 27-dot-assign.esx.js in standard JS: the target's object and key
// are stored once, then the chain continues from the old value.
var firstName = "ADA";
firstName = firstName.toLowerCase();
log(firstName);

var text = "  padded  ";
var length = (text = text.trim().length);
log(text, length);

var reads = 0;
var box = { value: "a-b-c" };
function target() { reads++; return box; }

var o = target();
o.value = o.value.split("-");
log(box.value, reads);

var keys = 0;
var table = { k: [3, 1, 2] };
var key = (keys++, "k");
table[key] = table[key].concat([0]).sort();
log(table.k, keys);

var counter = { n: 1, next() { return { n: this.n + 1, next: this.next }; } };
counter = counter.next().next();
log(counter.n);

var maybe = { inner: null };
maybe = maybe.inner?.deep;
log(maybe);
