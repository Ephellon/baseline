// program.js: cscript //nologo run.js tests\debugger\program.js FOLDER FILE [STALE]
// Runs FILE under the debugger's program side (debugger/program.esx.js), talking
// through FOLDER to whatever plays the inspector; STALE is how many ms of the
// inspector's silence count as a closed window.

import { debugFile } from "../../debugger/program.esx.js";

const args = WScript.Arguments;

debugFile(args.Item(2), args.Item(1), { stale: args.length > 3 ? Number(args.Item(3)) : undefined });
