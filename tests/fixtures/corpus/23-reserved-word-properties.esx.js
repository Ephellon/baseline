// Corpus §23: reserved words as property names (ES5 syntax, rejected by JScript).
const rw = {};
rw.class   = "Animal";
rw.for     = "loop";
rw.delete  = function(k) { delete rw[k]; };
rw.return  = 99;
rw.in      = true;
rw.switch  = "case";
rw.catch   = function(e) { return e; };
rw.finally = function() { return "done"; };
rw.typeof  = "dynamic";
rw.new     = function(Ctor, ...args) { return new Ctor(...args); };

log(rw.class, rw.for, rw.return, rw.in, rw.switch, rw.catch(1), rw.finally(), rw.typeof);
log(rw.new(Array, 3).length);
rw.delete("class");
log(rw.class);
log({ next: { catch: function() { return "caught"; } } }.next.catch());
log({ default: 1, if: 2 }.if);
