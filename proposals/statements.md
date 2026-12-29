# Proposal: custom statements

**Status:** draft: written, with questions still open. **Kind:** syntax, one of baseline's own forms: statements a library defines, which baseline expands into ordinary code when compiling.

## Summary

A statement is one whole instruction in a program, such as `if (x) { … }`, `for (…) { … }` or `return x;`. JavaScript has a fixed set of them. A custom statement is one that a library adds. The library is a `.bsl` file of definitions, and a file that names it at the top can use its statements:

```javascript
"use gets.bsl";

const catalog = fetch('https://example.com/catalog.json');

gets(json of catalog) {
    console.log(json.games.length);
}
```

This `gets` waits for a fetched response, reads its body as JSON into a new variable named `json`, and then runs the block. Written `gets(text of catalog)`, it reads the body as text into a variable named `text`. baseline expands each use into ordinary code when it compiles the file, so the definition itself never runs in the finished script; only the code it writes out does.

## Motivation

Some patterns come back in script after script, and a function can't hold them. A function takes values, but "wait for this, give the result a name, then run this block" needs to make a new name that the block can see, and to take a block of code. Today a script writes the pattern out each time:

```javascript
(async () => {
    const json = await catalog.then(r => r.json());
    console.log(json.games.length);
})();
```

A function can take the block as a callback, `gets('json', catalog, json => { … })`, but then the name is written twice (once as a string, once as the parameter), and a misspelled kind (`'jsno'`) is found only when the script runs. A custom statement names it once, and baseline checks the kind when compiling.

baseline's own forms (`|>`, `@"…"` strings, `~=`) are each written into the compiler. A statement library lets a script add forms of its own without changing baseline.

## Examples

The definition, in `gets.bsl`:

```javascript
native gets(abstract:string=("text"|"json") of promise:object<Promise>) {
    #promises = new Set();

    // While compiling, once for each use.
    private interface {
        try {
            if(#promises.has(promise.content))
                throw new Error(`${promise.content} is read twice`);

            #promises.add(promise.content);
        } catch(error) {
            console.warn(`${error.message}; a response's body can be read only once`);
        }
    }

    // Written out, once for each use.
    public async interface {
        const abstract = await promise.then(r => r[abstract]());
        do;
    }
}
```

Its uses:

```javascript
"use gets.bsl";

const catalog = fetch('https://example.com/catalog.json');
const notes   = fetch('https://example.com/notes.md');

gets(json of catalog) {
    console.log(json.games.length);
}

gets(text of notes)
    console.log(text);

gets(xml of notes) {}       // SyntaxError: xml is not one of "text", "json"
gets(text of notes) {}      // warning: notes is read twice; a response's body can be read only once
```

A statement with two abstracts, each named:

```javascript
native pairs(abstract key, abstract value of map:object<Map>) {
    public interface {
        for(const [key, value] of map)
            do;
    }
}
```

```javascript
pairs(name, score of scores) {
    console.log(`${name}: ${score}`);
}
```

A choice that picks its output while compiling, with an error at the use for a kind it doesn't know:

```javascript
native read(abstract of promise:object<Promise>) {
    public async interface {
        private switch(abstract) {
            case 'text':
            case 'json': public {
                const abstract = await promise.then(r => r[abstract]());
                do;
            } break;

            default:
                throw new SyntaxError(`read: "${abstract}" is not text or json`);
        }
    }
}
```

A value worked out while compiling, and written into the output:

```javascript
native squares(abstract name of abstract count:number=(1..12)) {
    public interface {
        private const list = [];

        private for(let n = 1; n <= count; ++n)
            list.push(n * n);

        const name = list;
        do;
    }
}
```

```javascript
squares(sq of 4)
    console.log(sq);        // written out with `const sq = [1, 4, 9, 16];`
```

A statement used as a value, and as the target of an assignment:

```javascript
native field(abstract key of record:object) {
    public get interface {
        return record[key];
    }

    public set interface {
        record[key] = set;
    }
}
```

```javascript
const theme = field(theme of config);    // config.theme
field(theme of config) = 'dark';         // config.theme = 'dark'
```

## Syntax

In a file that uses statements, the library is named in the file's directive prologue, the strings at its top (GRAMMAR.md §4):

```
StatementLibrary :
    "use PATH.bsl"
```

A `.bsl` file holds definitions:

```
StatementDefinition :
    native [no LineTerminator here] IdentifierName ( Header ) { DefinitionItem* }

Header :
    HeaderItem+

HeaderItem :
    AbstractSlot
    ExpressionSlot
    IdentifierName              a word the caller writes as it is, such as `of`
    ,                           written as it is too

AbstractSlot :
    abstract SlotType?          named `abstract`
    abstract Identifier SlotType?

ExpressionSlot :
    Identifier SlotType         a word with a type is a slot

SlotType :
    : TypeName ClassName? Choices?

TypeName : one of
    any array bigint boolean function function* null number object regexp string symbol undefined

ClassName :
    < IdentifierReference >

Choices :
    = ( Choice ( | Choice )* )
    = ( NumericLiteral .. NumericLiteral )       a number's range, both ends included
    = ( NumericLiteral ... NumericLiteral )      a number's range, the last end left out

Choice :
    StringLiteral
    NumericLiteral

DefinitionItem :
    #? Identifier = AssignmentExpression ;       the definition's state
    private interface { StatementList }
    public InterfaceKind? interface { StatementList }
    public async? interface* { StatementList }

InterfaceKind : one of
    async get set
```

Inside an interface, `private` or `public` before a statement or a block says which stage it belongs to, and the statements inside it keep that stage until another word changes it:

```
StagedStatement :
    private Statement
    public Statement
```

The caller's body is written out with:

```
BodyStatement :
    do ;
    do                          right before `}`
```

A use, in a file that names the library:

```
CustomStatement :
    IdentifierName ( Filled header ) Statement
```

The header is filled in as the definition wrote it: a literal in each abstract slot, an expression in each expression slot, and the words and commas as they are. The body is any statement, a block or a single one. A `get` use is an expression, and a `set` use the left side of `=`; neither has a body.

`"use gets.bsl"` is an ordinary directive today, since a name with a dot is not a flag's (GRAMMAR.md §4). `native` followed by a name on the same line is a `SyntaxError` today, so no running program changes meaning in a `.bsl` file. In an ordinary file, the uses are `SyntaxError`s today too: `gets(json of catalog)` is not an expression.

## Meaning

### Two stages

A definition runs in two stages:

- **While compiling.** The `private` parts run inside baseline, in its interpreter, once for each use. Nothing of them is written out. Their errors and warnings belong to the use.
- **When the script runs.** The `public` parts are written out, once for each use, and run as ordinary code.

The private interface runs first. Then the public interface is written out: its public statements are copied, and its private statements run while that happens, deciding what is copied. `private switch(abstract)` above copies one case.

### Loading a library

`"use PATH.bsl"` loads the library before the rest of the file is read, since the parser has to know `gets` before it can read `gets(json of catalog)`. `PATH` is relative to the file, as an import's is. A file can name several libraries, one directive each.

### The statement's name

A loaded statement's name belongs to the statement in that file. It can't also be a variable, a function or a parameter there, and every statement that starts with it is a use: one that doesn't fill the header as written is a `SyntaxError` that shows the header.

### Abstract slots

An abstract slot takes a literal from the caller: a name, such as `json` in `gets(json of catalog)`, or a literal of the slot's type, such as `4` in `squares(sq of 4)`. Its type, its choices and its range are checked while compiling. A `string` slot compares a name as a string, so `json` matches `"json"`; a slot with no type takes any name.

In the definition's public code, an abstract means two things:

- **Where a name is declared** (`const abstract = …`, a parameter, a destructuring pattern), it declares the caller's word: `const json = …`. The caller's body sees that variable.
- **Anywhere else,** it is the caller's word as a string, or the literal as written: `r[abstract]()` is written out as `r["json"]()`, which baseline prints as `r.json()`.

A single abstract slot is named `abstract`. A statement with more than one names each: `abstract key, abstract value`.

### Expression slots

An expression slot takes any expression, and the caller's expression runs once, when the use runs, in the order the slots are written. In the public interface, the slot's name is a parameter that holds its value.

A slot's type is checked when the use runs, before the interface's body: `typeof` for the type name (`Array.isArray` for `array`, which takes typed arrays too), and `instanceof` for a class name (`object<Promise>`). The check is on the value, not on how the caller wrote it: `arr:array` takes `[1, 2, 3]` and `Array.from("abc")` alike. A value that fails is a `TypeError` thrown at the use, even for an async interface. `any` checks nothing.

### Ranges

A range belongs to a `number` slot only: `(1..10)` takes any number from 1 to 10, both included, and `(1...10)` any from 1 up to 10, 10 left out.

### Private code

Private code sees each abstract as its value (`"json"`, `4`), and each expression slot, and the caller's body as `do`, as these read-only facts:

- `content`: the caller's source text for it;
- `value`, for an expression slot: its value, where it can be worked out while compiling (a literal, or literals combined, such as `[1, 2]` or `'a' + 'b'`), with `valueOf` applied (open question 1 asks what it is otherwise);
- `length`: the length of the text;
- `location`: `[line, column]`, where it starts in the caller's file.

Writing the body out is only ever `do;`; there's no way to paste text as code.

The definition's state (`#promises = new Set();`) is made once for each file that loads the library, and every use in that file shares it. A state name may be written with or without `#`. Each file starts afresh, since `//C` compiles files one at a time and reuses the compiled copies that are still fresh.

In private code, `throw` is a `SyntaxError` at the use, with the thrown message, and `console.warn` is a warning at the use (CONTRACT.md §3).

### Private values in public code

A name of the compiling stage used in public code (an abstract, the definition's state, a private variable) is written out as a literal of its value:

| Value | Written out as |
|---|---|
| a string, number, BigInt or boolean, `null`, `undefined` | its literal: `"a"`, `-0`, `12n`, `true`, `null`, `undefined` |
| an array | an array literal of its elements, each written out the same way |
| a typed array | `new Uint8Array([1, 2, 3])`, of its own kind |
| a plain object | an object literal of its own enumerable properties, each written out the same way |
| a regular expression | `/source/flags` |
| a function or generator | its source text |
| a symbol | `Symbol.iterator` for a well-known one, `Symbol.for("key")` for a registered one, and `Symbol("description")`, a new symbol, for any other |

Any other value (a `Map`, a `Set`, a `Date`, a `Promise`, a class's instance, an object that holds itself) is a `SyntaxError` at the use. `#promises` above is a `Set`, so it stays in private code.

### What a use is written out as

Each use becomes a call of a function made from the public interface: an arrow function, so `this` and `arguments` are the caller's. Its parameters are the expression slots, and it's called with the caller's expressions. The names the definition brings (its parameters and its own variables) are renamed, so they never hide the caller's names; the abstracts' declarations keep the caller's word, since the body is meant to see them.

- **`interface`:** called as a statement.
- **`async interface`:** an async arrow function. Inside an async function the use awaits it, so the statement after the use runs once the body is done. At the top level of a file, where compiled code has no `await` (CONTRACT.md §5), it's called and not awaited, in both engines, so the statement after it runs first.
- **`interface*`:** a generator, run with `yield*`, so it yields to the generator around the use. A use outside a generator is a `SyntaxError`.
- **`get interface`:** the use is an expression, whose value is what the interface returns: `const theme = field(theme of config);`.
- **`set interface`:** the use is the left side of an assignment, and the interface sees the assigned value as `set`, as a lone abstract is `abstract`: `field(theme of config) = 'dark';`.

The [sub-proposal](#sub-proposal-how-a-use-is-built) below would make this the form a definition asks for with `implements function`, and write the others out in place.

### Handling the body

Every interface handles the caller's body: it writes it out with `do;`, or it has a `try` statement (`try…catch`, `try…finally`, or both), inside which it may write the body out or not. An interface with neither is a `SyntaxError` in the definition, since the caller's body would vanish without a word. A `get interface` is free of the rule, since a `get` use has no body.

## Vanilla equivalent

The first use above, at the top level, written out by hand. baseline would rename `promise` (to `bl$promise1`, say), so that a `promise` of the caller's is not hidden:

```javascript
const catalog = fetch('https://example.com/catalog.json');

((promise) => {
    if(!(promise instanceof Promise))
        throw new TypeError('gets: promise must be a Promise');

    (async () => {
        const json = await promise.then(r => r.json());
        console.log(json.games.length);
    })();
})(catalog);
```

The check comes before the async part, so a failed check throws at the use instead of becoming a rejected promise that nothing sees. Inside an async function, the use awaits what the async part gives:

```javascript
async function report(catalog) {
    await ((promise) => {
        if(!(promise instanceof Promise))
            throw new TypeError('gets: promise must be a Promise');

        return (async () => {
            const json = await promise.then(r => r.json());
            console.log(json.games.length);
        })();
    })(catalog);

    console.log('done');        // after the body
}
```

## Restrictions

Each is an early `SyntaxError`, found before the script runs:

- **The directive's place.** `"use PATH.bsl"` only in the file's directive prologue, as flags are, and never beside `"use es3"` or `"ban proposals"`.
- **One meaning for a name.** Two libraries that define the same name, or a file that declares a loaded statement's name.
- **A use that doesn't fit:** a header filled wrongly, or an abstract that isn't a literal of its type, or is outside its choices or range.
- **The body stays inside.** In the caller's body, `break` or `continue` that would leave the body, `await` outside an async interface, and `yield` outside `interface*`.
- **A slot an expression could run into.** In a definition, an expression slot followed by a word an expression can continue with (`in`, `instanceof`): `item:any in list:any` would read `item in list` as one expression.
- **A range on anything but a number.**
- **An interface that drops the body**, with neither `do;` nor a `try`, unless it's a `get interface`.
- **`public` inside a private interface**, which could only do nothing.
- **A private value that can't be written out** in public code, at the use.
- **Definitions only in `.bsl` files.** At the top of an ordinary file, `native gets(…) { … }` stays a `SyntaxError`.

## Sub-proposal: how a use is built

Not decided; it needs a close look and case studies before anything here is settled. A definition would say how its uses are built:

```javascript
native gets(abstract of promise:object<Promise>) implements function { … }    // as a function
native repeat(abstract:number=(1..100)) { … }                                    // in place, as a statement
```

- **`implements function`:** each use is a function call, as this proposal describes it now.
- **Without it:** each use is written out in place, as the statements of the code around it, so the body means what it would mean written there by hand: `break` and `continue` reach a loop around the use. A `return` of the interface's own becomes a `break` to a label around the expansion (`repeat$1: { …; break repeat$1; }`); ES3 has labeled blocks, so this needs no `if(true)`, and it costs no call.

What the body can do in each:

| In the caller's body | built as a function | built in place |
|---|---|---|
| `break`, `continue` to a loop around the use | `SyntaxError` | leave or continue that loop |
| `return` | leaves the function only | returns from the function around the use |
| `var` | stays inside | belongs to the function around the use |
| `this`, `arguments` | the caller's (an arrow function) | the caller's |
| `await` | inside an async interface | only inside an async function around the use |
| `yield` | inside `interface*` | only inside a generator around the use |
| what a use costs | a call and a closure | nothing more than its statements |

Questions for the case studies:

1. **The default.** As sketched, a definition without `implements function` is built in place, so the first example (`gets`) would need it. Is that the default, or is it the other way round?
2. **`return` in a body built in place.** It returns from the function around the use. Is that wanted, or refused as surprising?
3. **An async interface built in place.** Its `await` needs an async function around the use. At the top level, where compiled code has none, is it refused, or built as a function there?
4. **Names built in place.** The definition's own names are renamed, as for the function form, but a `var` of the definition's would land in the caller's function: renamed too, or refused?
5. **The word.** [`implements`](implements.md) (planning) says which globals a function uses; here it would say how a use is built. The two never meet (that proposal's targets are names, and `function` is not one), but the word would mean two things.

## Known issues

- **A function changes what the body can do.** `break` and `continue` can't reach a loop outside the body, a `var` stays inside the function, and at the top level the code after an async use runs before its body. Each use also costs a call and a closure in JScript. The sub-proposal answers this.
- **Written-out values lose what they had.** A function is written as its source text, so it loses the variables it closed over; a symbol that is neither well-known nor registered becomes a new symbol, so it no longer equals the one private code made.
- **`native` means two things.** The [`native` functions](native.md) proposal (planning) uses it for functions whose text reads `[native code]`, and its method form, `native log() { … }` inside a class or object, is spelled like a definition. Definitions live only in `.bsl` files, so the parser never confuses them, but a reader might.
- **`abstract` means two things,** here and in the deferred [`abstract` classes](abstract.md).
- **Ranges.** `..` with both ends and `...` without the last matches Ruby; Swift is the reverse (`...` with both ends, `..<` without the last), and Rust's `..` leaves the last end out.
- **Compile time.** Private code runs in baseline's interpreter once for each use, which makes compiling slower for a file with many uses.
- **Compiled copies.** A file's compiled copy depends on its `.bsl` files, so `xscript` would have to compare a copy's time with theirs too, and not only with its source's and `baseline.js`'s.
- **Errors and the debugger.** A run-time error inside an expansion has the use's line, where the expansion is written out; the definition's own line is lost. The debugger steps through the written-out code.

## Decisions

Decided 2026-12-29; nothing is built yet.

- **An abstract where a name is declared** declares the caller's word; anywhere else it is the word as a string.
- **More than one abstract:** yes, each named (`abstract key, abstract value`), which also makes the variables easier to handle.
- **Slots:** a word with a type is a slot. A bare word is written by the caller as it is.
- **Private state:** compile-time. `#promises` is a list made while compiling, kept for each file.
- **A use is a function call,** and `break` and `continue` can't leave the body. The sub-proposal would change this.
- **The body is written out with `do;`** (or `do` right before `}`), never pasted as text. `do.content`, `do.length` and `do.location` (`[line, column]`) are read-only facts for private code.
- **Loading:** a `.bsl` file is named in a directive, `"use gets.bsl"`, before its statements are used.
- **One meaning for a name:** a loaded statement's name is only the statement, and a use that doesn't fit is a `SyntaxError`.
- **The header:** `native gets(…) { … }`.
- **`get`, `set` and `*`:** the use as a value, the use as an assignment's target, and an expansion that yields to the generator around it.
- **Handling the body:** every interface writes it out with `do;`, or handles it in a `try`.
- **Types:** an expression slot's type is checked when the use runs, with `instanceof` for a class name. `..` includes both ends, `...` leaves out the last.

Decided later the same day:

- **An expression slot in private code** has `content`, `value` (its value, trying `valueOf`), `length` and `location`.
- **Private values in public code** are written out as literals, of the kinds in the table above; anything else is a `SyntaxError`.
- **An async use inside an async function** is awaited.
- **`return`, and writing a use out in place,** go to the sub-proposal: a flag for how a use is built, `implements function` for a function, and in place, with `break` and `continue`, otherwise. It needs a close look and case studies.
- **A `get interface`** is free of the rule that every interface handles the body, and a `set interface`'s value is always named `set`.
- **The types** are the kinds a value can be written out as (`array`, typed arrays included, `bigint`, `boolean`, `function`, `function*`, `null`, `number`, `object`, `regexp`, `string`, `symbol`, `undefined`), and `any`. An abstract slot takes a literal; an expression slot takes any expression whose value has the type (`arr:array` takes `Array.from("abc")`).
- **Ranges** are for numbers only.
- **`public` inside a private interface** is refused.

## Open questions

1. **`value` that can't be worked out.** For `catalog` in `gets(json of catalog)`, the value exists only when the script runs. Proposed: the slot then has no `value` at all, so `'value' in promise` tells private code whether it's known, and reading it gives `undefined`. Or is reading it a `SyntaxError` at the use?
2. **`set` and the body.** A `set` use has no body either. Is a `set interface` free of the rule too, as a `get interface` is?
3. **The sub-proposal's questions,** above.

## History

- **First put** on 2026-12-29 as `[gets(abstract of promise:object<Promise>)] { … }`, with a sketch of the code a use is written out as.
- **The brackets** became `native gets(…)`: `[gets(x)]` with `{` on the next line is valid JavaScript today (an array, then a block), so the brackets alone would have changed what an existing program means.
- **Pasting text** (`implements do.content`) was set aside for `do;`, which keeps the body's names apart from the definition's and keeps its lines for errors. `implements` has a proposal of its own.
- **Writing a use out in place,** with renamed names, was weighed and first set aside for a function call, with no `break` or `continue` out of the body. The labeled block that would do it came up as the user asked whether one could; it came back as the sub-proposal, a flag for how a use is built.
- **Importing a statement** with `import` was weighed. A directive was chosen, since the parser must know a statement before it reads the code that uses it.
- **A use that doesn't fit, read as a function call,** was turned down: a name has one meaning.
- **A `public` inside a private interface** was first written as ignored, then refused, as baseline refuses other forms that could only do nothing.
