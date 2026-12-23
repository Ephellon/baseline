// @module
// Modules across files: default, named and namespace imports, live bindings,
// re-exports, and each module evaluated once, dependencies first.
import counter, { count, increment, double as twice } from "./modules/counter.mod.js";
import * as shapes from "./modules/shapes.mod.js";
import { area, PI } from "./modules/reexport.mod.js";

log("main evaluated");
log(count, twice(4));
increment();
increment();
log(count);
log(counter.name, counter.version);
log(shapes.square(3), typeof shapes.circle, area(1) === PI);
log(Object.keys(shapes).sort());

try {
    count = 5;
} catch(error) {
    log("assign import", error.name);
}
