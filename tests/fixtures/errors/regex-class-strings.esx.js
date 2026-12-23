// @expect-error UnsupportedError
// Strings in v-flag classes (\q{…}) and properties of strings are not in the
// runtime's matcher yet.
const words = /[\q{abc|d}]/v;
