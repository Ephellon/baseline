// baseline's member assignment .= (GRAMMAR.md §6.3). 27-dot-assign.ref.js is the reference.
var firstName = "ADA";
firstName .= toLowerCase();
log(firstName);

var text = "  padded  ";
var length = (text .= trim().length);
log(text, length);

// The target is evaluated once.
var reads = 0;
var box = { value: "a-b-c" };
function target() { reads++; return box; }

target().value .= split("-");
log(box.value, reads);

var keys = 0;
var table = { k: [3, 1, 2] };
table[(keys++, "k")] .= concat([0]).sort();
log(table.k, keys);

// The call's `this` is the old value.
var counter = { n: 1, next() { return { n: this.n + 1, next: this.next }; } };
counter .= next().next();
log(counter.n);

var maybe = { inner: null };
maybe .= inner?.deep;
log(maybe);
