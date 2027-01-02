// do: belongs on a loop that holds do;.
native stray(abstract label) {
    public interface {
        do: for(const item of [1, 2])
            log(item);

        do;
    }
}
