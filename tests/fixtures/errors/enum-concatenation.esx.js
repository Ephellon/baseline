// @expect-error SyntaxError
// A string value is one literal: no concatenation.
enum Greeting { Hello = "hel" + "lo" }
