// describe.js
// Turns values into one line of ASCII text, identically in every engine the tests
// run on (Node and JScript). It is loaded natively, never through baseline.
//
// Fixtures should log primitives, arrays and plain data objects. An object with
// getters or Symbol-keyed properties reads differently in native JScript code
// (CONTRACT.md D1), so log the property values instead of the object itself.

var describe = (function() {
    var MAX_DEPTH = 4
        , toString = Object.prototype.toString
        , hasOwn   = Object.prototype.hasOwnProperty;

    /*
     * quote
     * Writes a string as a double-quoted literal in printable ASCII. Quotes,
     * backslashes and every character outside 0x20-0x7E are escaped, so output
     * survives any console code page.
     */
    function quote(text /*:string*/) /*:string*/ {
        var out = '"';

        characters: for(var index = 0, code; index < text.length; ++index) {
            code = text.charCodeAt(index);

            if(code === 0x22 /* '"' */ || code === 0x5C /* '\' */) {
                out += '\\' + text.charAt(index)
            } else if(code < 0x20 /* <SP> */ || code > 0x7E /* '~' */) {
                out += '\\u' + ('0000' + code.toString(16).toUpperCase()).slice(-4)
            } else {
                out += text.charAt(index)
            }
        }

        return out + '"';
    }

    /*
     * describeObject
     * Arrays list their elements (holes shown as <hole>); errors show only their
     * name, because message text is not part of observable behavior (CONTRACT.md §1);
     * other objects list own enumerable keys in sorted order, so engines that
     * enumerate in different orders still agree.
     */
    function describeObject(value /*:object*/, depth /*:number*/, seen /*:Array*/) /*:string*/ {
        var parts = []
            , keys = [];

        if(toString.call(value) === '[object Array]') {
            characters: for(var index = 0; index < value.length; ++index)
                parts.push(index in value ? describeValue(value[index], depth + 1, seen) : '<hole>');

            return '[' + parts.join(', ') + ']';
        }

        if(value instanceof Error)
            return '<' + value.name + '>';

        value_keys: for(var key in value)
            if(hasOwn.call(value, key))
                keys.push(key);

        keys.sort();

        keys: for(var position = 0; position < keys.length; ++position)
            parts.push(quote(keys[position]) + ': ' + describeValue(value[keys[position]], depth + 1, seen));

        return parts.length
            ? '{ ' + parts.join(', ') + ' }'
            : '{}';
    }

    /*
     * describeValue
     * Dispatches on typeof. 'bigint' and 'symbol' only occur in the reference
     * engines; fixtures log String(value) for those instead.
     */
    function describeValue(value /*:any*/, depth /*:number*/, seen /*:Array*/) /*:string*/ {
        var text;

        if(value === null)
            return 'null';

        switch(typeof value) {
            case 'undefined': {
                return 'undefined'
            } break;

            case 'boolean': {
                return value ? 'true' : 'false'
            } break;

            case 'number': {
                return (value === 0 && 1 / value < 0) ? '-0' : String(value)
            } break;

            case 'string': {
                return quote(value)
            } break;

            case 'function': {
                return 'function'
            } break;

            case 'bigint': {
                return String(value) + 'n'
            } break;

            case 'symbol': {
                return 'symbol'
            } break;
        } // :switch typeof value

        if(depth >= MAX_DEPTH)
            return '...';

        seen: for(var index = 0; index < seen.length; ++index)
            if(seen[index] === value)
                return '<cycle>';

        seen.push(value);
        text = describeObject(value, depth, seen);
        seen.pop();

        return text;
    }

    return function(value /*:any*/) /*:string*/ {
        return describeValue(value, 0, []);
    };
})();

/*
 * makeLog
 * Builds the fixtures' log() function: each argument is described and the results
 * are joined with spaces into one line, which is handed to emit.
 */
function makeLog(emit /*:function*/) /*:function*/ {
    return function() {
        var parts = [];

        args: for(var index = 0; index < arguments.length; ++index)
            parts.push(describe(arguments[index]));

        emit(parts.join(' '));
    };
}
