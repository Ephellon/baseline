// Statements for the statement-*.esx.js fixtures (proposals/statements.md, Restrictions).

native timed(abstract label:string) {
    public interface {
        try {
            do;
        } finally {
            log(label + ': done');
        }
    }
}

native squares(abstract name:void of abstract count:number=(1..12)) {
    public interface {
        private const list = [];

        private if(count.value === undefined)
            throw new Error('squares: count must be written as a number, such as 4');

        private for(let n = 1; n <= count.value; ++n)
            list.push(n * n);

        const name = list;
        do;
    }
}

native gets(abstract type(text|json) of abstract promise:object<Promise>) implements function {
    public async interface {
        const type = await promise.then(r => r.type());
        do;
    }
}

native twice(abstract value) {
    public interface* {
        yield value;
        do;
        yield value;
    }
}

// A Map made while compiling, which public code can't be given as a literal.
native indexed(abstract name:void) {
    public interface {
        private const index = new Map([['a', 1]]);

        const name = index;
        do;
    }
}
