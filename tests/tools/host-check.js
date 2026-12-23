// host-check.js
// Checks what only a WSH host can show: assignment through a COM object's
// parameterized property (R-ASSIGN-2) and typeof of COM members (D28). Each
// snippet runs compiled and under baseline.eval and must give the stated
// result; Node cannot be the reference, since it has no COM objects.
//
// Usage: cscript //nologo tests\tools\host-check.js

var checkFolder = WScript.ScriptFullName.replace(/[\\\/][^\\\/]*$/, '');

/*
 * readText
 * Reads a whole file as UTF-8.
 */
function readText(path /*:string*/) /*:string*/ {
    var stream = new ActiveXObject("ADODB.Stream")
        , text;

    stream.Type    = 2;
    stream.Charset = "utf-8";
    stream.Open();
    stream.LoadFromFile(path);
    text = stream.ReadText();
    stream.Close();

    return text;
}

eval(readText(checkFolder + '\\..\\..\\baseline.js'));

// Each snippet reads `dictionary`, a fresh Scripting.Dictionary holding a = 1,
// and leaves its answer as the program's last expression statement's value.
var checks = [
    ['put a new key', "dictionary.Item('b') = 7; dictionary.Item('b') + ':' + dictionary.Count", '7:2']
    , ['put an existing key', "dictionary.Item('a') = 5; dictionary.Item('a')", '5']
    , ['computed method name', "const name = 'Item'; dictionary[name]('c') = 9; dictionary.Item('c')", '9']
    , ['the expression is the value', "const value = (dictionary.Item('z') = 11); value + ':' + dictionary.Item('z')", '11:11']
    , ['compound assignment', "dictionary.Item('a') += 4; dictionary.Item('a')", '5']
    , ['logical assignment is not allowed', "let threw = 'none'; try { baseline(\"d.Item('a') ||= 8\"); } catch(error) { threw = error.constructor.name; } threw", 'SyntaxError']
    , ['arguments before the value', "const order = []; dictionary.Item((order.push('key'), 'k')) = (order.push('value'), 2); order.join()", 'key,value']
    , ['an ordinary object still throws', "let threw = 'none'; const o = { m() { return 1; } }; try { o.m() = 2; } catch(error) { threw = error.constructor.name; } threw", 'ReferenceError']
    , ['the call runs before the throw', "const seen = []; const p = { m() { seen.push('called'); } }; try { p.m() = (seen.push('value'), 1); } catch(error) {} seen.join()", 'called']
    , ['typeof a COM method', "typeof dictionary.Item + ',' + typeof dictionary.Add", 'unknown,unknown']
    , ['typeof a COM property and object', "typeof dictionary.Count + ',' + typeof dictionary", 'number,object']
    , ['typeof through a variable', "const method = 'Exists'; typeof dictionary[method]", 'unknown']
    , ['legacy RegExp statics after exec', "/(\\d+)-(\\w)/.exec('id 42-x'); RegExp.$1 + '|' + RegExp.$2 + '|' + RegExp.lastMatch", '42|x|42-x']
    , ['legacy RegExp statics after replace', "'a1b22'.replace(/\\d+$/, '#'); RegExp.lastMatch + '|' + RegExp.leftContext", '22|a1b']
];

var failures = 0;

for(var index = 0; index < checks.length; ++index) {
    var check = checks[index]
        , modes = ['compiled', 'eval'];

    for(var mode = 0; mode < modes.length; ++mode) {
        var dictionary = new ActiveXObject("Scripting.Dictionary")
            , result;

        dictionary.Add('a', 1);

        // Each snippet is a block, since interpreted Scripts share one realm.
        try {
            result = modes[mode] === 'compiled'
                ? eval(String(baseline('{ ' + check[1] + '\n}', { ban: ['headers'] }).output))
                : baseline.eval('{ ' + check[1] + '\n}');
        } catch(error) {
            result = 'threw ' + (error.name || typeof error) + ': ' + (error.message || error.description);
        }

        if(String(result) !== check[2]) {
            ++failures;
            WScript.Echo('FAIL  ' + modes[mode] + '  ' + check[0] + ': expected ' + check[2] + ', got ' + result);
        }
    }
}

WScript.Echo(checks.length * 2 - failures + ' of ' + checks.length * 2 + ' host checks pass');
