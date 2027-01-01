// @expect-error SyntaxError
// `~:` gives an object literal's property its value (GRAMMAR.md §6.8). A pattern's
// properties name targets, not values, so an object literal with `~:` cannot
// become one.
let kib;

({ kib ~: 2n ** 10n } = { kib: 1n });
