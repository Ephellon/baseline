// @module
// A file is one module whatever spelling imports it: "./modules/paths.mod.js" and
// "./modules/../modules/./paths.mod.js" name the same file, so they share one
// instance. Compiled code keyed modules by the spelling, so it made two. And a
// module's import() of a relative path starts from that module's folder however
// late it is called: compiled code started from whichever module was being
// evaluated at the time, none once they had all finished.
import { counter, bump, loadLater } from "./modules/paths.mod.js";
import { counter as again, bump as bumpAgain } from "./modules/../modules/./paths.mod.js";

log(bump === bumpAgain, counter, again);
bump();
log(counter, again);

setTimeout(() => {
    loadLater().then((later) => log(later.value), (error) => log('failed:', error.name));
}, 0);
