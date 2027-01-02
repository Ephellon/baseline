// public inside a private interface could only do nothing.
native marked(abstract label) {
    private interface {
        public log(label);
    }

    public interface {
        do;
    }
}
