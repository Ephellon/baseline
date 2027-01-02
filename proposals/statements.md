# Proposal: custom statements

**Status:** phase 1 built (2027-01-01); phase 2, planning. Decided in two [phases](#phases) on 2027-01-01: phase 1, everything below, is built, and documented now in `docs/GRAMMAR.md` §6.10, `docs/CONTRACT.md` §3–§4 and `docs/PROOF.md` R-STMT-1; phase 2 adds definitions in ESX files. The slots were rewritten on 2027-01-01. **Kind:** syntax, one of baseline's own forms: statements a library defines, which baseline expands into ordinary code when compiling.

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

The definition, in `gets.bsl`. Each slot, a place in the header the caller fills, is `abstract` and a name, then what the caller may write there: `type(text|json)` takes the word `text` or `json`, and `promise:object<Promise>` any expression whose value is a `Promise`. The word `of` is written by the caller as it is. `implements function` asks for each use to be built as a function call:

```javascript
native gets(abstract type(text|json) of abstract promise:object<Promise>) implements function {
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
        const type = await promise.then(r => r.type());
        do;
    }
}
```

In the public interface, `type` stands for the caller's word: `const type` declares `json`, and `r.type()` calls `r.json()`. Its uses:

```javascript
"use gets.bsl";

const catalog = fetch('https://example.com/catalog.json');
const notes   = fetch('https://example.com/notes.md');

gets(json of catalog) {
    console.log(json.games.length);
}

gets(text of notes)
    console.log(text);

gets(xml of notes) {}       // SyntaxError: xml is not one of: text, json
gets(text of notes) {}      // warning: notes is read twice; a response's body can be read only once
```

A statement with two slots of the type `void`, which take a name whose value is never read: here, the names the loop declares. The statement is built in place, the default. Its loop is labeled `do:`, so `break` and `continue` in the body end it or go on to its next turn, as in any loop:

```javascript
native pairs(abstract key:void, abstract value:void of abstract map:object<Map>) {
    public interface {
        do: for(const [key, value] of map)
            do;
    }
}
```

```javascript
pairs(name, score of scores) {
    if(score < 0)
        break;

    console.log(`${name}: ${score}`);
}
```

A header can hold punctuators as well as words. Java writes its `for…of` as `for (char c : text)`, and `each` takes the same `:`:

```javascript
native each(abstract iterator:void : abstract iterable:array|string) {
    public interface {
        do: for(const iterator of iterable)
            do;
    }
}
```

```javascript
"use each.bsl";

each(char : "abc")
    console.log(char);
```

A choice that picks its output while compiling. A body read as bytes has no method of its own, so `read` writes other code for it:

```javascript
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
```

A value worked out while compiling, and written into the output:

```javascript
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
```

```javascript
squares(sq of 4)
    console.log(sq);        // written out as { const sq = [1, 4, 9, 16]; console.log(sq); }
```

`squares(sq of total)`, where `total` is known only when the script runs, has no `value` while compiling: `count.value` is `undefined`, so `squares` throws, and the use is a `SyntaxError` with its message. A definition that needs a slot's value checks for it, as here.

A statement used as a value, and as the target of an assignment:

```javascript
native field(abstract key:void of abstract record:object) {
    public get interface {
        return record.key;
    }

    public set interface {
        record.key = set;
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
    native [no LineTerminator here] IdentifierName ( Header ) BuildClause? { DefinitionItem* }

BuildClause :
    implements function         each use is built as a function call

Header :
    HeaderItem+

HeaderItem :
    Slot
    IdentifierName              a word the caller writes as it is, such as `of`
    Punctuator                  written as it is too, such as `,` or `:`; not a bracket

Slot :
    abstract Identifier Words? SlotType? Values?

Words :
    ( IdentifierName ( | IdentifierName )* )    the caller writes one of these words

SlotType :
    : void                      a name, whose value is never read
    : TypeUnion

TypeUnion :
    TypeItem
    TypeUnion | TypeItem        any of them

TypeItem :
    TypeName
    object ClassNames           an instance of one of the classes

TypeName : one of
    any array bigint boolean function function* null number object regexp string symbol undefined

ClassNames :
    < IdentifierReference ( | IdentifierReference )* >

Values :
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

A slot's shape ends at the first token that can't go on with it: in `abstract type(text|json) of`, at the word `of`; in `abstract iterator:void : abstract iterable`, at the second `:`, since a slot has one type. So a `:` written as it is, right after a slot with no type, would start that slot's type instead, and the slot needs one first: `abstract x:any : …`. `abstract` alone is not a slot: `abstract of` names a slot `of`.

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

A loop of the definition's that the body's `break` and `continue` mean is labeled:

```
BodyLoop :
    do : IterationStatement
```

A use, in a file that names the library:

```
CustomStatement :
    IdentifierName ( Filled header ) Statement
```

The header is filled in as the definition wrote it: each slot with what its shape takes, and the words and punctuators as they are. The body is any statement, a block or a single one. A `get` use is an expression, and a `set` use the left side of `=`; neither has a body.

`"use gets.bsl"` is an ordinary directive today, since a name with a dot is not a flag's (GRAMMAR.md §4). `native` followed by a name on the same line is a `SyntaxError` today, so no running program changes meaning in a `.bsl` file. In an ordinary file, the uses are `SyntaxError`s today too: `gets(json of catalog)` is not an expression.

## Meaning

### Two stages

A definition runs in two stages:

- **While compiling.** The `private` parts run inside baseline, in its interpreter, once for each use. Nothing of them is written out. Their errors and warnings belong to the use.
- **When the script runs.** The `public` parts are written out, once for each use, and run as ordinary code.

The private interface runs first. Then the public interface is written out: its public statements are copied, and its private statements run while that happens, deciding what is copied. `private switch(kind.content)` above copies one case.

### Loading a library

`"use PATH.bsl"` loads the library before the rest of the file is read, since the parser has to know `gets` before it can read `gets(json of catalog)`. `PATH` is relative to the file, as an import's is. A file can name several libraries, one directive each.

### The statement's name

A loaded statement's name belongs to the statement in that file. It can't also be a variable, a function or a parameter there, and every statement that starts with it is a use: one that doesn't fill the header as written is a `SyntaxError` that shows the header.

### Slots

Every slot is `abstract` and a name, then its shape: what the caller may write there, and what its value must be.

| Shape | The caller writes | Example |
|---|---|---|
| none | any expression | `abstract count` |
| words | one of the words, as it is | `abstract type(text\|json)` |
| `:void` | a name, any name | `abstract key:void` |
| a type | an expression whose value has the type | `abstract promise:object<Promise>` |
| values | an expression whose value is one of them, or in the range | `abstract mode=("r"\|"w")`, `abstract count:number=(1..12)` |

Words, a type and values can be combined, in that order. `abstract level(low|high):number` takes the word `low` or `high`, and the variable that word names must hold a number.

A slot filled with a name, one of its words or a `void` slot's name, is a **name slot**. In public code, its name stands for the caller's word wherever the code writes it as a name: where it is declared, where it is read or assigned, and as a property's name, after a dot or in an object literal. So `const type = …` declares `json`, and `r.type()` calls `r.json()`. A string is left alone: `r['type']` is still the property `type`. A name slot is not read as a value, unless it has a type or values to check, so `json` need not be a variable anywhere.

Any other slot takes an expression, which runs once, when the use runs, in the order the slots are written. In public code, the slot's name holds its value, as a variable would, so `r.promise` is still the property `promise`. An expression the caller wrote as a literal, such as `3`, is written out where the slot is used, since reading a literal twice changes nothing.

### Types

A type is checked with `typeof` for the type name, and `instanceof` for a class name (`object<Promise>`). Three types are narrower than `typeof`: `array` takes arrays (`Array.isArray`) and typed arrays; `null` takes `null`; and `object` takes any other value `typeof` calls `"object"`, so neither `null`, nor an array or a typed array, nor a function, whose type is `function`. The check is on the value, not on how the caller wrote it: `arr:array` takes `[1, 2, 3]` and `Array.from("abc")` alike. `any` checks nothing.

A type can be a union: `value:string|number` takes either, and `source:object<Map|Set>` an instance of either class. A class is always written inside `object<…>`, so the type says plainly what it takes: `filepath:string|object<URL|File>`, never `string|File`.

`void` stands alone: it takes no values, and is in no union, since its value is never read.

### When the checks run

A type and values are checked while compiling when the caller's value can be worked out then: a literal, or literals combined, such as `[1, 2]` or `'a' + 'b'`. So `squares(sq of 20)` is a `SyntaxError` at the use. Otherwise they are checked when the use runs, before the interface's body: a value that fails is a `TypeError` thrown at the use, or a `RangeError` for a value outside its values or range, even for an async interface. Words and `void` are always checked while compiling, since they are about what the caller wrote.

### Ranges

A range belongs to a `number` slot only: `(1..10)` takes any number from 1 to 10, both included, and `(1...10)` any from 1 up to 10, 10 left out.

### Private code

Private code sees each slot, and the caller's body as `do`, as these read-only facts:

- `content`: the caller's source text for it, such as `"json"` or `"catalog"`;
- `value`: its value, where it can be worked out while compiling (a literal, or literals combined), with `valueOf` applied. Where it can't, as for `catalog`, which is a promise only once the script runs, or for a name slot, it is `undefined`;
- `length`: the length of the text;
- `location`: `[line, column]`, where it starts in the caller's file.

Writing the body out is only ever `do;`; there's no way to paste text as code.

The definition's state (`#promises = new Set();`) is made once for each file that loads the library, and every use in that file shares it. A state name may be written with or without `#`. Each file starts afresh, since `//C` compiles files one at a time and reuses the compiled copies that are still fresh.

In private code, `throw` is a `SyntaxError` at the use, with the thrown message, and `console.warn` is a warning at the use (CONTRACT.md §3).

### Private values in public code

A name of the compiling stage used in public code (the definition's state, a private variable) is written out as a literal of its value:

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

### How a use is built

A use is built one of two ways (the [sub-proposal](#sub-proposal-how-a-use-is-built) below compares them):

- **In place, the default.** The public interface's code is written out where the use stands, inside a block, as if written there by hand. A slot's value goes into a variable of the block, and a `return` of the interface's own becomes a `break` to a label around the block. `break` and `continue` in the body pass the definition's loops by and reach the caller's, unless the definition labels a loop `do:` ([The body's `break` and `continue`](#the-bodys-break-and-continue)).
- **As a function call, with `implements function`.** The public interface becomes an arrow function, so `this` and `arguments` are the caller's, whose parameters are the slots that take an expression, called with the caller's expressions.

Either way, the names the definition brings (its parameters, its variables, `var` ones included) are renamed, so they never hide the caller's names; a name slot keeps the caller's word, since the body is meant to see it.

### The definition's own names

In public code, a name the interface declares with `#`, a variable (`let #file;`) or a parameter (`#r => #r.text()`), is the definition's own, and the caller never sees it. Each is written out as `__` and 21 characters with no vowels, so that none spells a word, in the form of a nanoid, such as `__x7Kq9vT2mBzL0wN3sJdPh`. The characters are not drawn at random: they come from a hash of the definition, the use's text, its line and column, and the name, so each name of each use gets its own, and every compile writes the same ones. A compiled copy changes only when its source does. The characters come from the 54 that are safe in a name and aren't vowels (consonants of both cases, digits, `_` and `$`; nanoid's usual alphabet has a `-`, which a name can't), so 21 of them hold about 121 bits, and two are all but certain never to match.

A `#name` the interface doesn't declare is the definition's state, written out as its value ([Private values in public code](#private-values-in-public-code)).

The kinds of interface:

- **`interface`:** written out, or called, as a statement.
- **`async interface`:** inside an async function, its `await`s are the function's own, written in place, or the use awaits the function it is built as; either way the statement after the use runs once the body is done. At the top level of a file, where compiled code has no `await` (CONTRACT.md §5), it is built as a function and called without being awaited, in both engines, so the statement after it runs first. So it is inside a function that isn't async, with a warning at the use (CONTRACT.md §3) that the code after it runs first.
- **`interface*`:** inside a generator, its `yield`s are the generator's own, written in place, or the use runs the generator it is built as with `yield*`. A use outside a generator is a `SyntaxError`.
- **`get interface`:** the use is an expression, whose value is what the interface returns: `const theme = field(theme of config);`. An expression can't hold statements, so it is built as a function, unless the interface is only `return` of an expression: then the use is written in place as one expression, its slots' checks included.
- **`set interface`:** the use is the left side of an assignment, and the interface sees the assigned value as `set`: `field(theme of config) = 'dark';`. It is built as a function too.

### Handling the body

Every interface handles the caller's body: it writes it out with `do;`, or it has a `try` statement (`try…catch`, `try…finally`, or both), inside which it may write the body out or not. An interface with neither is a `SyntaxError` in the definition, since the caller's body would vanish without a word. A `get` or `set interface` is free of the rule, since its uses have no body.

### The body's `break` and `continue`

A definition's loops are its own. A `break` or `continue` in the caller's body, without a label, passes them by and reaches the caller's loops around the use, as if the definition's code weren't there: in `retry` below, the body's `continue` goes on to the caller's next mirror, not to another attempt. A statement that is itself a loop labels it `do:`, as `pairs` and `each` do, and then the body's `break` ends that loop and its `continue` goes on to its next turn. `do` can't be a label in JavaScript, so the spelling means only this. A label the caller writes (`break outer;`) always names the caller's loop.

Built in place, baseline gives the caller's loop a label and writes such a `break` or `continue` with it. Built as a function, one that would reach the caller's loops is a `SyntaxError`, as before, and one to a `do:` loop works, since that loop is inside the function.

## Vanilla equivalent

The `pairs` use above, built in place. baseline would rename `map` (to `bl$map1`, say), so that a `map` of the caller's is not hidden:

```javascript
{
    const map = scores;

    if(!(map instanceof Map))
        throw new TypeError('pairs: map must be a Map');

    for(const [name, score] of map) {
        if(score < 0)
            break;

        console.log(`${name}: ${score}`);
    }
}
```

The first `gets` use, built as a function at the top level:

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
- **A use that doesn't fit:** a header filled wrongly, a word that isn't one of a slot's words, something other than a name in a `void` slot, or a value worked out while compiling that fails its slot's type, values or range.
- **What the body can't do.** `return`, however the use is built. In a use built as a function, `break` or `continue` that would leave the body. `await` or `yield` where neither the interface nor the code around the use allows it.
- **A slot an expression could run into.** In a definition, a slot that takes an expression, followed by a word or a punctuator an expression can go on with (`in`, `instanceof`, `+`, `.`, `?`): `abstract item in abstract list` would read `item in list` as one expression. A `,`, a `:`, a `;` and a word such as `of` are fine, since an expression ends before them.
- **Brackets written as they are.** `(`, `)`, `[`, `]`, `{` and `}` in a header are only the slots' own, so the header's parentheses always pair.
- **Two slots with one name.**
- **A range on anything but a number.**
- **`void` with anything else:** in a union, or with values.
- **A class outside `object<…>`:** a bare class name in a type (`string|File`), or `<…>` after any other type name (`string<URL>`).
- **A statement named for a word baseline's grammar already reads:** a reserved word, a word that can begin a statement of its own (`async`, `await`, `let`, `using`, `yield`), or a word of baseline's own forms (`native`). In a file that loaded it, `using x = …` would otherwise stop working.
- **An interface that drops the body**, with neither `do;` nor a `try`, unless it's a `get` or `set interface`.
- **`public` inside a private interface**, which could only do nothing.
- **`do:` anywhere but on a loop in public code that holds `do;`**, which could only do nothing too.
- **A private value that can't be written out** in public code, at the use.
- **Definitions only in `.bsl` files,** in phase 1. At the top of an ordinary file, `native gets(…) { … }` stays a `SyntaxError` until [phase 2](#phases).
- **`implements` in a definition** is only `implements function`. The [`implements`](implements.md) proposal's clause, which lists what a function uses, isn't written there: a declaration has one or the other, never both.

## Sub-proposal: how a use is built

Decided 2026-12-29. The [case studies](#case-studies) below work real definitions through both builds; the four questions they raised were decided 2027-01-01.

```javascript
native gets(abstract type(text|json) of abstract promise:object<Promise>) implements function { … }   // as a function call
native pairs(abstract key:void, abstract value:void of abstract map:object<Map>) { … }                 // in place, the default
```

What the body can do in each:

| In the caller's body | built as a function | built in place |
|---|---|---|
| `break`, `continue` to a loop around the use | `SyntaxError` | leave or continue that loop |
| `break`, `continue` with the definition's loops around | pass them by, unless one is a `do:` loop, which takes them | the same |
| `return` | `SyntaxError` | `SyntaxError` |
| `var` | stays inside | belongs to the function around the use |
| `this`, `arguments` | the caller's (an arrow function) | the caller's |
| `await` | inside an async interface | inside an async interface, in an async function |
| `yield` | inside `interface*` | inside `interface*`, in a generator |
| what a use costs | a call and a closure | nothing more than its statements |

- **The default** is in place, so a definition that wants a function call, as `gets` does, says `implements function`.
- **`return` in the body** is refused in place, as with a function: it would return from the function around the use, which the body's reader can't see.
- **An async interface at the top level,** where compiled code has no `await`, is built as a function there, even without `implements function`, and so is one inside a function that isn't async, with a warning; so are `get` and `set` interfaces, which an expression can't hold as statements, but for a `get` that is only `return` of an expression, which is written in place as one.
- **Names built in place** are all renamed, the definition's `var`s included, so nothing of the definition's lands in the caller's function.
- **The word.** `implements function` and the [`implements`](implements.md) clause are separate uses of the word; a declaration has one or the other, never both.

### Case studies

Five definitions, each written out both ways by hand, as baseline would write them, then compiled and timed under cscript (2027-01-01). Each use ran 20,000 times with a body that does almost nothing, so the time is what the build adds; each figure is the median of three runs. The renamed names are shortened here to `map$` and the like, where baseline writes `#` names as `__` and 21 characters.

| Statement | What it tries | In place | As a function |
|---|---|---|---|
| nothing but the body | a block around it, or a function called around it | 0.1 µs | 8 µs |
| `timed` | a checked slot, and `try`/`finally` around the body | 7 µs | 15 µs |
| `pairs` | a loop that is the statement's own | 80 µs | 82 µs |
| `gets` | an async interface, inside an async function | 45 µs | 115 µs |
| `field` | a `get` interface | 1.7 µs, as an expression | 6 µs |

A function call, with the closure it makes, costs about 8 µs a use in JScript: most of what a small statement costs, and little beside a statement that does real work (`pairs` spends its time in the `for…of`). An async use built as a function makes a second async function and a second promise each time, which more than doubles it. So in place stays the right default.

#### `timed`: a checked slot, and `try`/`finally`

```javascript
native timed(abstract label:string) {
    public interface {
        const #started = Date.now();

        try {
            do;
        } finally {
            console.log(label + ': ' + (Date.now() - #started) + ' ms');
        }
    }
}
```

```javascript
for(const file of files) {
    timed('parse ' + file) {
        if(file.endsWith('.tmp'))
            continue;

        parse(file);
    }
}
```

Built in place, the slot's value goes into a variable of the block and is checked, and the caller's `continue` passes through the `finally`, which still prints the time, just as it would in code written by hand:

```javascript
for(const file of files) {
    {
        const label$ = 'parse ' + file;

        if(typeof label$ !== 'string')
            throw new TypeError("timed: label must be a string");

        const started$ = Date.now();

        try {
            if(file.endsWith('.tmp'))
                continue;

            parse(file);
        } finally {
            console.log(label$ + ': ' + (Date.now() - started$) + ' ms');
        }
    }
}
```

Built as a function, the `continue` is a `SyntaxError`, since it would leave the function.

#### `retry`: a loop that is not the caller's

```javascript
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
```

```javascript
for(const mirror of mirrors) {
    retry(3 times) {
        const text = download(mirror);

        if(text === '')
            continue;           // meant: try the next mirror

        save(text);

        break;                  // meant: done, stop trying mirrors
    }
}
```

Under the rule as written, `break` and `continue` in the body reach the nearest loop around them, and the nearest is `retry`'s own, the `for` of the attempts, in either build. So `continue` starts another attempt, without a failure to count, and runs forever while the text stays empty; and `break` ends the attempts, after which the mirror loop goes on to the next mirror, the opposite of what the caller wrote. Nothing in the use shows that `retry` has a loop inside.

That was the first question the case studies raised. As decided, the attempts loop is `retry`'s own, so both go to the mirror loop, which baseline labels when it builds the use in place. The caller wrote `3`, a literal, so it is written where `count` is used:

```javascript
mirrors$: for(const mirror of mirrors) {
    {
        for(let attempt$ = 1; ; ++attempt$) {
            try {
                const text = download(mirror);

                if(text === '')
                    continue mirrors$;

                save(text);

                break mirrors$;

                break;              // the definition's own, after the body
            } catch(error$) {
                if(attempt$ >= 3)
                    throw error$;
            }
        }
    }
}
```

#### `pairs`: a loop that is the statement

`pairs` (in [Examples](#examples)) is the other side of the same rule: its loop is the statement, and `break` in its body is meant to end it. It says so by labeling that loop `do:`. Built as a function, its `break` to its own loop still works, since the loop is inside the function; only a `break` to a loop of the caller's is refused. The two builds cost the same here: the `for…of` and its pattern are most of the time.

#### `gets`: async

Inside an async function, built in place, the `await` is the function's own, and the statement after the use runs once the body is done:

```javascript
async function report(catalog) {
    {
        const promise$ = catalog;

        if(!(promise$ instanceof Promise))
            throw new TypeError("gets: promise must be a Promise");

        const json = await promise$.then((r$) => r$.json());

        console.log(json.games.length);
    }

    console.log('done');
}
```

Built as a function, it is the form in [Vanilla equivalent](#vanilla-equivalent): the same order, at 2.5 times the cost. At the top level both are built as a function, not awaited. A use inside a function that is neither async nor the top level, `function report() { gets(json of catalog) { … } }`, had no rule: the `await` can't go in place. That was the second question; as decided, it is built as a function there and not awaited, as at the top level, with a warning at the use that the code after it runs first.

#### `field`: a `get` and a `set`

A `get` use is built as a function, since an expression can't hold statements: 6 µs a read, where `config.theme` written by hand takes 0.9. But an interface that is only `return` of an expression can be written as one expression, its checks included, with a variable baseline declares in the function around it:

```javascript
const theme = (record$ = config, typeof record$ !== 'object' || record$ === null ? fieldFails() : record$.theme);
```

That takes 1.7 µs, and leaves the same value and the same error. That was the third question; as decided, a `get` of that shape is written so. The check above reads `record:object` as not taking `null`, which `typeof null === 'object'` would let through. That was the fourth: as decided, `object` takes no `null`, and no array or typed array either, since those are `array`, so the check baseline writes tests for them too.

## Known issues

- **A use built as a function** can't reach a loop outside its body with `break` or `continue`, keeps its `var`s inside, and costs a call and a closure in JScript: about 8 µs a use, and for an async interface more than twice what it costs in place ([Case studies](#case-studies)). At the top level, the code after an async use runs before its body, however the use is built.
- **A name slot takes its name from public code.** With a slot named `type`, every `type` that public code writes as a name is the caller's word, property names included, so a definition that needs a real property named `type`, as a fetched `Response` has, writes `r['type']`.
- **Written-out values lose what they had.** A function is written as its source text, so it loses the variables it closed over; a symbol that is neither well-known nor registered becomes a new symbol, so it no longer equals the one private code made.
- **`implements` means two things,** here and in the [`implements`](implements.md) proposal (planning), though never on one declaration.
- **`void` means two things:** a type here, and an operator in JavaScript (`void 0`). A type is written only after a slot's `:`, where the operator can't stand.
- **Ranges.** `..` with both ends and `...` without the last matches Ruby; Swift is the reverse (`...` with both ends, `..<` without the last), and Rust's `..` leaves the last end out.
- **Compile time.** Private code runs in baseline's interpreter once for each use, which makes compiling slower for a file with many uses.
- **Compiled copies.** A file's compiled copy depends on its `.bsl` files, so `xscript` would have to compare a copy's time with theirs too, and not only with its source's and `baseline.js`'s.
- **Errors and the debugger.** A run-time error inside an expansion has the use's line, where the expansion is written out; the definition's own line is lost. The debugger steps through the written-out code.

## Decisions

Decided 2026-12-29; nothing is built yet. Where a later decision changed one, it says so.

- **A name in a slot** declares the caller's word where the definition declares the slot. (Since 2027-01-01 it stands for the word wherever public code writes the slot's name as a name, not only where it is declared.)
- **More than one slot:** yes, each named, which also makes the variables easier to handle. (Since 2027-01-01 every slot is named.)
- **Slots** were a word with a type, and a bare word was written by the caller as it is. (Since 2027-01-01 a slot is `abstract` and a name; a bare word, or a punctuator, is still written as it is.)
- **Private state:** compile-time. `#promises` is a list made while compiling, kept for each file.
- **The body is written out with `do;`** (or `do` right before `}`), never pasted as text. `do.content`, `do.length` and `do.location` (`[line, column]`) are read-only facts for private code.
- **Loading:** a `.bsl` file is named in a directive, `"use gets.bsl"`, before its statements are used.
- **One meaning for a name:** a loaded statement's name is only the statement, and a use that doesn't fit is a `SyntaxError`.
- **The header:** `native gets(…) { … }`.
- **`get`, `set` and `*`:** the use as a value, the use as an assignment's target, and an expansion that yields to the generator around it.
- **Handling the body:** every interface writes it out with `do;`, or handles it in a `try`.
- **Types:** a slot's type is checked when the use runs, with `instanceof` for a class name, or while compiling when the value is known then (2027-01-01). `..` includes both ends, `...` leaves out the last.

Decided later the same day:

- **A slot in private code** has `content`, `value` (its value, trying `valueOf`), `length` and `location`.
- **Private values in public code** are written out as literals, of the kinds in the table above; anything else is a `SyntaxError`.
- **An async use inside an async function** is awaited.
- **How a use is built** is the sub-proposal: `implements function` for a function call, in place otherwise.
- **A `get interface`** is free of the rule that every interface handles the body, and a `set interface`'s value is always named `set`.
- **The types** are the kinds a value can be written out as (`array`, typed arrays included, `bigint`, `boolean`, `function`, `function*`, `null`, `number`, `object`, `regexp`, `string`, `symbol`, `undefined`), and `any`; `void` came on 2027-01-01. A slot's value has the type however the caller wrote it (`arr:array` takes `Array.from("abc")`).
- **Ranges** are for numbers only.
- **`public` inside a private interface** is refused.

And last:

- **A `value` that can't be worked out while compiling,** such as a promise's, is `undefined`. (Asked again on 2027-01-01, when any slot could be filled either way, and kept.)
- **A `set interface`** is free of the body rule too.
- **The sub-proposal:** in place is the default, and `gets` needs `implements function`; `return` in a body built in place is refused; an async interface at the top level is built as a function; every name the definition brings is renamed; `implements function` and the `implements` clause are separate, one or the other.

With the user's `using` sketch, a proof of concept:

- **`private` still runs while compiling;** the sketch's interface became `public async interface`.
- **Types get unions.**
- **The definition's own run-time names** are written with `#` (`let #file`, `#r => …`), and written out as `__` and a 21-character nanoid with no vowels.

And then:

- **The nanoid is hashed,** not random, so every compile writes the same names.
- **`<…>` comes only after `object`,** and a class only inside it: a string "shaped" as a URL or a path (`string<URL|File>`) was weighed and set aside as too much complexity. The sketch's slot is `filepath:string|object<URL|File>`.
- **A statement can't be named for a word baseline's grammar already reads,** such as `using`. The sketch's name was only for the proof of concept.

Decided 2027-01-01, from the [case studies](#case-studies):

- **The body's `break` and `continue`** pass the definition's loops by and reach the caller's, unless the definition labels a loop `do:`, which takes them.
- **An async use inside a function that isn't async** is built as a function and not awaited, as at the top level, with a warning at the use.
- **A `get interface` that is only `return` of an expression** is written in place as one expression.
- **`object`** takes no `null`, and no array or typed array, since arrays have a type of their own (the user's addition). Functions are `function`.

Decided 2027-01-01, when the user re-read the examples:

- **The examples' types were wrong.** `gets(json of catalog)` filled a `string` slot with a name; by its type, the use would be `gets('json' of catalog)`. The rule that let a name match a string is gone, and `gets` takes words instead: `abstract type(text|json)`.
- **Every slot is `abstract` and a name, then its shape:** words `(y|z)`, a type `:y`, a class `:object<z>`, and values `=(y|z)`, in that order, as many as it needs; with no shape, any expression. A bare word or a punctuator in the header is written by the caller as it is, and a slot's shape ends at the first token that can't go on with it.
- **`void`** is the type of a slot whose value is never read: the caller's name is all it wants, "as a pointer".
- **A name slot stands for the caller's word** wherever public code writes its name as a name, after a dot too: `r.type()` is `r.json()`.
- **A value private code needs, which only the running script has,** stays `undefined` (the user: "Stay undefined"), and a definition that needs it checks, as `squares` does. Making the read itself a `SyntaxError` was weighed and not taken.

## Phases

Decided 2027-01-01, when the user chose two of four directions put to them, **build phase 1** and **definitions in ESX files**, and then answered phase 2's questions. Not taken: a standard library of statements, and uses as expressions.

1. **Phase 1** is the proposal as written: `.bsl` libraries, the slots and their shapes, private code run while compiling, public code written out, both builds of a use (in place and `implements function`). It is built.
2. **Phase 2: definitions in ESX files.** A definition may be written in an ESX file, and used there; exported, it can be used by other files too.

   ```javascript
   // report.esx.js
   export native timed(abstract label:string) {
       public interface {
           const #started = Date.now();

           try {
               do;
           } finally {
               console.log(label + ': ' + (Date.now() - #started) + ' ms');
           }
       }
   }

   timed('the report') {
       writeReport();
   }

   // main.esx.js
   "use ./report.esx.js";

   timed('the summary') {
       writeSummary();
   }
   ```

   - **Where:** at the top level of the file, before its first use there, since the parser must know a statement before it reads a use of it.
   - **Its reach:** the rest of its file, and, with `export native`, any file that loads it.
   - **Loading another file's:** by a directive in the loading file's prologue, `"use ./report.esx.js"`, as a `.bsl` is loaded. The parser reads that file's exported definitions, not its code, before the loading file's own; loading it this way does not import it.
   - **In the compiled file:** nothing. A definition is read while compiling and leaves nothing behind, as a library's definitions leave only the uses' expansions.

## Open questions

None.

## History

- **First put** on 2026-12-29 as `[gets(abstract of promise:object<Promise>)] { … }`, with a sketch of the code a use is written out as.
- **The brackets** became `native gets(…)`: `[gets(x)]` with `{` on the next line is valid JavaScript today (an array, then a block), so the brackets alone would have changed what an existing program means.
- **Pasting text** (`implements do.content`) was set aside for `do;`, which keeps the body's names apart from the definition's and keeps its lines for errors.
- **Writing a use out in place,** with renamed names, was weighed and first set aside for a function call, with no `break` or `continue` out of the body. The labeled block that would do it came up as the user asked whether one could; it came back as a flag for how a use is built, and then as the default, with `implements function` for a function call.
- **Importing a statement** with `import` was weighed. A directive was chosen, since the parser must know a statement before it reads the code that uses it.
- **A use that doesn't fit, read as a function call,** was turned down: a name has one meaning.
- **A `public` inside a private interface** was first written as ignored, then refused, as baseline refuses other forms that could only do nothing.
- **A `value` that can't be worked out** was weighed as a missing property, so `'value' in slot` would tell; `undefined` was chosen.
- **A `using` statement** (load a file from a URL or a path, run the body, close the file) came as a proof of concept, and brought unions and `#` names. It is not one of the examples, since `URL` and `File` aren't there to run it, and its name is now refused.
- **The `#` names** were first nanoids drawn at random; they became hashed, so a compiled copy stays the same from one compile to the next.
- **`string<URL|File>`,** a string checked by its shape, was weighed and dropped as too complex: `<…>` names classes, after `object` only.
- **The case studies** (2027-01-01) wrote five definitions out both ways by hand and timed them compiled. They bore out in place as the default, and raised four questions: `retry`, whose loop is not the caller's, took the caller's `break` and `continue`; no rule covered an async use in a function that isn't async; a one-`return` `get` could be an expression; and `object` left `null` open. The proposal went back to draft for them. The user took all four recommendations the same day, with one change: `object` was to take arrays, and takes none, since arrays have a type of their own. It was planning again.
- **Slots, first written two ways.** An abstract slot took a literal, checked while compiling; a lone one was named `abstract`, and a `string` one took a name as the string it spells, so `json` filled `abstract:string=("text"|"json")`. A word with a type, such as `promise:object<Promise>`, took an expression. Outside a declaration, an abstract was the caller's word as a string, so `gets` read the body with `r[abstract]()`. Re-reading the examples (2027-01-01), the user found their types wrong: by its type, `gets(json of catalog)` should have been `gets('json' of catalog)`. The user first put `enum(text|json)` for a slot of words, then the form the file follows now: every slot `abstract` and named, with words, a type, a class and values as its shape, and `void` for a name whose value is never read. The lone unnamed `abstract` went with it, since `abstract of` would now name a slot `of`. The proposal went back to draft for the one question the change raised, whether a `value` private code needs but can't have should stay `undefined`; the user kept it so the same day, and it was planning again.

- **2027-01-01:** [`native` functions](native.md) and [`abstract` classes](abstract.md) were dropped, so `native` and `abstract` each mean one thing again: a definition's header and a slot. Their two lines under Known issues went.

- **2027-01-01:** the user chose the next directions out of four put to them: build phase 1, the proposal as written, and add phase 2, definitions in ESX files. Its three questions were answered the same day: at the top level before the first use, as recommended; exportable too, where the recommendation had kept a definition to its own file, with a directive to load another file's (recommended, over an `import`, as for `.bsl` libraries); and nothing left in the compiled file, as recommended.

- **2027-01-01:** phase 1 was built, as written. Building it added three things the file didn't say: an error that a definition in an ordinary file belongs in a library, rather than the `Expected ';'` such a line gave before; an error that says why a `break` or `continue` can't leave the body of a use built as a function, where the one before said only that it wasn't inside a loop; and a known issue, that a compiled copy is made again when its file changes but not when a library it loads does (`docs/CONTRACT.md` §4). Phase 2 is planning.

- **2027-01-02:** the user weighed other extensions for a library: `._js`, `.js_`, `.basel`, `.baseln`, `.bsln`, `.jsb` and `.jsl`. Each was compared on three points: not ending in `.js`, which `xscript //C` would compile and Windows Script Host would run; not belonging to another format (`.js_` is Windows setup media's name for a compressed `.js`, and `.jsl` is JMP's scripting language); and GitHub's highlighting, which reads `.jsb` and `._js` as JavaScript. The user kept `.bsl`, although 1C:Enterprise's language uses it too, and GitHub highlights a `.bsl` file as that language.
