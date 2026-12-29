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
    any string number symbol array object

ClassName :
    < IdentifierReference >

Choices :
    = ( Choice ( | Choice )* )
    = ( NumericLiteral .. NumericLiteral )       both ends included
    = ( NumericLiteral ... NumericLiteral )      the last end left out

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

The header is filled in as the definition wrote it: a name or a literal in each abstract slot, an expression in each expression slot, and the words and commas as they are. The body is any statement, a block or a single one.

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

An abstract slot takes a word from the caller: `json` in `gets(json of catalog)`. Its type is checked while compiling. A `string` slot compares the word as a string, so `json` matches `"json"`; a `number` slot takes a number literal and checks its choices or range; a slot with no type takes any name.

In the definition's public code, an abstract means two things:

- **Where a name is declared** (`const abstract = …`, a parameter, a destructuring pattern), it declares the caller's word: `const json = …`. The caller's body sees that variable.
- **Anywhere else,** it is the caller's word as a string: `r[abstract]()` is written out as `r["json"]()`, which baseline prints as `r.json()`.

A single abstract slot is named `abstract`. A statement with more than one names each: `abstract key, abstract value`.

### Expression slots

An expression slot takes any expression, and the caller's expression runs once, when the use runs, in the order the slots are written. In the public interface, the slot's name is a parameter that holds its value.

A slot's type is checked when the use runs, before the interface's body: `typeof` for the type name (`Array.isArray` for `array`), and `instanceof` for a class name (`object<Promise>`). A value that fails is a `TypeError` thrown at the use, even for an async interface. `any` checks nothing.

### Private code

Private code sees each abstract as its value (`"json"`), each expression slot as facts about the caller's text (open question 1), and the caller's body as `do`, with:

- `do.content`: the body's source text;
- `do.length`: the length of that text;
- `do.location`: `[line, column]`, where the body starts in the caller's file.

These are read-only. Writing the body out is only ever `do;`; there's no way to paste text as code.

The definition's state (`#promises = new Set();`) is made once for each file that loads the library, and every use in that file shares it. A state name may be written with or without `#`. Each file starts afresh, since `//C` compiles files one at a time and reuses the compiled copies that are still fresh.

In private code, `throw` is a `SyntaxError` at the use, with the thrown message, and `console.warn` is a warning at the use (CONTRACT.md §3).

### What a use is written out as

Each use becomes a call of a function made from the public interface: an arrow function, so `this` and `arguments` are the caller's. Its parameters are the expression slots, and it's called with the caller's expressions. The names the definition brings (its parameters and its own variables) are renamed, so they never hide the caller's names; the abstracts' declarations keep the caller's word, since the body is meant to see them.

- **`interface`:** called as a statement.
- **`async interface`:** an async arrow function, called and not awaited, so the statement after the use runs before the body does.
- **`interface*`:** a generator, run with `yield*`, so it yields to the generator around the use. A use outside a generator is a `SyntaxError`.
- **`get interface`:** the use is an expression, whose value is what the interface returns: `const data = gets(json of catalog);`.
- **`set interface`:** the use is the target of an assignment: `gets(json of catalog) = value;`.

### Handling the body

Every interface handles the caller's body: it writes it out with `do;`, or it has a `try` statement (`try…catch`, `try…finally`, or both), inside which it may write the body out or not. An interface with neither is a `SyntaxError` in the definition, since the caller's body would vanish without a word.

## Vanilla equivalent

The first use above, written out by hand. baseline would rename `promise` (to `bl$promise1`, say), so that a `promise` of the caller's is not hidden:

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

The check comes before the async part, so a failed check throws at the use instead of becoming a rejected promise that nothing sees.

## Restrictions

Each is an early `SyntaxError`, found before the script runs:

- **The directive's place.** `"use PATH.bsl"` only in the file's directive prologue, as flags are, and never beside `"use es3"` or `"ban proposals"`.
- **One meaning for a name.** Two libraries that define the same name, or a file that declares a loaded statement's name.
- **A use that doesn't fit:** a header filled wrongly, or an abstract outside its choices or range.
- **The body stays inside.** In the caller's body, `break` or `continue` that would leave the body, `await` outside an async interface, and `yield` outside `interface*`.
- **A slot an expression could run into.** In a definition, an expression slot followed by a word an expression can continue with (`in`, `instanceof`): `item:any in list:any` would read `item in list` as one expression.
- **An interface that drops the body**, with neither `do;` nor a `try`.
- **Definitions only in `.bsl` files.** At the top of an ordinary file, `native gets(…) { … }` stays a `SyntaxError`.

## Known issues

- **A function changes what the body can do.** `break` and `continue` can't reach a loop outside the body, a `var` stays inside the function, and the code after an async use runs before its body. Each use also costs a call and a closure in JScript.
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
- **A use is a function call,** and `break` and `continue` can't leave the body.
- **The body is written out with `do;`** (or `do` right before `}`), never pasted as text. `do.content`, `do.length` and `do.location` (`[line, column]`) are read-only facts for private code.
- **Loading:** a `.bsl` file is named in a directive, `"use gets.bsl"`, before its statements are used.
- **One meaning for a name:** a loaded statement's name is only the statement, and a use that doesn't fit is a `SyntaxError`.
- **The header:** `native gets(…) { … }`.
- **`get`, `set` and `*`:** the use as a value, the use as an assignment's target, and an expansion that yields to the generator around it.
- **Handling the body:** every interface writes it out with `do;`, or handles it in a `try`.
- **Types:** an expression slot's type is checked when the use runs, with `instanceof` for a class name. `..` includes both ends, `...` leaves out the last.

## Open questions

1. **What private code gets for an expression slot.** Proposed: the same facts as for the body, `content`, `length` and `location`, so `#promises.has(promise.content)` above compares the caller's text.
2. **A private name in public code.** An abstract in public code is written out as its value. Does the same go for the definition's state and private variables, written out as literals when they are strings, numbers, booleans or `null`, and a `SyntaxError` otherwise?
3. **An async use inside an async function.** It isn't awaited, as at the top level, where compiled code has no `await` (CONTRACT.md §5). Should it be awaited where it can be, so the next statement sees its result?
4. **`return` in the body.** Inside the function, it would leave the function only. Refuse it, as `break` and `continue` are?
5. **Written out in place.** A plain `interface` could be written out as a labeled block instead of a function, with a `return` of the interface's becoming a `break` to the label: `gets$1: { …; break gets$1; }`. ES3 has labeled blocks, so this needs no `if(true)`. It would save a call and a closure for each use, and it means the same as long as `var` is renamed and the body can't reach the label. Do that where it applies?
6. **`get` and `set` uses.** A `get` use has no body. Is a `get interface` free of the rule that every interface handles the body? And what name does a `set interface` give the assigned value?
7. **The types.** What does an `abstract:symbol` or `abstract:array` slot take from the caller (an array of names, perhaps, for a destructuring pattern)? Are ranges whole numbers only? Are `boolean`, `bigint` and `function` types too?
8. **`public` inside a private interface.** First written as ignored. baseline usually refuses what it can see would do nothing (a flag after the prologue is a `SyntaxError` for that reason). Refuse it?

## History

- **First put** on 2026-12-29 as `[gets(abstract of promise:object<Promise>)] { … }`, with a sketch of the code a use is written out as.
- **The brackets** became `native gets(…)`: `[gets(x)]` with `{` on the next line is valid JavaScript today (an array, then a block), so the brackets alone would have changed what an existing program means.
- **Pasting text** (`implements do.content`) was set aside for `do;`, which keeps the body's names apart from the definition's and keeps its lines for errors. `implements` has a proposal of its own.
- **Writing a use out in place,** with renamed names, was weighed and not taken: a use is a function call, and the body can't `break` or `continue` out of it. Open question 5 asks about doing it anyway where nothing can tell.
- **Importing a statement** with `import` was weighed. A directive was chosen, since the parser must know a statement before it reads the code that uses it.
- **A use that doesn't fit, read as a function call,** was turned down: a name has one meaning.
