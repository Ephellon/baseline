// A "use NAME" or "ban NAME" in the file's prologue that names no flag is an
// ordinary directive, as in standard code: another tool may read its own
// (GRAMMAR.md §4). It sets nothing, and "use strict" after it still applies.
"use house-style";
"ban evl";
"use client";
"use strict";

function strictThis() {
    "use another-tool";

    return this === undefined;
}

log('strict after unknown directives:', strictThis());
