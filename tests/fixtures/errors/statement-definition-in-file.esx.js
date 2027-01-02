// @expect-error SyntaxError
// Definitions are only in .bsl files, in phase 1.
native timed(abstract label) {
    public interface {
        do;
    }
}
