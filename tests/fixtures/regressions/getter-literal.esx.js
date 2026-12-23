// Getters and setters in an object literal (ES5 syntax, absent from ES3).
// The Nov 26 build copied them into the output, which JScript cannot parse.
var o = {
    get x() {
        return 1;
    },
    set x(v) {
        log('set', v);
    }
};

log(o.x);
o.x = 5;
log(Object.keys(o));
