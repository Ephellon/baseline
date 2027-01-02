// @module
// A module runs under its own flags, whoever imports it. own-flags.mod.js says
// "use nanish" and uses the pipe, and this file says "ban proposals"; the
// interpreter ran an imported module under its importer's flags instead, so there
// the pipe was refused, and without it NaN ?? 5 was NaN where compiled code gave 5.
// no-eval.mod.js bans eval, so an interpreted import compiles it, as compiled code
// does.
"ban proposals";

import { fallback, piped } from "./modules/own-flags.mod.js";
import { compiled } from "./modules/no-eval.mod.js";

log(fallback, piped, compiled);
