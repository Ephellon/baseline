// Corpus §16: logical assignment, which only assigns when it has to.
let la1 = null;   la1 ||= "fallback";
let la2 = "kept"; la2 ||= "ignored";
let la3 = "yes";  la3 &&= "replaced";
let la4 = null;   la4 &&= "ignored";
let la5 = 0;      la5 ||= 99;
let la6 = 1;      la6 &&= 2;

log(la1, la2, la3, la4, la5, la6);

var reads = 0;
var o = {
    get v() { reads++; return 1; },
    set v(x) { log('set', x); }
};

o.v ||= 2;
o.v &&= 3;
log(reads);
