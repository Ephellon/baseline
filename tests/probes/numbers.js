// numbers.js
// Checks JScript's number <-> string conversions, which baseline relies on when it
// prints numeric values. Reads one decimal per line from number-cases.txt and prints
// "input | String(parseFloat(input)) | String(eval(input))". Node then checks that
// each result is the same value and the same text it would produce itself.
//
// Run: cscript //nologo tests\probes\numbers.js
var fso    = new ActiveXObject("Scripting.FileSystemObject");
var folder = WScript.ScriptFullName.replace(/[\\\/][^\\\/]*$/, '');
var file   = fso.OpenTextFile(folder + "\\number-cases.txt", 1, false);
var hex    = ["0x1FFFFFFFFFFFFF", "0x20000000000001", "0x20000000000003", "0xFFFFFFFFFFFFFFFF", "0x1FFFFFFFFFFFFFFFFFFFFFFFFFFFFF"];

while(!file.AtEndOfStream) {
    var line = file.ReadLine();

    WScript.Echo(line + " | " + String(parseFloat(line)) + " | " + String(eval(line)));
}

file.Close();

characters: for(var index = 0; index < hex.length; ++index)
    WScript.Echo(hex[index] + " | " + String(eval(hex[index])) + " | " + String(eval(hex[index])));
