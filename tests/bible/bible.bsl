// The bible's custom statements (proposals/statements.md), which bible.esx.js loads
// with "use bible.bsl": a loop built in place, a get written as one expression, a block
// around the console's groups, and an async use built as a function and awaited.

// The items of a list whose kind is the one named, in a loop labeled do:, so the body's
// break and continue are its own.
native forKind(abstract item:void of abstract list:array where abstract kind:string) {
    public interface {
        do: for(const item of list)
            if(item.kind === kind)
                do;
    }
}

// An amount written as text, in whole cents.
native inCents(abstract amount:string) {
    public get interface {
        return Math.round(Number(amount) * 100);
    }
}

// The body inside a console group, which ends however the body does.
native grouped(abstract label:string) {
    public interface {
        console.group(label);

        try {
            do;
        } finally {
            console.groupEnd();
        }
    }
}

// A web response's body, read as the word the caller writes names.
native fetched(abstract type(text|json) from abstract url:string) implements function {
    public async interface {
        const type = await fetch(url).then((#response) => #response.type());
        do;
    }
}
