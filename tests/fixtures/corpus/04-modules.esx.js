// @compile-only
// Corpus §4: import / export. The imported files do not exist, so this only checks
// that compiling succeeds and that JScript can parse the output.
import defaultExport       from "mod-default.js";
import * as nsExport       from "mod-ns.js";
import { foo, bar as baz } from "mod-named.js";
import defaultExport2, { qux } from "mod-mixed.js";
import "mod-side-effect.js";

export default function mainFn() { return 1; }
export const exportedConst = 2;
export { mainFn as main2 };
export { exportedConst as aliased };
