// render.js: cscript //nologo //U run.js tests\markdown\render.js FILE.md
// Prints one Markdown fixture as the markdown folder renders it at 60 columns:
// first plain, then in color, with each escape character written as \e.

import { render } from "../../markdown/markdown.esx.js";

const text = baseline.loader(WScript.Arguments.Item(1));

WScript.StdOut.WriteLine(render(text, { width: 60, colors: false }));
WScript.StdOut.WriteLine("--- in color ---");
WScript.StdOut.WriteLine(render(text, { width: 60, colors: true }).split(String.fromCharCode(27)).join("\\e"));
