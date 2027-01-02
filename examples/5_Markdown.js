// 5_Markdown.js: cscript //nologo run.js examples\5_Markdown.js [file.md] [width]
// Shows a Markdown file in the console, with its headings, lists, tables and code
// in color: baseline's README.md, unless you name another file.
//
// The printing is done by the markdown folder, which needs the console and
// highlight folders beside it. Importing it puts a markdown object on the global
// object, so a script can simply call markdown.print(text). Lines fit the
// console window; a width in columns, after the file, sets them yourself:
//   cscript //nologo run.js examples\5_Markdown.js README.md 80

import "../markdown/markdown.esx.js";

const fso  = new ActiveXObject("Scripting.FileSystemObject");
const here = fso.GetParentFolderName(import.meta.url);
const args = WScript.Arguments;
const path = args.length > 1
    ? fso.GetAbsolutePathName(args.Item(1))
    : fso.BuildPath(here, "..\\README.md");
const options = {};

if(args.length > 2) {
    const width = parseInt(args.Item(2), 10);

    if(width >= 20)
        options.width = width;
}

let text;

try {
    text = baseline.loader(path);
} catch(error) {
    WScript.Echo(`Could not read ${ path }: ${ error.message }`);
    WScript.Quit(1);
}

markdown.print(text, options);
