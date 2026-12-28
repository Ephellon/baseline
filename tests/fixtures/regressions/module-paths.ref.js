// @module
// module-paths, for Node: the harness runs modules in a vm, whose modules cannot
// import() without a callback the harness does not give, so the late import() is a
// static import here, read as late.
import { counter, bump } from "./modules/paths.mod.js";
import { counter as again, bump as bumpAgain } from "./modules/../modules/./paths.mod.js";
import { value } from "./modules/later.mod.js";

log(bump === bumpAgain, counter, again);
bump();
log(counter, again);

setTimeout(() => {
    Promise.resolve({ value }).then((later) => log(later.value), (error) => log('failed:', error.name));
}, 0);
