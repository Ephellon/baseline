// hello.js: cscript //nologo run.js examples\hello.js [name]
const name = WScript.Arguments.length > 1
    ? WScript.Arguments.Item(1)
    : "world";

WScript.Echo(`Hello, ${name}!`);
