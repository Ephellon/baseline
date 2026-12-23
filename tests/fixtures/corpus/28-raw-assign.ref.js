// Reference for 28-raw-assign.esx.js in standard JS: every backslash is doubled.
var path;
path = "C:\\Users\\ephel\\Development";
log(path, path.length);

var text;
text = "hello\\nworld";
log(text, text.length);

var folder = (path = "C:\\temp\\");
log(folder, path);

var quoted;
quoted = 'say "hi"\\t';
log(quoted);

var o = {};
o.pattern = "\\d+\\.\\d+";
log(o.pattern, new RegExp(o.pattern).test("3.14"));

var notRaw = ~"C:\Users";
log(notRaw);
