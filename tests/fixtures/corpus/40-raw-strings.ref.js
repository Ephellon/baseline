// Reference for 40-raw-strings.esx.js in standard JS: every backslash is doubled, every doubled quote escaped.
const path = "C:\\Users\\Public\\Documents";
log(path, path.length);

const folders = { "C:\\": "system", temp: 'C:\\Windows\\Temp\\' };
log(Object.keys(folders).join("|"), folders["C:\\"], folders.temp);
log(["a\\b", 'c\\d'].join(), "x\\y" === "x\\y");

switch("C:\\") {
    case "C:\\": log("case matched"); break;
    default: log("no case");
}

log("hello\\nworld".length, 'end\\'.slice(-1));

log("say \"hi\"", 'it\'s', "it's", 'say "hi"');

// A parenthesized string is not a directive either.
function sloppy() {
    ("use strict");

    return typeof this;
}

log(sloppy());

// Node has no decorators; this one returns the method unchanged.
class Tagged {
    "named"() { return "decorated"; }
}

log(new Tagged().named());

log(`${"C:\\temp"}!`, new RegExp("\\d+(\\.\\d+)?").test("3.14"), "\\d+".length);
