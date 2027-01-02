// @module
// module-own-flags, for Node, which has neither "use nanish" nor the pipe: what the
// modules give under their own flags.
import { compiled } from "./modules/no-eval.mod.js";

log(5, 6, compiled);
