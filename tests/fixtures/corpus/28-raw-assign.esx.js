// baseline's raw-string assignment ~= (GRAMMAR.md §6.4). 28-raw-assign.ref.js is the reference.
var path;
path ~= "C:\Users\Public\Documents";
log(path, path.length);

var text;
text ~= "hello\nworld";
log(text, text.length);

// A raw string may end in a backslash, and may hold the other quote character.
var folder = (path ~= "C:\temp\");
log(folder, path);

var quoted;
quoted ~= 'say "hi"\t';
log(quoted);

var o = {};
o.pattern ~= "\d+\.\d+";
log(o.pattern, new RegExp(o.pattern).test("3.14"));

// ~"..." is the ordinary bitwise-not of an ordinary string.
var notRaw = ~"C:\Users";
log(notRaw);
