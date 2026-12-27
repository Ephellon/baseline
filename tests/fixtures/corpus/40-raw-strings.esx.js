// baseline's raw string literals, @"..." and @'...' (GRAMMAR.md §5.6). 40-raw-strings.ref.js is the reference.
const path = @"C:\Users\Public\Documents";
log(path, path.length);

// Anywhere a string goes: a property's name and value, an array, a comparison, a case.
const folders = { @"C:\": "system", temp: @'C:\Windows\Temp\' };
log(Object.keys(folders).join("|"), folders[@"C:\"], folders.temp);
log([@"a\b", @'c\d'].join(), @"x\y" === "x\\y");

switch(@"C:\") {
    case @"C:\": log("case matched"); break;
    default: log("no case");
}

// No escapes: \n is two characters, and the literal may end in a backslash.
log(@"hello\nworld".length, @'end\'.slice(-1));

// Two quotes of its own kind stand for one; the other kind is an ordinary character.
log(@"say ""hi""", @'it''s', @"it's", @'say "hi"');

// A raw literal is never a directive, so this function stays sloppy.
function sloppy() {
    @"use strict";

    return typeof this;
}

log(sloppy());

// Beside a decorator, a string follows a name, ( or ), never the @ itself.
const mark = (method) => method;

class Tagged {
    @mark "named"() { return "decorated"; }
}

log(new Tagged().named());

// In a template's substitution, and as a regular expression's source.
log(`${@"C:\temp"}!`, new RegExp(@"\d+(\.\d+)?").test("3.14"), @"\d+".length);
