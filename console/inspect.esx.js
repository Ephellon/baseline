// inspect.esx.js
// Turns any value into a short, readable, optionally colored description: the
// console's "generic JavaScript object formatting" and "optimally useful formatting"
// (Console Standard §2.3 Printer, https://console.spec.whatwg.org/#printer), which
// the standard leaves to the implementation.
//
// A description shows what a value is first (its type, size or name), then a
// preview of its contents, with long lists and strings cut short. Values the core
// rules do not know, such as COM objects, are described by describers registered
// from other modules, or by a value's own [INSPECT] method.

import { paint, styleParameters } from './ansi.esx.js';

// INSPECT names the method a value can define to describe itself: value[INSPECT](context).
export const INSPECT = Symbol.for('console.inspect');

// describers are tried in order before the core rules. Each is
// { test(value) → boolean, describe(value, context) → string }; a describer whose
// test or describe throws is skipped.
export const describers = [];

// DEFAULTS are the options inspect() uses for each one the caller leaves out.
export const DEFAULTS = {
    depth:               2       // levels of nesting described below the top value; null for all
    , colors:            false   // style the description with SGR sequences
    , showHidden:        false   // include non-enumerable own properties
    , sorted:            true    // list object keys in code-unit order
    , pretty:            false   // one member per line
    , body:              false   // show a top-level function's source text
    , docs:              false   // show the description in a function's return annotation
    , maxItems:          10      // elements, entries or keys shown per object
    , maxTypedItems:     16      // elements shown per typed array
    , maxNamespaceItems: 20      // members shown per namespace object (Math, JSON, …)
    , maxStringLength:   25      // a nested string longer than this is shortened
    , indent:            '  '    // one level of indentation in pretty output
};

// THEME maps each part of a description to its style (see ansi.esx.js styleParameters).
const THEME = {
    'string':      'green'
    , 'number':    'orange'
    , 'bigint':    'italic orange'
    , 'boolean':   'orange'
    , 'null':      'yellow'
    , 'undefined': 'darkgray'
    , 'symbol':    'italic blue'
    , 'name':      'blue'
    , 'key':       'green'
    , 'special':   'darkgray'
    , 'function':  'purple'
    , 'regexp':    'green'
    , 'flags':     'blue'
    , 'date':      'magenta'
    , 'error':     'red'
    , 'host':      'magenta'
    , 'byte':      'red'
    , 'negative':  'cyan'
};

// IDENTIFIER matches a property name that needs no quotes.
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

// ESCAPED matches every character a quoted string shows as an escape.
const ESCAPED = /["\\\x00-\x1F\x7F-\x9F\u2028\u2029]/g;

// ESCAPES gives the short escapes; other characters in ESCAPED use \xNN or \uNNNN.
const ESCAPES = {
    '"':    '\\"'
    , '\\': '\\\\'
    , '\b': '\\b'
    , '\t': '\\t'
    , '\n': '\\n'
    , '\f': '\\f'
    , '\r': '\\r'
};

// NAMESPACES are the built-in objects that are not instances of anything: their
// members are listed as a namespace's, non-enumerable ones included.
const NAMESPACES = ['Math', 'JSON', 'Reflect', 'Atomics', 'Intl', 'console'];

/*
 * inspect
 * Describes a value.
 *
 * Input:  value   — anything
 *         options — any of DEFAULTS' keys
 * Output: the description
 *
 * Example: inspect({ b: [1, 2], a: "x" })  →  '{ a: "x", b: Array(2) [1, 2] }'
 */
export function inspect(value /*:any*/, options /*:?object*/) /*:string*/ {
    const state = {
        settings:    Object.assign({}, DEFAULTS, options)
        , ancestors: []
        , circular:  new Map()
    };

    // A depth of null describes every level, as in Node.
    if(state.settings.depth === null)
        state.settings.depth = Infinity;

    return describe(value, state, 0);
}

/*
 * tint
 * Styles text as one part of a description (a THEME key), when colors are on.
 */
function tint(text /*:string*/, role /*:string*/, state /*:object*/) /*:string*/ {
    return state.settings.colors
        ? paint(text, styleParameters(THEME[role]))
        : text;
}

/*
 * attempt
 * Runs a read that may throw (a getter, a proxy trap, a COM property) and returns its
 * result, or the fallback when it throws.
 */
function attempt(read /*:function*/, fallback /*:any*/) /*:any*/ {
    try {
        return read();
    } catch(error) {
        return fallback;
    }
}

/*
 * quote
 * Writes a string as a double-quoted literal with every control character escaped,
 * so a nested string can never move the cursor or restyle the terminal.
 */
export function quote(text /*:string*/) /*:string*/ {
    return '"' + text.replace(ESCAPED, function($0, $$, $_) {
        const code = $0.charCodeAt(0);

        if(Object.prototype.hasOwnProperty.call(ESCAPES, $0))
            return ESCAPES[$0];

        return code > 0xFF
            ? '\\u' + code.toString(16).toUpperCase().padStart(4, '0')
            : '\\x' + code.toString(16).toUpperCase().padStart(2, '0');
    }) + '"';
}

/*
 * shorten
 * Cuts a nested string's middle out when it is longer than maxStringLength, keeping
 * ten characters at each end.
 */
function shorten(text /*:string*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    return depth > 0 && text.length > state.settings.maxStringLength
        ? text.slice(0, 10) + "…" + text.slice(-10)
        : text;
}

/*
 * describeNumber
 * A number, with negative zero shown as -0 (String(-0) is "0").
 */
function describeNumber(value /*:number*/, state /*:object*/) /*:string*/ {
    return tint(Object.is(value, -0) ? '-0' : String(value), 'number', state);
}

/*
 * describe
 * Describes one value at a nesting depth. Primitives are described directly;
 * objects go through the circularity check, the describers, a value's own
 * [INSPECT] method, then the core rules.
 */
function describe(value /*:any*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    switch(typeof value) {
        case 'string': {
            return tint(quote(shorten(value, state, depth)), 'string', state)
        }

        case 'number': {
            return describeNumber(value, state)
        }

        case 'bigint': {
            return tint(String(value) + 'n', 'bigint', state)
        }

        case 'boolean': {
            return tint(String(value), 'boolean', state)
        }

        // String(), not value.toString(): under "ban assists", which the apps build with,
        // baseline's compiled symbol.toString() returns the symbol's internal key.
        case 'symbol': {
            return tint(String(value), 'symbol', state)
        }

        case 'undefined': {
            return tint('undefined', 'undefined', state)
        }

        // JScript: a COM member that cannot be read as a value
        case 'unknown': {
            return tint("[unknown]", 'special', state)
        }

        // JScript: a COM date (VT_DATE)
        case 'date': {
            return describeDate(new Date(value), state)
        }
    } // :switch typeof value

    if(value === null)
        return tint('null', 'null', state);

    if(state.ancestors.includes(value)) {
        if(!state.circular.has(value))
            state.circular.set(value, state.circular.size + 1);

        return tint("[Circular *" + state.circular.get(value) + "]", 'special', state);
    }

    state.ancestors.push(value);

    let text;

    try {
        text = describeObject(value, state, depth);
    } finally {
        state.ancestors.pop();
    }

    return state.circular.has(value)
        ? tint("<ref *" + state.circular.get(value) + ">", 'special', state) + ' ' + text
        : text;
}

/*
 * contextFor
 * The helpers a describer or [INSPECT] method gets for describing a value at a depth:
 * describe a child one level deeper, run the core rules on the value itself, style
 * text, quote a string, and lay out a list of members.
 */
function contextFor(state /*:object*/, depth /*:number*/) /*:object*/ {
    return {
        depth
        , settings: state.settings
        , inspect:  (child) => describe(child, state, depth + 1)
        , generic:  (value) => describeBuiltin(value, state, depth)
        , tint:     (text, role) => tint(text, role, state)
        , quote:    (text) => tint(quote(shorten(text, state, depth + 1)), 'string', state)
        , list:     (open, items, close) => enclose(open, items, close, state, depth)
        , tooDeep:  () => depth > state.settings.depth
    };
}

/*
 * describeObject
 * Describes an object or function: a matching describer first, then the value's own
 * [INSPECT] method, then the core rules.
 */
function describeObject(value /*:object*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const context = contextFor(state, depth);

    trying: for(const describer of describers) {
        const text = attempt(() => describer.test(value) ? describer.describe(value, context) : null, null);

        if(typeof text === 'string')
            return text;
    } // :trying

    const custom = attempt(() => value[INSPECT], null);

    if(typeof custom === 'function') {
        const text = attempt(() => custom.call(value, context), null);

        if(typeof text === 'string')
            return text;
    }

    return describeBuiltin(value, state, depth);
}

/*
 * isHost
 * Whether a value is a host (COM) object. Under JScript those are objects that do not
 * inherit from Object.prototype yet have a prototype, so they are neither ordinary
 * objects nor null-prototype ones; String() on them throws.
 */
export function isHost(value /*:any*/) /*:boolean*/ {
    return true
        && typeof value === 'object'
        && value !== null
        && !(value instanceof Object)
        && attempt(() => Object.getPrototypeOf(value) !== null, false);
}

/*
 * constructorName
 * The name of the constructor whose prototype an object inherits from, or null for an
 * object with no prototype or an unnamed constructor.
 */
function constructorName(value /*:object*/) /*:?string*/ {
    return attempt(() => {
        const proto = Object.getPrototypeOf(value);

        if(proto === null)
            return null;

        const maker = proto.constructor;

        return typeof maker === 'function' && typeof maker.name === 'string' && maker.name !== ''
            ? maker.name
            : null;
    }, null);
}

/*
 * tagOf
 * The class string Object.prototype.toString reports, e.g. "Map" for "[object Map]".
 */
function tagOf(value /*:object*/) /*:string*/ {
    return attempt(() => Object.prototype.toString.call(value).slice(8, -1), 'Object');
}

/*
 * describeBuiltin
 * The core rules, by kind of object.
 */
function describeBuiltin(value /*:object*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const tag = tagOf(value);

    if(isHost(value))
        return tint('#', 'host', state) + tint("Object", 'name', state);

    if(typeof value === 'function')
        return describeFunction(value, state, depth);

    if(Array.isArray(value))
        return describeArray(value, state, depth);

    if(typeof ArrayBuffer === 'function' && ArrayBuffer.isView(value))
        return value instanceof DataView
            ? describeDataView(value, state, depth)
            : describeTyped(value, state, depth);

    if(typeof ArrayBuffer === 'function' && value instanceof ArrayBuffer)
        return describeBuffer(value, state, depth);

    if(value instanceof Map || value instanceof Set)
        return describeCollection(value, state, depth);

    if(value instanceof WeakMap || value instanceof WeakSet)
        return tint(constructorName(value) ?? tag, 'name', state) + ' ' + tint("{ <items unknown> }", 'special', state);

    if(value instanceof Error)
        return describeError(value, state, depth);

    if(value instanceof RegExp)
        return describeRegExp(value, state, depth);

    if(value instanceof Date)
        return describeDate(value, state);

    if(value instanceof Promise)
        return describePromise(value, state, depth);

    if(tag === 'Arguments')
        return tint("[Arguments]", 'name', state) + ' ' + describeArray(Array.from(value), state, depth).replace(/^\S+ /, '');

    if(false
        || value instanceof Number
        || value instanceof String
        || value instanceof Boolean
        || tag === 'Symbol'
        || tag === 'BigInt'
    )
        return describeBoxed(value, tag, state, depth);

    if(value === globalThis || NAMESPACES.includes(attempt(() => value[Symbol.toStringTag], null)))
        return describeNamespace(value, state, depth);

    return describePlain(value, state, depth);
}

/*
 * memberKeys
 * An object's own keys to list: its enumerable string keys (every string key with
 * showHidden, or when all is set), sorted when the settings say so, then its
 * enumerable symbol keys. keep, when given, filters the string keys before they are
 * sorted, so an array's index keys are dropped without sorting them first.
 */
function memberKeys(value /*:object*/, state /*:object*/, all /*:?boolean*/, keep /*:?function*/) /*:Array*/ {
    const hidden  = all || state.settings.showHidden
        , listed  = attempt(() => hidden ? Object.getOwnPropertyNames(value) : Object.keys(value), [])
        , names   = keep ? listed.filter(keep) : listed
        , symbols = attempt(() => Object.getOwnPropertySymbols(value), []).filter((symbol) => {
            // The descriptor, not propertyIsEnumerable: under baseline the latter is
            // JScript's own, which sees every property as enumerable (CONTRACT D2, D34).
            return hidden || attempt(() => Object.getOwnPropertyDescriptor(value, symbol).enumerable, false);
        });

    if(state.settings.sorted)
        names.sort();

    return names.concat(symbols);
}

/*
 * isIndexKey
 * Whether a property key is an array index ("0", "1", …, never "01" or "-1").
 */
function isIndexKey(key /*:string*/) /*:boolean*/ {
    return /^(0|[1-9]\d*)$/.test(key);
}

/*
 * describeKey
 * A property key: bare when it is an identifier, quoted otherwise, [Symbol(…)] for a symbol.
 */
function describeKey(key /*:string|symbol*/, state /*:object*/) /*:string*/ {
    if(typeof key === 'symbol')
        return '[' + tint(String(key), 'symbol', state) + ']';

    return tint(IDENTIFIER.test(key) ? key : quote(key), 'key', state);
}

/*
 * describeMember
 * One property as "key: value". An accessor is shown as [Getter], [Setter] or
 * [Getter/Setter] without being called, since a getter can run any code.
 */
function describeMember(value /*:object*/, key /*:string|symbol*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const descriptor = attempt(() => Object.getOwnPropertyDescriptor(value, key), null)
        , label      = describeKey(key, state) + ': ';

    if(descriptor == null)
        return label + tint("[unreadable]", 'special', state);

    if(descriptor.get || descriptor.set) {
        const kind = descriptor.get && descriptor.set
            ? "[Getter/Setter]"
            : descriptor.get
                ? "[Getter]"
                : "[Setter]";

        return label + tint(kind, 'special', state);
    }

    return label + describe(descriptor.value, state, depth + 1);
}

/*
 * more
 * The note that ends a list cut short: "… 5 more".
 */
function more(count /*:number*/, state /*:object*/) /*:string*/ {
    return tint("… " + count + " more", 'special', state);
}

/*
 * enclose
 * Lays out a list of member descriptions between brackets: on one line, padded inside
 * braces ("{ a, b }") and not inside square brackets ("[a, b]"), or one member per
 * line in pretty mode.
 */
function enclose(open /*:string*/, items /*:Array*/, close /*:string*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    if(items.length === 0)
        return open + close;

    if(state.settings.pretty) {
        const inner = state.settings.indent.repeat(depth + 1)
            , outer = state.settings.indent.repeat(depth);

        return open + '\n' + inner + items.join(',\n' + inner) + '\n' + outer + close;
    }

    return open === '['
        ? open + items.join(', ') + close
        : open + ' ' + items.join(', ') + ' ' + close;
}

/*
 * describeMembers
 * The "key: value" list of an object's own keys, cut at limit with a note.
 */
function describeMembers(value /*:object*/, keys /*:Array*/, limit /*:number*/, state /*:object*/, depth /*:number*/) /*:Array*/ {
    const items = [];

    listing: for(const key of keys) {
        if(items.length === limit) {
            items.push(more(keys.length - limit, state));

            break listing;
        }

        items.push(describeMember(value, key, state, depth));
    } // :listing

    return items;
}

/*
 * describePlain
 * An ordinary object: "Name { key: value, … }", with the constructor's name for an
 * instance of a class, "[Object: null prototype]" for an object with no prototype, and
 * a Symbol.toStringTag that differs from the name in brackets. Past the depth limit
 * only "[Name]" is shown.
 */
function describePlain(value /*:object*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const name  = constructorName(value)
        , proto = attempt(() => Object.getPrototypeOf(value), void null)
        , own   = attempt(() => value[Symbol.toStringTag], null)
        , tag   = typeof own === 'string' && own !== '' && own !== name
            ? own
            : null;

    let prefix = '';

    if(proto === null)
        prefix = tint("[Object: null prototype]", 'name', state) + ' ';
    else if(name !== null && name !== 'Object')
        prefix = tint(name, 'name', state) + ' ';
    else if(tag !== null)
        prefix = tint("Object", 'name', state) + ' ';

    if(tag !== null)
        prefix += tint('[' + tag + ']', 'name', state) + ' ';

    if(depth > state.settings.depth)
        return tint('[' + (name ?? tag ?? "Object") + ']', 'name', state);

    const keys = memberKeys(value, state);

    return prefix + enclose('{', describeMembers(value, keys, state.settings.maxItems, state, depth), '}', state, depth);
}

/*
 * describeNamespace
 * A namespace object (globalThis, Math, JSON, Reflect, …): "Object [Math] { … }", with
 * its non-enumerable members too, since a namespace's members are all non-enumerable.
 */
function describeNamespace(value /*:object*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const tag = value === globalThis
        ? 'global'
        : String(value[Symbol.toStringTag]);

    if(depth > 0)
        return tint('[' + tag + ']', 'name', state);

    const keys = memberKeys(value, state, true);

    return tint("Object", 'name', state) + ' ' + tint('[' + tag + ']', 'name', state) + ' '
        + enclose('{', describeMembers(value, keys, state.settings.maxNamespaceItems, state, depth), '}', state, depth);
}

/*
 * describeBoxed
 * A primitive wrapper object: [Number: 3], [String: "abc"], [Boolean: true],
 * [Symbol: Symbol(x)], [BigInt: 5n].
 */
function describeBoxed(value /*:object*/, tag /*:string*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const kind = value instanceof Number
        ? 'Number'
        : value instanceof String
            ? 'String'
            : value instanceof Boolean
                ? 'Boolean'
                : tag;

    return tint('[' + kind + ': ', 'name', state) + describe(value.valueOf(), state, depth) + tint(']', 'name', state);
}

/*
 * describeArray
 * An array: "Array(3) [1, 2, 3]". Runs of holes show as "<2 empty items>", the list
 * stops after maxItems with a note, and own non-index properties follow the elements.
 */
function describeArray(array /*:Array*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const name   = constructorName(array) ?? 'Array'
        , length = array.length
        , head   = tint(name, 'name', state) + '(' + tint(String(length), 'name', state) + ')';

    if(depth > state.settings.depth)
        return tint('[' + name + ']', 'name', state);

    const items = [];

    let index = 0;

    elements: while(index < length) {
        if(items.length === state.settings.maxItems) {
            items.push(more(length - index, state));

            break elements;
        }

        if(!Object.prototype.hasOwnProperty.call(array, index)) {
            let end = index + 1;

            while(end < length && !Object.prototype.hasOwnProperty.call(array, end))
                ++end;

            items.push(tint("<" + (end - index) + (end - index === 1 ? " empty item>" : " empty items>"), 'special', state));
            index = end;

            continue elements;
        }

        items.push(describe(array[index], state, depth + 1));
        ++index;
    } // :elements

    const extra = memberKeys(array, state, false, (key) => !isIndexKey(key));

    return head + ' ' + enclose('[', items.concat(describeMembers(array, extra, state.settings.maxItems, state, depth)), ']', state, depth);
}

/*
 * hex
 * One integer element of a typed array as its bytes in hex, two's complement for a
 * negative value, grouped by fours: "#FF", "#ABCD_EF01".
 */
function hex(element /*:number|bigint*/, bytes /*:number*/, state /*:object*/) /*:string*/ {
    const bits = bytes * 8;

    let unsigned, negative;

    // A BigInt is read without arithmetic, which baseline does not support for
    // BigInts (docs/CONTRACT.md D5): its sign from its digits, its two's
    // complement from BigInt.asUintN.
    if(typeof element === 'bigint') {
        negative = String(element).charAt(0) === '-';
        unsigned = BigInt.asUintN(bits, element);
    } else {
        negative = element < 0;
        unsigned = negative ? element + 2 ** bits : element;
    }

    const digits = unsigned.toString(16).toUpperCase().padStart(bytes * 2, '0').replace(/[0-9A-F]{4}(?!$)/g, function($0, $$, $_) {
        return $0 + '_';
    });

    return tint('#' + digits, negative ? 'negative' : 'byte', state);
}

/*
 * describeTyped
 * A typed array: integer elements as hex bytes at the element's width, separated by
 * spaces ("Uint8Array(3) [#00 #7F #FF]"), floating-point elements as numbers, at most
 * maxTypedItems of them. An all-zero integer array is summarized: "[#00 × 1024]".
 */
function describeTyped(view /*:object*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const name    = attempt(() => view[Symbol.toStringTag], null) ?? constructorName(view) ?? 'TypedArray'
        , length  = view.length
        , bytes   = view.BYTES_PER_ELEMENT
        , integer = !/^Float/.test(name)
        , head    = tint(name, 'name', state) + '(' + tint(String(length), 'name', state) + ')';

    if(depth > state.settings.depth)
        return tint('[' + name + ']', 'name', state);

    // Compared as text, since a BigInt beside a Number throws (as in hex).
    if(true
        && integer
        && length > 1
        && view.every((element) => String(element) === '0')
    )
        return head + ' [' + tint('#' + '00'.repeat(bytes) + " × " + length, 'special', state) + ']';

    const items = [];

    elements: for(let index = 0; index < length; ++index) {
        if(index === state.settings.maxTypedItems) {
            items.push(more(length - index, state));

            break elements;
        }

        items.push(integer
            ? hex(view[index], bytes, state)
            : describeNumber(view[index], state));
    } // :elements

    return head + ' [' + items.join(integer ? ' ' : ', ') + ']';
}

/*
 * describeBuffer
 * An ArrayBuffer, shown through its bytes: "ArrayBuffer(4) [#00 #01 #02 #03]".
 */
function describeBuffer(buffer /*:object*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const name = constructorName(buffer) ?? 'ArrayBuffer';

    return describeTyped(new Uint8Array(buffer), state, depth).replace(/^.*?\(/, function($0, $$, $_) {
        return tint(name, 'name', state) + '(';
    });
}

/*
 * describeDataView
 * A DataView: "DataView { byteLength: 8, byteOffset: 0 }".
 */
function describeDataView(view /*:object*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    return tint("DataView", 'name', state) + ' ' + enclose('{', [
        describeKey('byteLength', state) + ': ' + describeNumber(view.byteLength, state)
        , describeKey('byteOffset', state) + ': ' + describeNumber(view.byteOffset, state)
    ], '}', state, depth);
}

/*
 * describeCollection
 * A Map or Set: "Map(2) { "a" => 1, "b" => 2 }", "Set(2) { 1, 2 }", read through the
 * spec's iterators, at most maxItems entries.
 */
function describeCollection(collection /*:object*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const isMap = collection instanceof Map
        , name  = constructorName(collection) ?? (isMap ? 'Map' : 'Set')
        , size  = collection.size
        , head  = tint(name, 'name', state) + '(' + tint(String(size), 'name', state) + ')';

    if(depth > state.settings.depth)
        return tint('[' + name + ']', 'name', state);

    const items = [];

    entries: for(const entry of isMap ? collection.entries() : collection.values()) {
        if(items.length === state.settings.maxItems) {
            items.push(more(size - state.settings.maxItems, state));

            break entries;
        }

        items.push(isMap
            ? describe(entry[0], state, depth + 1) + ' => ' + describe(entry[1], state, depth + 1)
            : describe(entry, state, depth + 1));
    } // :entries

    return head + ' ' + enclose('{', items, '}', state, depth);
}

/*
 * describeError
 * An error: "Name: message", then its stack when the engine keeps one, then its cause,
 * its errors (an AggregateError's) and any other own enumerable properties. Nested in
 * another value, an error shows as "[Name: message]".
 */
function describeError(error /*:object*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const name    = String(attempt(() => error.name, null) ?? constructorName(error) ?? "Error")
        , message = attempt(() => error.message, '')
        , stack   = attempt(() => error.stack, null)
        , head    = message === '' || message == null
            ? name
            : name + ': ' + message;

    if(depth > 0)
        return tint('[' + head + ']', 'error', state);

    let text = typeof stack === 'string' && stack.startsWith(head)
        ? tint(head, 'error', state) + stack.slice(head.length)
        : typeof stack === 'string' && stack !== ''
            ? tint(head, 'error', state) + '\n' + stack
            : tint(head, 'error', state);

    const SKIPPED = ['name', 'message', 'stack', 'number', 'description', 'cause', 'errors'];

    const extra = memberKeys(error, state).filter((key) => !SKIPPED.includes(key))
        , items = describeMembers(error, extra, state.settings.maxItems, state, depth);

    if(attempt(() => Object.prototype.hasOwnProperty.call(error, 'cause'), false))
        items.push(tint("[cause]", 'key', state) + ': ' + describe(error.cause, state, depth + 1));

    if(error instanceof AggregateError)
        items.push(tint("[errors]", 'key', state) + ': ' + describe(error.errors, state, depth + 1));

    if(items.length > 0)
        text += ' ' + enclose('{', items, '}', state, depth);

    return text;
}

/*
 * describeRegExp
 * A regular expression: its source in green and its flags in blue. A nested one longer
 * than maxStringLength is shortened like a string.
 */
function describeRegExp(pattern /*:object*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const source = '/' + shorten(pattern.source, state, depth) + '/';

    return tint(source, 'regexp', state) + tint(pattern.flags, 'flags', state);
}

/*
 * describeDate
 * A date as its ISO 8601 string (UTC), or "Invalid Date".
 */
function describeDate(date /*:object*/, state /*:object*/) /*:string*/ {
    const time = date.getTime();

    return tint(time !== time ? "Invalid Date" : date.toISOString(), 'date', state);
}

/*
 * promiseState
 * A promise's { state, value } from baseline's runtime (baseline.promiseState), or
 * null where the engine offers no way to read it.
 */
function promiseState(promise /*:object*/) /*:?object*/ {
    return attempt(() => {
        const runtime = globalThis.baseline;

        return runtime != null && typeof runtime.promiseState === 'function'
            ? runtime.promiseState(promise)
            : null;
    }, null);
}

/*
 * describePromise
 * A promise: "Promise { <pending> }", "Promise { value }" or
 * "Promise { <rejected> reason }"; "Promise { <unknown> }" where the engine does not
 * let its state be read.
 */
function describePromise(promise /*:object*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const status = promiseState(promise)
        , head   = tint(constructorName(promise) ?? "Promise", 'name', state);

    if(depth > state.settings.depth)
        return tint("[Promise]", 'name', state);

    switch(status === null ? null : status.state) {
        case 'pending': {
            return head + ' ' + enclose('{', [tint("<pending>", 'special', state)], '}', state, depth)
        }

        case 'fulfilled': {
            return head + ' ' + enclose('{', [describe(status.value, state, depth + 1)], '}', state, depth)
        }

        case 'rejected': {
            return head + ' ' + enclose('{', [tint("<rejected>", 'special', state) + ' ' + describe(status.value, state, depth + 1)], '}', state, depth)
        }
    } // switch status.state

    return head + ' ' + enclose('{', [tint("<unknown>", 'special', state)], '}', state, depth);
}

/*
 * matchingParen
 * The index of the ")" that closes the "(" at start, skipping nested brackets, strings
 * and comments; -1 when there is none.
 */
function matchingParen(source /*:string*/, start /*:number*/) /*:number*/ {
    let level = 0;

    scanning: for(let index = start; index < source.length; ++index) {
        const char = source.charAt(index);

        if(char === '/' && source.charAt(index + 1) === '*') {
            const end = source.indexOf('*/', index + 2);

            if(end < 0)
                return -1;

            index = end + 1;

            continue scanning;
        }

        if(false
            || char === '"'
            || char === "'"
            || char === '`'
        ) {
            scan: for(++index; index < source.length; ++index) {
                if(source.charAt(index) === '\\') {
                    ++index;

                    continue scan;
                }

                if(source.charAt(index) === char)
                    break scan;
            } // :scanning | scan

            continue scanning;
        }

        if(false
            || char === '('
            || char === '['
            || char === '{'
        )
            ++level;
        else if(false
            || char === ')'
            || char === ']'
            || char === '}'
        )
            --level;

        if(level === 0)
            return index;
    } // :scanning

    return -1;
}

/*
 * readSignature
 * Reads a function's parameters, and the type and description of its return
 * annotation, from its source text, using the type-comment convention of the
 * style guide: a parameter followed by the comment ":number" reads as "a:number", and
 * a comment ":string | Adds two numbers" after the parameter list gives the return
 * type "string" and the description "Adds two numbers". Source text the reader
 * cannot follow gives empty parts.
 *
 * Output: { params, returns, description }
 */
function readSignature(source /*:string*/) /*:object*/ {
    const signature = { params: '', returns: '', description: '' }
        , arrow     = /^\s*(?:async\s+)?([A-Za-z_$][\w$]*)\s*=>/.exec(source);

    if(arrow != null) {
        signature.params = arrow[1];

        return signature;
    }

    const open  = source.indexOf('(')
        , close = open < 0 ? -1 : matchingParen(source, open);

    if(close < 0)
        return signature;

    signature.params = source.slice(open + 1, close)
        .replace(/\s*\/\*:([^*]*)\*\//g, function($0, $1, $$, $_) { return ':' + $1.trim() })
        .replace(/\/\*[^]*?\*\/|\/\/[^\n]*/g, '')
        .replace(/\s+/g, ' ')
        .trim();

    const annotation = /^\s*\/\*:([^*]*)\*\//.exec(source.slice(close + 1));

    if(annotation != null) {
        const bar = annotation[1].indexOf('|');

        signature.returns     = (bar < 0 ? annotation[1] : annotation[1].slice(0, bar)).trim();
        signature.description = bar < 0 ? '' : annotation[1].slice(bar + 1).trim();
    }

    return signature;
}

/*
 * describeFunction
 * A function: "ƒ name(a:number, b) → string", with "ƒ*" for a generator, "async ƒ" for
 * an async function and "class Name" for a class written as one. A native function
 * adds "{ [native code] }"; with the body setting a top-level function adds its source
 * text, and with the docs setting the description from its return annotation. Own
 * properties follow in braces.
 *
 * Code baseline compiled keeps no source text of its own (CONTRACT §1), so such a
 * function shows only the parameters its compiled form still names.
 */
function describeFunction(fn /*:function*/, state /*:object*/, depth /*:number*/) /*:string*/ {
    const source = attempt(() => Function.prototype.toString.call(fn), '')
        , name   = attempt(() => fn.name, '') || "(anonymous)"
        , tag    = tagOf(fn)
        , native = /\{\s*\[native code\]\s*\}\s*$/.test(source);

    let text;

    if(/^class\b/.test(source)) {
        const parent = attempt(() => Object.getPrototypeOf(fn), null)
            , base   = typeof parent === 'function' && parent !== Function.prototype ? attempt(() => parent.name, '') : '';

        text = tint("class", 'function', state) + ' ' + tint(name, 'name', state)
            + (base ? ' ' + tint("extends", 'function', state) + ' ' + tint(base, 'name', state) : '');
    } else {
        const signature = readSignature(source)
            , marker    = (tag.startsWith('Async') ? "async " : '') + (tag.endsWith('GeneratorFunction') ? "ƒ*" : "ƒ");

        text = tint(marker, 'function', state) + ' ' + tint(name, 'name', state) + '(' + signature.params + ')';

        if(signature.returns !== '')
            text += " → " + signature.returns;

        if(native && depth === 0)
            text += ' ' + tint("{ [native code] }", 'special', state);
        else if(state.settings.body && depth === 0)
            text += ' ' + tint(source.slice(source.indexOf('{')), 'special', state);

        if(true
            && state.settings.docs
            && depth === 0
            && signature.description !== ''
        )
            text += '\n' + state.settings.indent + tint(signature.description, 'special', state);
    }

    const keys = memberKeys(fn, state).filter((key) => key !== 'prototype');

    if(keys.length === 0)
        return text;

    if(depth > state.settings.depth)
        return text + ' ' + tint("{ … }", 'special', state);

    return text + ' ' + enclose('{', describeMembers(fn, keys, state.settings.maxItems, state, depth), '}', state, depth);
}
