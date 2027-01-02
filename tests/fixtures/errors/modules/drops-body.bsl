// An interface with neither do; nor a try: the caller's body would vanish.
native quiet(abstract label:string) {
    public interface {
        log(label);
    }
}
