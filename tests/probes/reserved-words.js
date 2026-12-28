// reserved-words.js
// Which words JScript rejects as a variable name, as an object-literal key, and
// after a dot. The printer quotes property names and the name service renames
// variables only where JScript itself refuses them.
//
// Run: cscript //nologo tests\probes\reserved-words.js

var words = ("break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with "
    + "abstract boolean byte char double final float goto implements int interface long native package private protected public short static synchronized throws transient volatile let yield await").split(' ');

/*
 * accepts
 * Whether JScript compiles `code`.
 */
function accepts(code /*:string*/) /*:boolean*/ {
    try {
        new Function(code);

        return true;
    } catch(error) {
        return false;
    }
}

words: for(var index = 0; index < words.length; ++index) {
    var word = words[index];

    WScript.Echo([
        word
        , accepts("var " + word + " = 1;") ? "var-ok" : "var-REJECTED"
        , accepts("var o = { " + word + ": 1 };") ? "key-ok" : "key-REJECTED"
        , accepts("var o = {}; o." + word + " = 1;") ? "dot-ok" : "dot-REJECTED"
    ].join(" | "));
}
