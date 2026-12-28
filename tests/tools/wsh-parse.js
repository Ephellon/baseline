// wsh-parse.js
// Loads baseline.js under JScript and parses each file given, printing how long
// lexing and parsing took. Confirms baseline.js itself runs on the target engine.
//
// Usage: cscript //nologo tests\tools\wsh-parse.js BASELINE FILE...

var toolArguments = WScript.Arguments;

/*
 * readText
 * A whole file as UTF-8 (FileSystemObject would use the ANSI code page).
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

eval(readText(toolArguments.Item(0)));

tool_arguments: for(var toolIndex = 1; toolIndex < toolArguments.length; ++toolIndex) {
    var toolFile   = toolArguments.Item(toolIndex)
        , toolSource = readText(toolFile)
        , toolStart  = new Date
        , toolResult;

    try {
        toolResult = baseline.internals.parse(toolSource, {});
        WScript.Echo("ok    " + (new Date - toolStart) + "ms  " + toolSource.length + " chars  " + toolResult.body.length + " statements  " + toolFile);
    } catch(toolError) {
        WScript.Echo("FAIL  " + (new Date - toolStart) + "ms  " + toolFile + ": " + (toolError.message || toolError.description));
    }
}
