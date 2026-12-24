// @module
// import.meta is one object per module, made once (§13.3.12.1). Compiled code made
// a new one at each read, from whichever module was being imported at the time,
// so a function called after its module had finished got another module's. (Its
// null prototype is not checked: Object.getPrototypeOf answers from the
// constructor, CONTRACT.md D14.)
import { early, meta } from "./modules/meta.mod.js";

const here = import.meta;

log(here === import.meta, typeof here);
log(meta() === early, meta() === meta(), meta() === here);
