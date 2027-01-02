// Statements for 44-statements.esx.js (proposals/statements.md), one of each kind:
// built in place or as a function call, async, a generator, a get and a set, with
// private code that runs while compiling.

// A loop over a Map's entries, labeled do:, so the body's break and continue are its own.
native pairs(abstract key:void, abstract value:void of abstract map:object<Map>) {
    public interface {
        do: for(const [key, value] of map)
            do;
    }
}

// A loop over an array's or a string's items.
native each(abstract item:void : abstract iterable:array|string) {
    public interface {
        do: for(const item of iterable)
            do;
    }
}

// A block that reports when it ends, however it ends.
native timed(abstract label:string) {
    public interface {
        const #started = Date.now();

        try {
            do;
        } finally {
            log(label + ': done', Date.now() >= #started);
        }
    }
}

// A list of squares worked out while compiling, from a count written as a number.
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

// The body again after an error, up to a count. Its loop isn't labeled do:, so the
// body's break and continue reach the caller's loops.
native retry(abstract count:number=(1..10) times) {
    public interface {
        for(let #attempt = 1; ; ++#attempt) {
            try {
                do;

                break;
            } catch(#error) {
                if(#attempt >= count)
                    throw #error;
            }
        }
    }
}

// A response's body, read as the word the caller writes names, once the promise settles.
// Its state lists the promises read so far, while compiling.
native gets(abstract type(text|json) of abstract promise:object<Promise>) implements function {
    #promises = new Set();

    private interface {
        if(#promises.has(promise.content))
            console.warn(`${promise.content} is read twice; a response's body can be read only once`);

        #promises.add(promise.content);
    }

    public async interface {
        const type = await promise.then(r => r.type());
        do;
    }
}

// The same, built in place, with a kind whose code private code chooses.
native read(abstract kind(text|json|bytes) of abstract promise:object<Promise>) {
    public async interface {
        private switch(kind.content) {
            case 'bytes': public {
                const kind = new Uint8Array(await promise.then(r => r.arrayBuffer()));
                do;
            } break;

            default: public {
                const kind = await promise.then(r => r.kind());
                do;
            }
        }
    }
}

// A record's field, read and written.
native field(abstract key:void of abstract record:object) {
    public get interface {
        return record.key;
    }

    public set interface {
        record.key = set;
    }
}

// A value yielded before the body and after it.
native twice(abstract value) {
    public interface* {
        yield value;
        do;
        yield value;
    }
}

// Private values written out in public code: the state counts the file's uses.
native kept(abstract name:void) {
    #uses = 0;

    public interface {
        private ++#uses;
        private const double = (x) => x * 2;
        private const table = { count: #uses, list: [1, [2, 3]], flag: true, none: null, pattern: /a+b/gi, big: 12n, negative: -0, bytes: new Uint8Array([1, 2]), key: Symbol.iterator, shared: Symbol.for('k') };

        const name = [table, double];
        do;
    }
}
