(function(global) {
    var globalName = global.globalThis === global && global.globalThis !== void null && global.globalThis !== null
        ? 'globalThis'
        : global.global === global && global.global !== void null && global.global !== null
            ? 'global'
            : global.self === global && global.self !== void null && global.self !== null
                ? 'self'
                : global.window === global && global.window !== void null && global.window !== null
                    ? 'window'
                    : 'this';

    var globalTemp = new String('__TEMP_' + randomNanoID(8) + '__');
    globalTemp.full = [globalName, globalTemp].join('.');
    global[globalTemp] = void null;

    var globalTimers = new String('__TIMERS_' + randomNanoID(8) + '__');
    globalTimers.full = [globalName, globalTimers].join('.');
    global[globalTimers] = [];

    var globalTimerId = new String('__TIMER_ID_' + randomNanoID(8) + '__');
    globalTimerId.full = [globalName, globalTimerId].join('.');
    global[globalTimerId] = 0;

    var globalEmptyTimerQueue = new String('__EMPTY_TIMER_QUEUE_' + randomNanoID(8) + '__');
    globalEmptyTimerQueue.full = [globalName, globalEmptyTimerQueue].join('.');
    global[globalEmptyTimerQueue] = (global[globalEmptyTimerQueue] != null)
        ? global[globalEmptyTimerQueue]
        : function() /*:void*/ {
            var now = Date.now();

            for(var index = 0, complete = 0, TIMERS = global[globalTimers]; index < TIMERS.length && complete++ < 30; ++index) {
                var timer = TIMERS[index];

                if(now >= timer.time) {
                    try {
                        timer.callback.apply(timer.self, timer.arguments);
                    } catch(error) {
                        // Ignore errors here...
                    }

                    if(timer.interval > 0)
                        timer.time = now + timer.interval;
                    else
                        TIMERS.splice(index--, 1);
                }
            }
        };

    var stringify = (global.JSON != null) && (JSON.stringify != null)
        ? JSON.stringify
        : function stringify(obj) {
            if (obj === null) return 'null';
            if (typeof obj === 'string') return ['"', obj.replace(/"/g, '\\"'), '"'].join('');
            if (typeof obj !== 'object') return String(obj);

            var isArr = Array.isArray(obj);
            var results = [];

            for (var key in obj) {
                var val = stringify(obj[key]);

                if (val !== void null)
                    results.push(isArr? val: [stringify(key), val].join(':'));
            }

            return (isArr
                ? ['[', results.join(','), ']']
                : ['{', results.join(','), '}']
            ).join('');
        };

    var __USING__
        , __OPTIONS__ = {
            treat_nan_as_undefined: false
            , allow_proposals: true
            , automatically_dispose_using: true
            , include_headers_and_footers: true
            , explicitly_assign_top_scope_to_global: false
        }
        , __DELIMITER__ = '«' + randomNanoID(64) + '»';

    function imul(x/*:number*/ , y/*:number*/) /*:number | Returns the 32-bit multiplication of x and y*/ {
        x = +x;
        y = +y;

        var U = 0xFFFF
            , X = x & U
            , Y = y & U;

        return 0 | X * Y + ((U & x >>> 16) * Y + X * (U & y >>> 16) << 16 >>> 0)
    }

    /**
     * Returns a cyrb53 hash from the input.
     * @author {@link https://stackoverflow.com/users/1480391/yves-m @Yves M.}
     *
     * @param  {string} string              The input to hash
     * @param  {number<integer>} [seed = 0] The hasing seed
     * @param  {number<integer>} [skip = 0] How many characters should be skipped per increment
     * @return {string}                     53-bit hash
     */
    function cyrb53(string, seed, skip) {
        string = string + '';
        seed = seed | 0;
        skip = skip | 0;

        var H1 = 0xDEADBEEF ^ seed,
            H2 = 0x41C6CE57 ^ seed;

        for(var i = 0, char; i < string.length; i += 1 + skip) {
            char = string.charCodeAt(i);

            H1 = imul(H1 ^ char, 0x9E3779B1);
            H2 = imul(H2 ^ char, 0x5F356495);
        }

        H1 = imul(H1 ^ (H1 >>> 16), 0x85EBCA6B) ^ imul(H2 ^ (H2 >>> 13), 0xC2B2AE35);
        H2 = imul(H2 ^ (H2 >>> 16), 0x85EBCA6B) ^ imul(H1 ^ (H1 >>> 13), 0xC2B2AE35);

        return (0x100000000 * (0x1FFFFF & H2) + (H1 >>> 0)).toString(16);
    }

    /**
     * Returns a UUID-like hash from the input.
     *
     * @param  {string} [key = ""]              The input to generate the hash from
     * @param  {boolean} [traceable = false]    Whether or not the UUID should be traceable (repeatable)
     * @param  {boolean} [charWindow = 0]       The number of characters to increment by, per iteration
     * @return {string<UUID>}                   The UUID-like hash
     */
    function UUID_from(key, traceable, charWindow) {
        key       = (key       !== void null && key       !== null)? key      : '';
        traceable = (traceable !== void null && traceable !== null)? traceable: false;
        charWindow = charWindow | 0;

        key = stringify(
            (key && typeof key.toJSON === 'function'? key.toJSON(): key) || null
        );

        var PRIVATE_KEY = traceable? '': 'private-key="\0' + __UUID_SEED + '"'
            , CONTENT_KEY = 'content="' + key + '"'
            , PUBLIC_KEY  = 'public-key="baseline"';

        var bwtSeedInt = parseInt(__UUID_SEED, 36) * (traceable? 0: 1);

        var hashStr = btoa(
            [PRIVATE_KEY, CONTENT_KEY, PUBLIC_KEY]
                .map(function(string) { return cyrb53(string, bwtSeedInt, charWindow) })
                .join('~')
        );

        var hash = [];
        for(var c = 0; c < hashStr.length; ++c)
            hash.push(hashStr.charCodeAt(c));

        for(var j = 0, a = hash, l = a.length; j < l; ++j) {
            var n = a[j];

            a[j] = a[n & 255] ^ a[n | 170] ^ a[n ^ 85] ^ a[-~n] ^ n + j
        }

        var i = 0;
        return ([1e7] + -1e3 + -5e3 + -8e3 + -1e11).replace(/[018]/g, function(x) {
            return (x ^ hash[++i < l? i: (i = 0)] & 15 >> x / 4).toString(16);
        });
    }

    var __UUID_SEED = globalName;

    // ================================================================
    // Normalize input and helper variables
    // ================================================================
    var PRECOMPILED_OUTPUT_FLAG = /^\s*\/\*+\s*@baseline\s+((?:[\da-f]{8})-(?:[\da-f]{4})-(?:[\da-f]{4})-(?:[\da-f]{4})-(?:[\da-f]{12}))?(?:\s*\|\s*(\d+)ms)?(?:\s*\|\s*(\d+)\s?tks?)?\s*\*+\/\n/i;

    /**
     * baseline
     * Main entry point for the ES6+ → ES3 transpiler.
     * Normalises line-endings, then runs the full pipeline:
     *   tokenize → parse → transform → generate
     * Populates baseline.metadata with every intermediate artefact and
     * timing information so callers can inspect any stage.
     * The optional `wrapUsing()` suffix is appended to handle `using`
     * declarations that need deferred disposal logic.
     *
     * Input:  esxString  — ES6+ source code string
     *         esxOptions — Optional settings object (currently: treat_nan_as_undefined,
     *                      allow_proposals). Merged into the global __OPTIONS__ store.
     * Output: metadata object
     *           .input               — normalised source string
     *           .tokens              — flat token array from tokenize()
     *           .abstractSyntaxTree  — raw AST from parse()
     *           .transformedSyntaxTree — rewritten AST from transform()
     *           .output              — ES3 source string from generate()
     *           .startedTransform / .stoppedTransform / .transformingTook
     */
    function baseline(esxString/*:string*/, esxOptions/*:?object*/) /*:string | Returns transformed (ESX &rarr; ES3) output, with metadata attached.*/ {
        esxString = (esxString + '\n').replace(/\r\n?/, function($0, $$, $_) {
            baseline.metadata.lineEnd = $0;

            return '\n';
        }).replace(/\r\n?/g, '\n');

        var flag = function(string) {
                var globalTemps = ['__TEMP_', '__TIMERS_', '__TIMER_ID_', '__EMPTY_TIMER_QUEUE_']
                    .map(function(n) { return '\\b' + n + '\\w+' });
                var unstable = new RegExp('(' + globalTemps.concat(['\\btmp\\w+_', '\\s+']).join('|') + ')', 'g');

                if(!reappliedGlobalNames) {
                    finder: for(var i = 0, a = globalTemps, l = a.length; i < l; ++i) {
                        var header = new RegExp(a[i], 'g');

                        for(var key in global) {
                            if(header.test(key)) {
                                string.replace(header, function($0, $$, $_) {
                                    if(!$0 in global)
                                        global[$0] = global[key];
                                });
                                continue finder;
                            }
                        }
                    }

                    reappliedGlobalNames = true;
                }

                return UUID_from(string.replace(unstable, ''), false, 7)
            }
            , reappliedGlobalNames = false
            , precompiled = false
            , realFlag = flag(esxString.replace(PRECOMPILED_OUTPUT_FLAG, ''))
            , transformTime = 0
            , tokenCount = 0
            , output;

        esxString.replace(PRECOMPILED_OUTPUT_FLAG, function($0, $1, $2, $3, $$, $_) {
            precompiled = realFlag.toLowerCase() === $1.toLowerCase();
            transformTime = $2 | 0;
            tokenCount = $3 | 0;
        });

        var metadata = baseline.metadata = {
            input: esxString
            , startedTransform: new Date
            , length: esxString.length
            , precompiled: precompiled
        };

        esxOptions = __OPTIONS__ = baseline.options = baseline.defined(esxOptions)
            ? esxOptions
            : __OPTIONS__;

        __USING__ = [];

        if(precompiled) {
            metadata.tokens                 = new Array(tokenCount);
            metadata.abstractSyntaxTree     = {};
            metadata.transformedSyntaxTree  = {};
            metadata.output                 = esxString;
            metadata.stoppedTransform       = new Date;
            metadata.transformingTook       = transformTime;

            output = new String(metadata.output);

            for(var key in metadata)
                if(metadata.hasOwnProperty(key))
                    output[key] = metadata[key];
        } else {
            metadata.tokens                 = tokenize(esxString);

            metadata.abstractSyntaxTree     = parse(metadata.tokens);
            metadata.abstractSyntaxTree.isRoot = true;

            metadata.transformedSyntaxTree  = transform(metadata.abstractSyntaxTree);

            metadata.output                 = (
                    generate(metadata.transformedSyntaxTree)
                    + (esxOptions.automatically_dispose_using? wrapUsing(): '')
                )
                .replace(/\0(baseline)\b/g, '$1')
                .replace(new RegExp('\\?[@#](?:' + __DELIMITER__ + ')', 'g'), '')

            if(esxOptions.include_headers_and_footers) {
                metadata.output = metadata.output
                    .replace(/$/, [''
                       , globalEmptyTimerQueue.full + '()'
                    , ''].join(';'));

                metadata.output = metadata.output
                    .replace(/^/, '/* @baseline ' + [flag(metadata.output), (new Date - metadata.startedTransform) + 'ms', metadata.tokens.length + 'tk'].join(' | ') + ' */\n');
            }

            metadata.stoppedTransform       = new Date;
            metadata.transformingTook       = (metadata.stoppedTransform - metadata.startedTransform);

            output = new String(metadata.output);

            for(var key in metadata)
                if(metadata.hasOwnProperty(key))
                    output[key] = metadata[key];
        }

        return output;
    }

    baseline.coalesce = function() {
        for(var index = 0; index < arguments.length; ++index) {
            var value = arguments[index];

            if(value != null)
                return value;
        }
    };

    baseline.nullish = function(value) {
        return false
            // undefined
            || (value === void null)
            // null
            || (value === null)
            // NaN
            || (__OPTIONS__.treat_nan_as_undefined && (value !== value));
    };

    baseline.defined = function(value) {
        return !baseline.nullish(value);
    };

    baseline.toAny = baseline.defined(baseline.toAny)
        ? baseline.toAny
        : function() {
            var real = arguments[0]
                , hasFun = (arguments[arguments.length - 1] === baseline.stopAny)
                , value;

            if(baseline.nullish(real))
                return real;

            finder: for(var i = 1, n, v, fn, args; i < arguments.length; ++i) {
                v = arguments[i];
                n = arguments.length - i;

                if(hasFun && n <= 3) {
                    if(n === 3) {
                        fn = real[v];
                    } else if(n === 2) {
                        args = real[v];
                    } else {
                        return fn.apply(real, args);
                    }

                    continue finder;
                }

                value = real[v];

                if(baseline.nullish(value))
                    return void value;
            }

            return value;
        };

    baseline.stopAny = baseline.defined(baseline.stopAny)
        ? baseline.stopAny
        : ({ '\b': baseline });

    /**
     * getRandomValues
     * Fills an array in-place with pseudo-random byte values (0–255).
     * Polyfills crypto.getRandomValues for environments that lack it.
     * Uses Math.random(), so output is NOT cryptographically secure.
     *
     * Input:  array — Array of any length to fill
     * Output: The same array reference, mutated with random bytes
     */
    function getRandomValues(array /*:Array*/) /*:Array*/ {
        for(var index = 0, length = array.length; index < length; ++index)
            array.splice(index, 1, parseInt(Math.random() * Math.pow(2, 8)));

        return array;
    }

    /**
     * randomUUID
     * Generates a UUID string for the given version (default 4).
     * Only versions 2, 4, 5, 7, and 8 are accepted; anything else falls
     * back to version 4.  Uses getRandomValues() for byte generation, so
     * the result is NOT cryptographically secure.
     *
     * Input:  version — UUID version number (optional, default 4)
     * Output: Hyphen-formatted UUID string, e.g. "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx"
     */
    function randomUUID(version /*:string<UUID_Version>=4*/) /*:string*/ {
        var v = version || 4;

        if(!~[2, 4, 5, 7, 8].indexOf(v))
            v = 4;

        return ([1e7] + -1e3 + -(v * 1e3) + -(((v & 15) >> 1) * 1e3) + -1e11)
            .replace(/[018]/g, function($0, $$, $_) {
                return ($0 ^ getRandomValues(new Array(1))[0] & 15 >> $0 / 4)
                    .toString(16);
            });
    }

    /**
     * randomNanoID
     * Generates a compact random identifier drawn from a configurable alphabet.
     * Defaults to 21 characters from a safe, look-alike-free alpha set so that
     * generated names are valid ES3 identifiers and unlikely to collide.
     * randomNanoID.from(input, extendBy) builds a deterministic-length ID seeded
     * from an existing string, useful for stable mangling of names.
     *
     * Input:  size     — Output length (default 21)
     *         alphabet — Character pool (default: safe alpha-only set)
     * Output: Random ID string of the requested length
     */
    function randomNanoID(size /*:?number<int>*/, alphabet /*:?string*/) /*:string*/ {
        if(size == null) size = 21;
        if(alphabet == null) alphabet = 'BCDFGHJKLMNPQRTW_bcdfghjkmnpqrtwz'; // Safe, no look-alikes, alpha only

        return (function(A, S, R) {
            var mask = (2 << (Math.log(A.length - 1) / Math.LN2)) - 1;
            var step = -~((1.6 * mask * S) / A.length);
            var id = '';

            while(id.length < S) {
                var b = R(step);
                var i = step;

                // Count down using prefix decrement: same iterations as while(i--)
                while(--i >= 0)
                    id += A.at(b[i] & mask) || '';
            }

            return id.slice(0, S);
        })(alphabet, size, function(B) {
            return getRandomValues(new Array(B));
        });
    }

    randomNanoID.from = function(input, extendBy) {
        extendBy = baseline.defined(extendBy)
            ? typeof extendBy == 'number'
                ? randomNanoID(extendBy)
                : '_' + extendBy
            : '';

        return randomNanoID(input.length, input) + extendBy;
    };

    /**
     * parseNumber
     * Parses a numeric string in any radix (2–36) including an optional
     * decimal part and a base-10 exponent suffix.  Handles leading sign,
     * leading whitespace, and stops gracefully on invalid digits.
     * Used internally to evaluate numeric literals that the host parseInt /
     * parseFloat cannot handle (e.g. octal floats or mixed-radix fractions).
     *
     * Input:  s — Numeric string to parse
     *         r — Radix (2–36, defaults to 10 for out-of-range values)
     * Output: Parsed JavaScript number
     */
    function parseNumber(s, r) {
        s = ((s !== void null && s !== null)? s: "").toLowerCase();
        r = ((r < 2 || r > 36 || !r)? 10: r | 0);

        var S = 0;
        var L = "0123456789abcdefghijklmnopqrstuvwxyz";
        var e = function(f, g) {
            for(var t = (g > 1? f: 1); --g > 1;)
                t *= f;
            return t
        };

        parser: for(var n = [], m = "", E = "", i = 0, l = s.length, c, d, _; i < l; ++i) {
            c = s.charAt(i);

            // Ignore leading spaces...
            if(!n.length && /\s/.test(c))
                continue parser;

            // Assign integer sign (once)...
            if(c == "-") {
                if(!S)
                    S = -1;
                else if(E && r <= 10 && !/[\+\-]/.test(E))
                    E = c + E;

                continue parser;
            } else if(c == "+") {
                if(!S)
                    S = +1;
                else if(E && r <= 10 && !/[\+\-]/.test(E))
                    E = c + E;

                continue parser;
            }

            // Set decimal point (once)...
            if(!d && c == ".") {
                d = true;

                continue parser;
            }

            // Set exponent (once)...
            if(!E && r <= 10 && c == "e") {
                E = c;

                continue parser;
            }

            _ = L.indexOf(c);

            if(_ < 0 || _ >= r)
                break parser;

            if(E && r <= 10) {
                E += c;
            } else if(d) {
                m += c;
            } else {
                n.push(_);
            }
        }

        S = (S || +1);
        E = (E? Math.pow(10, parseNumber(E.slice(1))): 1);

        for(var l = n.length, i = l - 1, N = 0; i >= 0; --i)
            N += (n[i] * e(r, l - i)) | 0;

        m = (d && m? parseNumber(m, r) * Math.pow(10, -m.length): 0);

        return (S * (N + m)) * E;
    }

    // ================================================================
    // 1. Tokenize input
    // ================================================================
    /**
     * tokenize
     * Lexical analyser.  Walks the raw source character-by-character and
     * emits a flat array of typed token objects.  Recognised token types:
     *   whitespace, comment, regex, word, number, string, template,
     *   left, right, operator
     * Template literals are tokenised recursively: each ${…} expression is
     * re-tokenised and stored as a nested token array so parse() receives a
     * self-contained tree without needing to re-scan backtick content.
     * The '#' operator case reads the full #name sequence as a single token
     * so that class private-field syntax is always one atomic unit.
     *
     * Input:  input — ES6+ source string (a NUL sentinel is appended internally)
     * Output: array<object> — token objects, each with at minimum:
     *           .type  — token category (see above)
     *           .value — raw source text for this token
     *           .index — character offset in the original source
     */
    function tokenize(input) {
        input += '\0';

        var cursor    = 0
            , SAFETY  = 0;
        var length    = input.length;
        var tokens    = [];
        var canHaveRegExp = true
            , ignoreSlash = [];

        tokenizer: while(cursor < length && SAFETY++ < length * 2) {
            var last  = input.charAt(cursor - 1);
            var char  = input.charAt(cursor);
            var next  = input.charAt(cursor + 1);
            var index = cursor;

            if(false
                || char == null
                || char === '\0'
            ) {
                break tokenizer;
            } else if(/[\s]/.test(char)) {
                var whitespace = char;

                whitespace: while(cursor < length) {
                    char = input.charAt(++cursor);

                    if(false
                        || char == null
                        || char === '\0'
                    ) {
                        if(whitespace.length)
                            tokens.push({ type: 'whitespace', value: whitespace, index: index });

                        break tokenizer;
                    } else if(/\s/.test(char)) {
                        whitespace += char;
                    } else {
                        tokens.push({ type: 'whitespace', value: whitespace, index: index });

                        break whitespace;
                    }
                }

                continue tokenizer;
            } else if(/\/[\/\*]/.test(char + next)) {
                var comment = char + next;
                var single  = next === '/';

                ++cursor;

                comment: if(single) {
                    single: while(cursor < length) {
                        char = input.charAt(++cursor);

                        if(char === '\n') {
                            tokens.push({ type: 'comment', value: comment, flag: single, index: index });

                            break single;
                        } else {
                            comment += char;
                        }
                    }
                } else {
                    multiple: while(cursor < length) {
                        char = input.charAt(++cursor);
                        next = input.charAt(cursor + 1);

                        if(char === '*' && next === '/') {
                            ++cursor;
                            comment += char + next;
                            tokens.push({ type: 'comment', value: comment, flag: single, index: index });

                            ++cursor;
                            break multiple;
                        }

                        comment += char;
                    }
                }

                continue tokenizer;
            } else if(canHaveRegExp && char === '/' && !~ignoreSlash.indexOf(cursor)) {
                var regex = "";
                var flag  = "";

                regex: while(cursor < length) {
                    char = input.charAt(++cursor);

                    if(char == null) {
                        ignoreSlash.push(cursor = index);

                        continue tokenizer;
                    }

                    if(char === '\\')
                        char += input.charAt(++cursor);

                    if(char === '/') {
                        flags: while(cursor < length) {
                            char = input.charAt(++cursor);

                            if(true
                                && "dvimguys".indexOf(char) >= 0
                                && flag.indexOf(char) < 0
                            ) {
                                flag += char;
                            } else {
                                break flags;
                            }
                        }

                        tokens.push({ type: 'regex', flag: flag, value: regex, index: index });

                        break regex;
                    } else if(char === '\n') {
                        ignoreSlash.push(cursor = index);

                        continue tokenizer;
                    } else {
                        regex += char;
                    }
                }

                canHaveRegExp = false;
                continue tokenizer;
            } else if(/[a-z_\$]/i.test(char)) {
                var word = char;

                word: while(cursor < length) {
                    char = input.charAt(++cursor);

                    if(/[\w\$]/.test(char)) {
                        word += char;
                    } else {
                        tokens.push({ type: 'word', value: word, index: index });

                        break word;
                    }
                }

                canHaveRegExp = true;
                continue tokenizer;
            } else if(/\d/.test(char) || /\.\d/.test(char + next)) {
                var number          = char;
                var isFloat         = char === '.';
                var isExponent      = false;
                var hasExponentSign = false;
                var isBigInt        = false;

                function toNum(n, r) {
                    return parseNumber(n.slice(2), r).toString();
                }

                number: while(cursor < length) {
                    char = input.charAt(++cursor);

                    if(number === '0' && /[box_\d]/i.test(char)) {
                        if(/b/i.test(char)) {
                            var flag = 'binary';

                            number += char;

                            binary: while(cursor < length) {
                                char = input.charAt(++cursor);

                                if(/[01]/.test(char)) {
                                    number += char;
                                } else if(!isFloat && char === '.') {
                                    isFloat = true;
                                    number += char;
                                } else if(!isBigInt && char === 'n') {
                                    ++cursor;
                                    isBigInt = true;

                                    if(isFloat)
                                        number = toNum(number, 2);
                                    number += char;

                                    tokens.push({ type: 'number', flag: flag, value: number, index: index });

                                    break number;
                                } else if(!isExponent && /e/i.test(char)) {
                                    isExponent = true;
                                    number += char;
                                } else if(isExponent && !hasExponentSign && /[\+\-]/.test(char)) {
                                    hasExponentSign = true;
                                    number += char;
                                } else if(char === '_') {
                                    continue binary;
                                } else {
                                    if(isFloat)
                                        number = toNum(number, 2);
                                    tokens.push({ type: 'number', flag: flag, value: number, index: index });

                                    break number;
                                }
                            }
                        } else if(/[\do]/i.test(char)) {
                            var flag = 'octal';

                            number += char;

                            octal: while(cursor < length) {
                                char = input.charAt(++cursor);

                                if(/[0-7]/.test(char)) {
                                    number += char;
                                } else if(!isFloat && char === '.') {
                                    isFloat = true;
                                    number += char;
                                } else if(!isBigInt && char === 'n') {
                                    ++cursor;
                                    isBigInt = true;

                                    if(isFloat)
                                        number = toNum(number, 8);
                                    number += char;

                                    tokens.push({ type: 'number', flag: flag, value: number, index: index });

                                    break number;
                                } else if(!isExponent && /e/i.test(char)) {
                                    isExponent = true;
                                    number += char;
                                } else if(isExponent && !hasExponentSign && /[\+\-]/.test(char)) {
                                    hasExponentSign = true;
                                    number += char;
                                } else if(char === '_') {
                                    continue octal;
                                } else {
                                    if(isFloat)
                                        number = toNum(number, 8);
                                    tokens.push({ type: 'number', flag: flag, value: number, index: index });

                                    break number;
                                }
                            }
                        } else if(/x/i.test(char)) {
                            var flag = 'hexadecimal';

                            number += char;

                            hexadecimal: while(cursor < length) {
                                char = input.charAt(++cursor);

                                if(/[\da-f]/i.test(char)) {
                                    number += char;
                                } else if(!isFloat && char === '.') {
                                    isFloat = true;
                                    number += char;
                                } else if(!isBigInt && char === 'n') {
                                    ++cursor;
                                    isBigInt = true;

                                    if(isFloat)
                                        number = toNum(number, 16);
                                    number += char;

                                    tokens.push({ type: 'number', flag: flag, value: number, index: index });

                                    break number;
                                } else if(char === '_') {
                                    continue hexadecimal;
                                } else {
                                    if(isFloat)
                                        number = toNum(number, 16);
                                    tokens.push({ type: 'number', flag: flag, value: number, index: index });

                                    break number;
                                }
                            }
                        } else if(/_/i.test(char) && __OPTIONS__.allow_proposals) {
                            // @proposal
                            // This mode is normally an error in ESX
                            // It is not allowed in base-contexts

                            var flag = 'hexatrigesimal';

                            number += char;

                            hexatrigesimal: while(cursor < length) {
                                char = input.charAt(++cursor);

                                if(/[\da-z]/i.test(char)) {
                                    number += char;
                                } else if(!isFloat && char === '.') {
                                    isFloat = true;
                                    number += char;
                                } else if(!isBigInt && number.length && /_n\b/.test(input.slice(cursor, cursor + 3))) {
                                    ++cursor; ++cursor;
                                    isBigInt = true;

                                    number = toNum(number, 36);
                                    number += 'n';

                                    tokens.push({ type: 'number', flag: flag, value: number, index: index });

                                    break number;
                                } else if(char === '_') {
                                    continue hexatrigesimal;
                                } else {
                                    number = toNum(number, 36);
                                    tokens.push({ type: 'number', flag: flag, value: number, index: index });

                                    break number;
                                }
                            }
                        } // 0b | 0o | 0x | 0_
                    } else {
                        // Move left, one; prevents infinite loop on `_`
                        --cursor;

                        decimal: while(cursor < length) {
                            char = input.charAt(++cursor);

                            if(/[\d]/i.test(char)) {
                                number += char;
                            } else if(!isFloat && char === '.') {
                                isFloat = true;
                                number += char;
                            } else if(!isBigInt && char === 'n') {
                                ++cursor;
                                isBigInt = true;

                                number += char;

                                tokens.push({ type: 'number', value: number, index: index });

                                break number;
                            } else if(!isExponent && /e/i.test(char)) {
                                isExponent = true;
                                number += char;
                            } else if(!hasExponentSign && /[\+\-]/.test(char)) {
                                hasExponentSign = true;
                                number += char;
                            } else if(char === '_') {
                                continue decimal;
                            } else {
                                tokens.push({ type: 'number', value: number, index: index });

                                break number;
                            }
                        }
                    } // if number === '0'
                } // :number

                canHaveRegExp = true;
                continue tokenizer;
            } else if(/["'`]/.test(char)) {
                var terminator = char;

                string: switch(terminator) {
                    case "'":
                    case '"': {
                        var string = char;

                        while(cursor < length) {
                            char = input.charAt(++cursor);

                            if(char === '\\')
                                char += input.charAt(++cursor);

                            if(char === terminator) {
                                ++cursor;

                                string += char;
                                tokens.push({ type: 'string', value: string, index: index });

                                break string;
                            } else {
                                string += char;
                            }
                        }
                    } break string;

                    case '`': {
                        var parts = [];
                        var string  = "";

                        template: while(cursor < length) {
                            char = input.charAt(++cursor);

                            if(char === '\\') {
                                var esc = input.charAt(++cursor);

                                switch(esc) {
                                    case 'n':  string += '\\\n'; break;
                                    case 'r':  string += '\r';   break;
                                    case 't':  string += '\t';   break;
                                    case '0':  string += '\0';   break;
                                    case '\\': string += '\\';   break;
                                    case '`':  string += '`';    break;
                                    case '$':  string += '$';    break;
                                    default:   string += esc;    break;
                                }

                                continue template;
                            }

                            if(char === terminator) {
                                ++cursor;

                                tokens.push({ type: 'template', value: parts.concat({ type: 'text', value: string }), index: index });

                                continue tokenizer;
                            } else if(char === '$' && input.charAt(cursor + 1) === '{') {
                                ++cursor;

                                var exprIndex = cursor;

                                parts.push({ type: 'text', value: string, index: exprIndex });
                                string = "";

                                var buffer   = "";
                                var unclosed = 1;

                                template_expression: while(cursor < length) {
                                    char = input.charAt(++cursor);

                                    if(char === '\\') {
                                        char += input.charAt(++cursor);
                                        buffer += char;

                                        continue template_expression;
                                    }

                                    if(char === '"' || char === "'") {
                                        var term = char;

                                        buffer += char;

                                        string_expression: while(cursor < length) {
                                            char = input.charAt(++cursor);

                                            if(char === '\\') {
                                                char += input.charAt(++cursor);
                                                buffer += char;

                                                continue string_expression;
                                            }

                                            buffer += char;

                                            if(char === term)
                                                break string_expression;
                                        } // :string_expression

                                        continue template_expression;
                                    }

                                    if(char === '{') {
                                        ++unclosed;
                                    } else if(char === '}') {
                                        --unclosed;

                                        if(unclosed === 0)
                                            break template_expression;
                                    }

                                    buffer += char;
                                } // :template_expression

                                parts.push({ type: 'expression', value: tokenize(buffer), index: exprIndex });

                                continue template;
                            }

                            string += char;
                        } // :template
                    } break string;
                } // :string

                canHaveRegExp = false;
                continue tokenizer;
            } else if(/[\(\[\{\}\]\)]/.test(char)) {
                var type = '';
                var flag = '';

                if(/[\(\[\{]/.test(char)) {
                    type = 'left';

                    switch(char) {
                        case '(': flag = 'paren'; break;
                        case '[': flag = 'brack'; break;
                        case '{': flag = 'brace'; break;
                    }

                    canHaveRegExp = !!flag;
                } else if(/[\}\]\)]/.test(char)) {
                    type = 'right';

                    switch(char) {
                        case ')': flag = 'paren'; break;
                        case ']': flag = 'brack'; break;
                        case '}': flag = 'brace'; break;
                    }

                    canHaveRegExp = !flag;
                }

                tokens.push({ type: type, flag: flag, value: char, index: index });

                ++cursor;
                continue tokenizer;
            } else if(/[\/\.,;:<>\|~!\?@#%\^&\*\-\+=]/.test(char)) {
                var operator = char;

                var getName = function(text) {
                    var name = OPERATOR_NAMES.get(text);

                    if(name == null)
                        name = OPERATOR_NAMES.get(text.charAt(0));

                    return name;
                };

                operator: while(cursor < length) {
                    char = input.charAt(++cursor);

                    var opr = operator;

                    switch(opr) {
                        // Infinite characters
                        case ',':
                        case ';': {
                            while(/^([,;])\1+$/.test(operator + char)) {
                                operator += char;
                                char = input.charAt(++cursor);
                            }

                            tokens.push({ type: 'operator', flag: getName(operator), value: operator, index: index });
                        } break operator;

                        case '~':
                        case '!': {
                            while(/^(~(?:~+|=)|!(?:!+|={1,2}))$/.test(operator + char)) {
                                operator += char;
                                char = input.charAt(++cursor);
                            }

                            tokens.push({ type: 'operator', flag: getName(operator), value: operator, index: index });
                        } break operator;

                        // 3 characters max
                        case '.':
                        case '=':
                        case '>': {
                            while(/^(>{1,3}=?|={1,3}|\.{2,3}|=>)$/.test(operator + char)) {
                                operator += char;
                                char = input.charAt(++cursor);
                            }

                            tokens.push({ type: 'operator', flag: getName(operator), value: operator, index: index });
                        } break operator;

                        // 2 characters max
                        case '*':
                        case '&':
                        case '<': {
                            while(/^([\*&<]{1,2}=?)$/.test(operator + char)) {
                                operator += char;
                                char = input.charAt(++cursor);
                            }

                            tokens.push({ type: 'operator', flag: getName(operator), value: operator, index: index });
                        } break operator;

                        case '|': {
                            // Allow ||, |=, ||=, or |> (pipeline)
                            while(/^(\|{1,2}=?|\|>)$/.test(operator + char)) {
                                operator += char;
                                char = input.charAt(++cursor);
                            }

                            tokens.push({ type: 'operator', flag: getName(operator), value: operator, index: index });
                        } break operator;

                        case '?': {
                            // char is already the character immediately after '?'
                            // Build ?? or ?.
                            if(char === '?' || char === '.') {
                                operator += char;
                                char = input.charAt(++cursor);
                            }

                            // Build ??= from ??
                            if(operator === '??' && char === '=') {
                                operator += char;
                                char = input.charAt(++cursor);
                            }

                            tokens.push({ type: 'operator', flag: getName(operator), value: operator, index: index });
                        } break operator;

                        // 1 character max
                        case '#': {
                            // #name — private field: consume the identifier chars
                            var privName = '#';
                            while(/^#[a-z_\$][\w\$]*$/i.test(privName + char)) {
                                privName += char;
                                char = input.charAt(++cursor);
                            }
                            tokens.push({ type: 'identifier', flag: 'PRIVATE', value: privName, index: index });
                        } break operator;

                        default: {
                            if(/[=]/.test(input.charAt(cursor + 1)))
                                operator += input.charAt(++cursor);

                            tokens.push({ type: 'operator', flag: getName(operator), value: operator, index: index });
                        } break operator;
                    } // :tokenizer | switch opr
                } // :operator

                canHaveRegExp = !/^[\.]$/.test(operator);
                continue tokenizer;
            } // if char is *

            // Unknown token
            throw new Error('Unexpected token: "' + char + '" at ' + tokenFinder(input, cursor));
        } // :tokenizer

        // console.log('Tokens:', tokens);

        return tokens;
    }

    /**
     * tokenFinder
     * Converts a character offset into a human-readable location string
     * (line:col) with a caret pointer on the following line, suitable for
     * embedding in error messages.  Falls back to baseline.metadata.input
     * when no source string is supplied explicitly.
     *
     * Input:  string — Source string (optional; defaults to baseline.metadata.input)
     *         index  — Character index to locate within the source
     * Output: Formatted string "line:col
                            	source text
                            	       ^pointer"
     */
    function tokenFinder(string, index) {
        string = (string !== void null && string !== null) ? string : baseline.metadata.input;

        finder: for(var COL = 1, ROW = 1, CUR = 0, TXT = [], PNT = []; CUR < string.length && CUR < index + 21; ++CUR) {
            var CHR = string.charAt(CUR);

            if(CHR === '\n') {
                if(CUR > index)
                    break finder;

                if(CUR < index)
                    ++COL;
                ROW = 1;
                TXT = [];
                PNT = [];
            } else {
                if(CUR < index)
                    ++ROW;
                TXT.push(CHR);

                if(CUR < index)
                    PNT.push(CHR === '\t' ? '\t' : ' ');
            }
        }

        return [
            [COL, ROW].join(':')
            , TXT.join('')
            , PNT.join('') + '^'
        ].join('\n\t');
    }

    // ================================================================
    // 2. Parse the tokens
    // ================================================================
    /**
     * parse
     * Recursive-descent parser.  Converts the flat token array from tokenize()
     * into a tree of typed AST node objects.  Each node carries a reference to
     * its parent so that ancestors can be reached without an explicit stack.
     * Container tokens (parentheses, brackets, braces) are parsed depth-first:
     * the inner walk() loop consumes tokens until the matching closing delimiter
     * or EOF.  Template literal expressions are re-parsed from their pre-tokenised
     * sub-arrays.  Unmatched closing delimiters throw immediately.
     * The root is always a STATEMENT node whose .body is the top-level node list.
     *
     * Input:  tokens — array<object> produced by tokenize()
     * Output: STATEMENT node (root of the AST)
     */
    function parse(tokens) {
        var cursor  = 0;
        var length  = tokens.length;

        function walk(parent) {
            var token = tokens[cursor];

            if(token == null)
                return ({ type: 'END_OF_FILE', value: '\0' });

            if(token.type === 'whitespace') {
                ++cursor;

                return ({
                    parent: parent
                    , id: randomNanoID()
                    , index: token.index
                    , type: 'WHITESPACE'
                    , value: token.value
                });
            }

            if(token.type === 'comment') {
                ++cursor;

                var kind = token.flag ? 'SINGLE' : 'MULTI';

                return ({
                    parent: parent
                    , id: randomNanoID()
                    , index: token.index
                    , type: 'COMMENT'
                    , kind: kind
                    , value: token.value
                });
            }

            if(token.type === 'regex') {
                ++cursor;

                return ({
                    parent: parent
                    , id: randomNanoID()
                    , index: token.index
                    , type: 'REGEX'
                    , source: token.value
                    , flags: token.flag
                });
            }

            if(token.type === 'word') {
                ++cursor;

                var isReserved = RESERVED_KEYWORDS.has(token.value);

                if(isReserved)
                    return ({
                        parent: parent
                        , id: randomNanoID()
                        , index: token.index
                        , type: 'KEYWORD'
                        , flag: isReserved
                        , value: token.value
                    });

                return ({
                    parent: parent
                    , id: randomNanoID()
                    , index: token.index
                    , type: 'IDENTIFIER'
                    , kind: (token.flag || '').toUpperCase()
                    , value: token.value
                });
            }

            if(token.type === 'number') {
                ++cursor;

                var isBigInt = token.value.charAt(token.value.length - 1) === 'n';

                if(isBigInt)
                    return ({
                        parent: parent
                        , id: randomNanoID()
                        , index: token.index
                        , type: 'BIGINT'
                        , value: token.value
                        , kind: (token.flag || '').toUpperCase()
                    });

                return ({
                    parent: parent
                    , id: randomNanoID()
                    , index: token.index
                    , type: 'NUMBER'
                    , value: token.value
                    , kind: (token.flag || '').toUpperCase()
                });
            }

            if(token.type === 'string') {
                ++cursor;

                var kind = token.value.charAt(0) === "'" ? 'SINGLE' : 'DOUBLE';

                return ({
                    parent: parent
                    , id: randomNanoID()
                    , index: token.index
                    , type: 'STRING'
                    , kind: kind
                    , value: token.value
                });
            }

            if(token.type === 'template') {
                // value → array<object>
                    // object → { type: 'text', value:string }
                    // object → { type: 'expression', value:array<Tokens> }
                ++cursor;

                var node = ({
                    parent: parent
                    , id: randomNanoID()
                    , index: token.index
                    , type: 'TEMPLATE'
                    , body: []
                });

                embed: for(var I = 0, L = token.value.length; I < L; ++I) {
                    var V = token.value[I];

                    switch(V.type) {
                        case 'text': {
                            node.body.push({
                                parent: node
                                , index: node.index
                                , type: 'STRING'
                                , kind: 'RAW'
                                , value: V.value
                            });
                        } break;

                        case 'expression': {
                            node.body.push(parse(V.value));
                        } break;

                        default: {
                            throw new Error('Unexpected ' + (V.type) + '-token: "' + (V.value) + '" at ' + tokenFinder(null, V.index));
                        } break;
                    }
                }

                return node;
            }

            if(token.type === 'left') {
                // type → 'paren' | 'brack' | 'brace'
                ++cursor;

                var terminator = token.flag;

                switch(token.flag) {
                    case 'paren':
                    case 'brack':
                    case 'brace': {
                        var node = ({
                            parent: parent
                            , id: randomNanoID()
                            , index: token.index
                            , type: (token.flag === 'paren'
                                ? 'PARENTHESIS'
                                : token.flag === 'brack'
                                    ? 'BRACKETS'
                                    : 'BRACES'
                            )
                            , body: []
                        });

                        embed: while(token != null) {
                            var t = tokens[cursor];

                            if(!t)
                                break embed;

                            if(t.type === 'right' && t.flag === terminator)
                                break embed;

                            node.body.push(walk(t));
                        }

                        ++cursor;

                        return node;
                    };

                    default: {
                        throw new Error('Unexpected paired-token: "' + (token.value) + '" at ' + tokenFinder(null, token.index));
                    } break;
                }
            }

            if(token.type === 'right') {
                // type → 'paren' | 'brack' | 'brace'
                throw new Error('Unmatched token: "' + (token.value) + '" at ' + tokenFinder(null, token.index));
            }

            if(token.type === 'operator') {
                ++cursor;

                return ({
                    parent: parent
                    , id: randomNanoID()
                    , index: token.index
                    , type: 'OPERATOR'
                    , kind: token.flag
                    , value: token.value
                });
            }
        }

        var ast = ({
            type: 'STATEMENT'
            , body: []
        });

        while(cursor < length)
            ast.body.push(walk(ast));

        // console.log('Abstract Syntax Tree:', ast);

        return ast;
    }

    // ================================================================
    // 3. Traverse the AST
    // ================================================================
    /**
     * traverse
     * Depth-first AST walker.  For each node it calls callbacks[node.type].enter
     * before visiting children and callbacks[node.type].exit afterward.
     * traverseArray snapshots the body before iteration so that transform
     * handlers can splice nodes in or out without invalidating the walk.
     * The function exposes traverseArray via callbacks.__traverse__ so that
     * transform handlers can recursively process sub-bodies that were
     * synthesised at transform time and would otherwise be skipped.
     *
     * Input:  ast       — Root AST node (typically the STATEMENT from parse())
     *         callbacks — Visitor object: { NODE_TYPE: { enter(node,parent), exit(node,parent) } }
     * Output: void (mutations happen in-place via the callback functions)
     */
    function traverse(ast, callbacks) {
        function traverseArray(array, parent) {
            var snapshot = array.slice();
            for(var i = 0; i < snapshot.length; ++i)
                traverseNode(snapshot[i], parent);
        }

        // Expose traverseArray so that transform handlers can call it
        // for nodes that won't appear in any snapshot (e.g. DECLARE.body).
        if(callbacks) callbacks.__traverse__ = traverseArray;

        function traverseNode(node, parent) {
            if(!node)
                return;

            var methods = callbacks[node.type];

            if(methods && typeof methods.enter === 'function')
                methods.enter(node, parent);

            switch(node.type) {
                // ── Container nodes ──────────────────────────────────────
                case 'STATEMENT':
                case 'PARENTHESIS':
                case 'BRACKETS':
                case 'BRACES':
                case 'TEMPLATE':
                {
                    traverseArray(node.body, node);
                } break;

                // ── Declaration nodes ─────────────────────────────────────
                // DECLARE.body → [ IDENTIFIER | DESTRUCT_ARRAY | DESTRUCT_OBJECT
                //                , OPERATOR('='), ...value nodes ]
                case 'DECLARE': {
                    traverseArray(node.body, node);
                } break;

                // ── Destructuring patterns ────────────────────────────────
                // DESTRUCT_ARRAY.elements  → array<DESTRUCT_ELEMENT>
                // DESTRUCT_OBJECT.props    → array<DESTRUCT_PROP>
                case 'DESTRUCT_ARRAY': {
                    // traverseArray(node.elements, node);
                } break;

                case 'DESTRUCT_OBJECT': {
                    // traverseArray(node.props, node);
                } break;

                // DESTRUCT_ELEMENT.value   → binding node (IDENTIFIER | DESTRUCT_*)
                // DESTRUCT_ELEMENT.initial → value nodes (may be absent/null)
                // DESTRUCT_ELEMENT.rest    → boolean
                case 'DESTRUCT_ELEMENT':
                // DESTRUCT_PROP.key     → IDENTIFIER | STRING | NUMBER
                // DESTRUCT_PROP.value   → IDENTIFIER | DESTRUCT_*
                // DESTRUCT_PROP.initial → value nodes (may be absent/null)
                // DESTRUCT_PROP.rest    → boolean
                case 'DESTRUCT_PROP': {
                    // if(node.value)
                    //     traverseNode(node.value, node);
                    //
                    // if(node.initial)
                    //     traverseArray(node.initial, node);
                } break;

                // ── Function nodes ────────────────────────────────────────
                // FUNCTION.id     → IDENTIFIER | null  (null = anonymous / arrow)
                // FUNCTION.params → array<PARAM>
                // FUNCTION.body   → array  (BRACES body for normal; expression body for arrow)
                // FUNCTION.kind   → 'DECLARATION' | 'EXPRESSION' | 'ARROW' | 'METHOD' | 'GENERATOR'
                case 'FUNCTION': {
                    // if(node.id)
                    //     traverseNode(node.id, node);
                    //
                    // traverseArray(node.params, node);
                    // traverseArray(node.body, node);
                } break;

                // PARAM.value   → IDENTIFIER | DESTRUCT_ARRAY | DESTRUCT_OBJECT
                // PARAM.initial → value nodes (may be absent/null)
                // PARAM.rest    → boolean
                case 'PARAM': {
                    // if(node.value)
                    //     traverseNode(node.value, node);
                    //
                    // if(node.initial)
                    //     traverseArray(node.initial, node);
                } break;

                // ── Class nodes ───────────────────────────────────────────
                // CLASS.id         → IDENTIFIER | null
                // CLASS.superClass → IDENTIFIER | null
                // CLASS.body       → array<CLASS_MEMBER>
                case 'CLASS': {
                    // if(node.id)
                    //     traverseNode(node.id, node);
                    //
                    // if(node.superClass)
                    //     traverseNode(node.superClass, node);
                    //
                    // traverseArray(node.body, node);
                } break;

                // CLASS_MEMBER.key    → IDENTIFIER | STRING | NUMBER
                // CLASS_MEMBER.value  → FUNCTION
                // CLASS_MEMBER.kind   → 'CONSTRUCTOR' | 'METHOD' | 'GETTER' | 'SETTER' | 'FIELD'
                // CLASS_MEMBER.static → boolean
                case 'CLASS_MEMBER': {
                    // if(node.key)
                    //     traverseNode(node.key, node);
                    //
                    // if(node.value)
                    //     traverseNode(node.value, node);
                } break;

                // ── Operator nodes ────────────────────────────────────────────
                case 'CATCH_EMPTY':
                case 'YIELD':
                case 'AWAIT':
                case 'TYPEOF':
                case 'ASYNC_FN':
                case 'EXPONENT':
                case 'EXPONENT_ASSIGN':
                case 'NULLISH':
                case 'NULLISH_ASSIGN':
                case 'LOGICAL_ASSIGN':
                case 'OPTIONAL_CHAIN':
                case 'FOR_OF':
                case 'SPREAD_ARRAY':
                case 'SPREAD_OBJECT':
                case 'SPREAD_CALL':
                case 'GENERATOR':
                case 'IMPORT':
                case 'EXPORT':
                case 'PIPELINE':
                case 'RESERVED_PROP':
                case 'DECLARE':
                case 'RAW_STRING':

                // ── Leaf nodes ────────────────────────────────────────────
                case 'WHITESPACE':
                case 'COMMENT':
                case 'OPERATOR':
                case 'REGEX':
                case 'STRING':
                case 'NUMBER':
                case 'BIGINT':
                case 'IDENTIFIER':
                case 'KEYWORD':
                case 'END_OF_FILE':
                    break;

                default:
                    throw new Error('Unknown node type in traverse: "' + (node.type) + '" at ' + tokenFinder(null, node.index));
            } // switch node.type

            if(methods && typeof methods.exit === 'function')
                methods.exit(node, parent);
        }

        traverseNode(ast, null);
    }

    // ================================================================
    // 4. Transform the AST
    // ================================================================
    /**
     * transform
     * Rewrites the raw AST into an ES3-compatible AST by walking every node
     * with a set of visitor callbacks (transformCallbacks).  Each callback
     * may consume source nodes, synthesise new ones, and inject them into
     * the output body via keep() / keepContext().
     * The returned AST is a fresh STATEMENT root whose .body is the ordered
     * list of output nodes accumulated by all keep() calls.
     *
     * Key design points
     *  • consume() removes a node from body AND from __context__ to prevent
     *    double emission when REWIND reclaims a node after keepContext() ran.
     *  • PEEK/REWIND/CONSUME_PATTERN helpers provide a chainable query API
     *    for looking ahead and behind the current cursor position.
     *  • transformCallbacks.__traverse__ is set by traverse() so that
     *    handlers can recursively walk synthesised sub-bodies.
     *
     * Input:  ast — Raw AST STATEMENT node from parse()
     * Output: New STATEMENT node with ES3-compatible body
     */
    function transform(ast) {
        var AST = ({ type: ast.type, body: [] });
        ast.__context__ = AST.body;

        // ── Helpers ────────────────────────────────────────────────────

        // Splice a single node out of body at pos and mark it consumed.
        // Also removes it from parent.__context__ if it was already keepContext'd,
        // preventing double-emission when REWIND claims a node after it was output.
        // Returns the removed node.
        function consume(body, pos) {
            var node = body[pos];
            if(node) {
                node.__consumed__ = true;
                // Remove from output context if already keepContext'd there
                if(node.__context_parent__) {
                    var ctx = node.__context_parent__.__context__;
                    if(ctx) {
                        for(var ci = ctx.length - 1; ci >= 0; --ci) {
                            if(ctx[ci] === node) { ctx.splice(ci, 1); break; }
                        }
                    }
                }
            }
            body.splice(pos, 1);
            return node;
        }

        // Splice a range out of body and mark all removed nodes consumed.
        function consumeRange(body, start, count) {
            for(var ci = start; ci < start + count && ci < body.length; ++ci)
                if(body[ci]) body[ci].__consumed__ = true;
            body.splice(start, count);
        }

        // Splice a range out of body WITHOUT marking consumed.
        // Use for nodes being moved into a synthetic node's own fields (rhs, operand,
        // lhs, stages, etc.) — they'll be generated via generateBody(node.field)
        // and should not be filtered by the __consumed__ check.
        // Also removes them from any output __context__ they were already pushed to.
        function spliceRange(body, start, count) {
            for(var ci = start; ci < start + count && ci < body.length; ++ci) {
                var n = body[ci];
                if(n && n.__context_parent__) {
                    var ctx = n.__context_parent__.__context__;
                    if(ctx) {
                        for(var ki = ctx.length - 1; ki >= 0; --ki) {
                            if(ctx[ki] === n) { ctx.splice(ki, 1); break; }
                        }
                    }
                }
            }
            body.splice(start, count);
        }

        // Collect all value nodes from cursor forward until a statement
        // boundary (;  , \n  \0  or end-of-body). Does NOT consume the boundary.
        function collectExpression(body, cursor) {
            var nodes = [];

            while(cursor < body.length) {
                var v = body[cursor];
                var V = body.find(function(n, i) {
                    if(i <= cursor)
                        return false;

                    return !~['WHITESPACE', 'COMMENT'].indexOf(n.type);
                });

                if(v.type === 'OPERATOR' && (v.value === ';' || v.value === ','))
                    break;

                // Stop at chaining operators so the caller's while-loop can process them
                if(v.type === 'OPERATOR' && (v.value === '??' || v.value === '|>'))
                    break;

                // ASI-like peek
                if(true
                    && (v.type === 'WHITESPACE' && /\n/.test(v.value))
                    && (V && !!~['KEYWORD', 'IDENTIFIER', 'NUMBER'].indexOf(V.type))
                )
                    break;

                if(v.type === 'END_OF_FILE')
                    break;

                nodes.push(v);
                ++cursor;
            }

            return { nodes: nodes, end: cursor };
        }

        function detectBlock(node, parent) {
            if(!parent)
                return true; // top-level → block

            // Find immediate non-trivia predecessor in parent's emitted context
            var siblings = parent.__context__ || parent.body || [];
            var prev = null;
            for(var i = siblings.length - 1; i >= 0; --i) {
                var s = siblings[i];
                if(!s || s.type === 'WHITESPACE' || s.type === 'COMMENT')
                    continue;
                prev = s;
                break;
            }

            // First child of parent — inherit role from the nearest known ancestor BRACES.
            // Inside an object → expression. Inside a block (or no enclosing BRACES) → block.
            if(!prev)
                return !isObjectAncestor(parent);

            if(prev.type === 'OPERATOR') {
                var v = prev.value;

                // Assignment family: =, +=, -=, *=, /=, %=, **=, <<=, >>=, >>>=, &=, |=, ^=, &&=, ||=, ??=
                if(v === '=' || /^(?:\*\*|<<|>>>?|&&|\|\||\?\?|[+\-*/%&|^])=$/.test(v))
                    return false;

                // Statement separator
                if(v === ';')
                    return true;

                // Arrow with block body
                if(v === '=>')
                    return true;

                // Expression introducers
                if(v === '(' || v === ',' || v === '[' || v === '?')
                    return false;

                // Binary / unary / comparison / logical operators → expression
                if(/^(?:\+|-|\*|\/|%|\*\*|<<|>>>?|<=?|>=?|===?|!==?|&&|\|\||\?\?|&|\||\^|!|~)$/.test(v))
                    return false;

                // Colon: label (block) vs object key (expression). Disambiguate via ancestor.
                if(v === ':')
                    return !isObjectAncestor(parent);
            }

            if(prev.type === 'KEYWORD') {
                var kv = prev.value;

                // Keywords that introduce statement bodies
                if(false
                    || kv === 'else' || kv === 'do' || kv === 'try' || kv === 'finally'
                    || kv === 'function' || kv === 'class'
                )
                    return true;

                // Keywords that introduce expressions
                if(false
                    || kv === 'return' || kv === 'throw' || kv === 'yield' || kv === 'await'
                    || kv === 'void' || kv === 'typeof' || kv === 'delete' || kv === 'new'
                    || kv === 'in' || kv === 'of' || kv === 'instanceof' || kv === 'case'
                )
                    return false;
            }

            // After `)` — the only sensible block-introducing form is a control-flow header
            // (if/while/for/switch/catch/with) or a function head. All of those produce blocks.
            if(prev.type === 'PARENTHESIS')
                return true;

            // After IDENTIFIER, BRACKETS, etc. → expression by default
            return false;
        }

        function isObjectAncestor(node) {
            var n = node;
            while(n) {
                if(n.type === 'BRACES' && typeof n.__block__ === 'boolean')
                    return n.__block__ === false;
                n = n.__parent__ || n.parent || null;
            }
            return false;
        }

        // ── Main transform pass ────────────────────────────────────────

        var transformCallbacks = {

            // ── Container wiring ──────────────────────────────────────
            'STATEMENT': {
                enter: function(node, parent) {
                    if(node.__consumed__ || node.__context__)
                        return;

                    var out = ({ type: node.type, body: [], index: node.index });
                    node.__context__ = out.body;
                    keep(out, parent);
                }
            }
            , 'PARENTHESIS': {
                enter: function(node, parent) {
                    if(node.__consumed__)
                        return;

                    var out = ({ type: 'PARENTHESIS', body: [], index: node.index });
                    node.__context__ = out.body;
                    keep(out, parent);
                }
            }
            , 'BRACKETS': {
                enter: function(node, parent) {
                    if(node.__consumed__)
                        return;

                    var out = ({ type: 'BRACKETS', body: [], index: node.index });
                    node.__context__ = out.body;
                    keep(out, parent);
                }
            }
            , 'BRACES': {
                enter: function(node, parent) {
                    if(node.__consumed__)
                        return;

                    var out = ({
                        type: 'BRACES',
                        body: [],
                        index: node.index,
                        __block__: detectBlock(node, parent)
                    });

                    node.__block__ = out.__block__;
                    node.__context__ = out.body;
                    keep(out, parent);
                }
            }
            , 'TEMPLATE': {
                enter: function(node, parent) {
                    if(node.__consumed__)
                        return;

                    // Minor backtracking to find out if this template is tagged...
                    // Check if preceding node is a callable (tagged template).
                    // If so, capture the tag node so we can emit the full call
                    // and suppress the already-emitted tag identifier.
                    // KEYWORD["await","delete","void"], IDENTIFIER, PARENTHESIS, BRACES

                    if(!!~['STATEMENT', 'DECLARE'].indexOf(parent.type)) {
                        var cur = parent.body.indexOf(node)
                            , ofs = +(!!~['DECLARE'].indexOf(parent.type));

                        REWIND_PATTERN('KEYWORD["await","delete","void"], IDENTIFIER, PARENTHESIS, BRACES', parent, cur - ofs)
                            .THEN(function(n) {
                                node.body[0].isTagged = true;
                            });
                    }

                    var out = ({ type: 'TEMPLATE', body: [], index: node.index });
                    node.__context__ = out.body;
                    keep(out, parent);
                }
            }

            // ── Leaves ────────────────────────────────────────────────
            , 'WHITESPACE': { enter: function(node, parent) { if(!node.__consumed__) keepContext(node, parent); } }
            , 'COMMENT':    { enter: function(node, parent) { if(!node.__consumed__) keepContext(node, parent); } }
            , 'REGEX':      { enter: function(node, parent) { if(!node.__consumed__) keepContext(node, parent); } }
            , 'STRING':     { enter: function(node, parent) { if(!node.__consumed__) keepContext(node, parent); } }
            , 'NUMBER':     { enter: function(node, parent) { if(!node.__consumed__) keepContext(node, parent); } }
            , 'BIGINT':     { enter: function(node, parent) { if(!node.__consumed__) keepContext(node, parent); } }
            , 'IDENTIFIER': { enter: function(node, parent) { if(!node.__consumed__) keepContext(node, parent); } }

            // ── Synthetic nodes (opaque to further traversal) ─────────
            , 'CATCH_EMPTY':      { enter: keepContext }
            , 'DECLARE':          { enter: keepContext }
            , 'FUNCTION':         { enter: keepContext }
            , 'CLASS':            { enter: keepContext }
            , 'TYPEOF':           { enter: keepContext }
            , 'EXPONENT':         { enter: keepContext }
            , 'EXPONENT_ASSIGN':  { enter: keepContext }
            , 'NULLISH':          { enter: keepContext }
            , 'NULLISH_ASSIGN':   { enter: keepContext }
            , 'LOGICAL_ASSIGN':   { enter: keepContext }
            , 'OPTIONAL_CHAIN':   { enter: keepContext }
            , 'FOR_OF':           { enter: keepContext }
            , 'SPREAD_ARRAY':     { enter: keepContext }
            , 'SPREAD_OBJECT':    { enter: keepContext }
            , 'SPREAD_CALL':      { enter: keepContext }
            , 'OBJECT_SHORTHAND': { enter: keepContext }
            , 'GENERATOR':        { enter: keepContext }
            , 'ASYNC_FN':         { enter: keepContext }
            , 'AWAIT':            { enter: keepContext }
            , 'YIELD':            { enter: keepContext }
            , 'IMPORT':           { enter: keepContext }
            , 'EXPORT':           { enter: keepContext }
            , 'PIPELINE':         { enter: keepContext }
            , 'RESERVED_PROP':    { enter: keepContext }

            // ── KEYWORD handler ───────────────────────────────────────
            , 'KEYWORD': {
                enter: function(NODE, PARENT) {
                    if(NODE.__consumed__)
                        return;

                    var body = PARENT.body;
                    var isBlock = detectBlock(NODE, PARENT);
                    // If this node was moved into a DECLARE/FUNCTION/etc body,
                    // the DECLARE traversal will re-visit it with the correct parent.
                    if(body.indexOf(NODE) < 0) return;

                    // If preceded by '.' this keyword is a property name — skip.
                    // The OPERATOR('.') handler will convert it to ["keyword"].
                    var nodeIdx = body.indexOf(NODE);
                    for(var pi = nodeIdx - 1; pi >= 0; --pi) {
                        var prev = body[pi];
                        if(prev.type === 'WHITESPACE' || prev.type === 'COMMENT') continue;
                        if(prev.type === 'OPERATOR' && prev.value === '.') {
                            keepContext(NODE, PARENT);
                            return;
                        }
                        break;
                    }

                    // If followed by ':' this keyword *may* be a property name — skip.
                    // Convert it to "keyword".
                    for(var pi = nodeIdx + 1, opSeen = false; pi < body.length; ++pi) {
                        var next = body[pi];
                        if(next.type === 'WHITESPACE' || next.type === 'COMMENT') continue;
                        if(!opSeen && next.type === 'OPERATOR' && next.value === ':') {
                            opSeen = true;
                            continue;
                        }
                        if(opSeen && next.type === 'BRACES') {
                            var node = ({
                                type: 'RAW_STRING'
                                , id: NODE.id
                                , __raw__: (isBlock? NODE.value: '"' + NODE.value + '"')
                                , __idempotent__: true
                            });
                            body.splice(nodeIdx, 1, node);
                            keep(node, PARENT);
                            return;
                        }
                        break;
                    }

                    // ── export ─────────────────────────────────────
                    CONSUME_PATTERN('KEYWORD["export"]', PARENT, NODE)
                        .THEN(function($kw, $cursor, $parent) {
                            $kw.__consumed__ = true;
                            var raw = [];
                            var seenBrace = false;

                            while($cursor < body.length) {
                                var v = body[$cursor];

                                // hard stop: semicolon
                                if(v.type === 'OPERATOR' && v.value === ';') {
                                    v.__consumed__ = true;
                                    body.splice($cursor, 1);
                                    break;
                                }

                                // ASI: newline after closing BRACES (export { ... }\n)
                                if(seenBrace && v.type === 'WHITESPACE' && v.value.indexOf('\n') >= 0)
                                    break;

                                // ASI: next statement-level keyword — stop without consuming
                                if(false
                                    || (
                                        v.type === 'KEYWORD'
                                        && v.value !== 'function'   && v.value !== 'async'
                                        && v.value !== 'const'      && v.value !== 'let'
                                        && v.value !== 'var'        && v.value !== 'default'
                                        && v.value !== 'class'      && v.value !== 'new'
                                        && v.value !== 'typeof'     && v.value !== 'void'
                                        && v.value !== 'delete'     && v.value !== 'return'
                                        && v.value !== 'yield'      && v.value !== 'await'
                                    )
                                )
                                    break;

                                if(v.type === 'BRACES') seenBrace = true;

                                v.__module__ = true;
                                v.__consumed__ = true;
                                raw.push(v);
                                body.splice($cursor, 1);
                            }

                            var node = ({
                                parent: $parent
                                , id: randomNanoID()
                                , index: $kw.index
                                , type: 'EXPORT'
                                , raw: raw
                            });
                            body.splice($cursor, 0, node);
                            keep(node, $parent);
                        })

                        // ── import ─────────────────────────────────────
                        .ELSE_IF('KEYWORD["import"]', function($kw, $cursor, $parent) {
                            $kw.__consumed__ = true;
                            var raw = [];

                            while($cursor < body.length) {
                                var v = body[$cursor];

                                if(v.type === 'OPERATOR' && v.value === ';') {
                                    v.__consumed__ = true;
                                    body.splice($cursor, 1);
                                    break;
                                }

                                v.__module__ = true;
                                v.__consumed__ = true;
                                raw.push(v);
                                body.splice($cursor, 1);
                            }

                            var node = ({
                                parent: $parent
                                , id: randomNanoID()
                                , index: $kw.index
                                , type: 'IMPORT'
                                , raw: raw
                            });
                            body.splice($cursor, 0, node);
                            keep(node, $parent);
                        })

                        // ── typeof ─────────────────────────────────────
                        .ELSE_IF('KEYWORD["typeof"]', function($kw, $cursor, $parent) {
                            $kw.__consumed__ = true;
                            var expr = collectExpression(body, $cursor);
                            consumeRange(body, $cursor, expr.end - $cursor);

                            var node = ({
                                parent: $parent
                                , id: randomNanoID()
                                , index: $kw.index
                                , type: 'TYPEOF'
                                , operand: expr.nodes
                            });
                            body.splice($cursor, 0, node);
                            keep(node, $parent);
                        })

                        // ── async ──────────────────────────────────────
                        .ELSE_IF('KEYWORD["async"]', function($kw, $cursor, $parent) {
                            $kw.__consumed__ = false;
                            var fnNode = null;

                            PEEK_PATTERN('KEYWORD["function"], PARENTHESIS, IDENTIFIER', $parent, $cursor)
                                .THEN(function(n, p, cur) {
                                    $kw.__consumed__ = true;
                                    var innerExpr = collectExpression(body, $cursor);
                                    consumeRange(body, $cursor, innerExpr.end - $cursor);

                                    for(var _ii = 0; _ii < innerExpr.nodes.length; ++_ii)
                                        if(innerExpr.nodes[_ii])
                                            innerExpr.nodes[_ii].__consumed__ = false;

                                    if(transformCallbacks.__traverse__ && innerExpr.nodes.length)
                                        transformCallbacks.__traverse__(innerExpr.nodes, ({ body: innerExpr.nodes }));

                                    fnNode = ({
                                        parent: $parent
                                        , index: $kw.index
                                        , type: 'ASYNC_FN'
                                        , inner: innerExpr.nodes
                                    });
                                });

                            if(fnNode) {
                                body.splice($cursor, 0, fnNode);
                                keep(fnNode, $parent);
                            } else {
                                body.splice($cursor, 0, $kw);
                                keepContext($kw, $parent);
                            }
                        })

                        // ── await ──────────────────────────────────────
                        .ELSE_IF('KEYWORD["await"]', function($kw, $cursor, $parent) {
                            $kw.__consumed__ = true;
                            var expr = collectExpression(body, $cursor);
                            consumeRange(body, $cursor, expr.end - $cursor);

                            var node = ({
                                parent: $parent
                                , id: randomNanoID()
                                , index: $kw.index
                                , type: 'AWAIT'
                                , operand: expr.nodes
                            });
                            body.splice($cursor, 0, node);
                            keep(node, $parent);
                        })

                        // ── class ──────────────────────────────────────
                        .ELSE_IF('KEYWORD["class"]', function($cls, $cursor, $parent) {
                            $cls.__consumed__ = true;
                            var classId = null, superClass = null;

                            PEEK_PATTERN('IDENTIFIER', $parent, $cursor)
                                .THEN(function(n, p, cur) {
                                    classId = n;
                                    consume(body, cur.pos);
                                });

                            PEEK_PATTERN('KEYWORD["extends"]', $parent, $cursor)
                                .THEN(function(n, p, cur) {
                                    consume(body, cur.pos);

                                    PEEK_PATTERN('IDENTIFIER', $parent, cur)
                                        .THEN(function(n2, p2, cur2) {
                                            superClass = n2;
                                            consume(body, cur2.pos);
                                        });
                                });

                            var bracesNode = consume(body, skipDeadspace(body, $cursor));

                            var classNode = ({
                                parent: $parent
                                , index: $cls.index
                                , type: 'CLASS'
                                , id: classId
                                , superClass: superClass
                                , body: parseClassBody(bracesNode)
                            });
                            body.splice($cursor, 0, classNode);
                            keep(classNode, $parent);
                        })

                        // ── function / function* ───────────────────────
                        .ELSE_IF('KEYWORD["function"]', function($fn, $cursor, $parent) {
                            $fn.__consumed__ = true;
                            var isGenerator = false;

                            PEEK_PATTERN('OPERATOR["*"]', $parent, $cursor)
                                .THEN(function(n, p, cur) {
                                    isGenerator = true;
                                    consume(body, cur.pos);
                                });

                            var fnId   = null;
                            var fnKind = 'DECLARATION';

                            PEEK_PATTERN('IDENTIFIER', $parent, $cursor)
                                .THEN(function(n, p, cur) {
                                    fnId = n;
                                    consume(body, cur.pos);
                                })
                                .ELSE(function() { fnKind = 'EXPRESSION'; });

                            var parenNode  = consume(body, skipDeadspace(body, $cursor));
                            var bracesNode = consume(body, skipDeadspace(body, $cursor));

                            if(isGenerator) {
                                var genNode = ({
                                    parent: $parent, index: $fn.index
                                    , type: 'GENERATOR', fnName: fnId
                                    , params: parseParams(parenNode)
                                    , body: bracesNode.body
                                });
                                body.splice($cursor, 0, genNode);
                                keep(genNode, $parent);
                                if(transformCallbacks.__traverse__)
                                    transformCallbacks.__traverse__(genNode.body, genNode);
                            } else {
                                var fnNode = ({
                                    parent: $parent
                                    , index: $fn.index
                                    , type: 'FUNCTION'
                                    , kind: fnKind
                                    , id: fnId
                                    , params: parseParams(parenNode)
                                    , body: bracesNode.body
                                });
                                body.splice($cursor, 0, fnNode);
                                keep(fnNode, $parent);
                                if(transformCallbacks.__traverse__)
                                    transformCallbacks.__traverse__(fnNode.body, fnNode);
                            }
                        })

                        // ── do / while ───────────────────────────────────
                        .ELSE_IF('KEYWORD["while"], KEYWORD["do"]', function($kw, $cursor, $parent) {
                            $kw.__consumed__ = false;

                            PEEK_PATTERN('PARENTHESIS', $parent, $cursor)
                                .THEN(function(parenNode, p, cur) {
                                    head: for(var i = cur.pos + 1; i < $parent.body.length; ++i) {
                                        var pbt = $parent.body[i];

                                        if(
                                            pbt.type === 'WHITESPACE' || pbt.type === 'COMMENT'
                                        ) continue;

                                        if(pbt.type === 'BRACES') {
                                            var id = pbt.id + '_TIMER_QUEUE';
                                            var prior = pbt.body.find(function(n) { return querySelector('RAW_STRING#' + id, n) });

                                            if(!prior)
                                                pbt.body.splice(0, 0, {
                                                    type: 'RAW_STRING'
                                                    , id: id
                                                    , __raw__: globalEmptyTimerQueue.full + '();'
                                                    , __idempotent__: true
                                                });

                                            break head;
                                        }
                                    }

                                    body.splice($cursor, 0, $kw);
                                    keepContext($kw, $parent);
                                })
                                .ELSE(function() {
                                    // no PARENTHESIS found — put $kw back
                                    body.splice($cursor, 0, $kw);
                                    keepContext($kw, $parent);
                                });
                        })

                        // ── for...of ───────────────────────────────────
                        .ELSE_IF('KEYWORD["for"]', function($kw, $cursor, $parent) {
                            $kw.__consumed__ = false;

                            PEEK_PATTERN('PARENTHESIS', $parent, $cursor)
                                .THEN(function(parenNode, p, cur) {
                                    var ofIdx = -1;

                                    head: for(var i = 0; i < parenNode.body.length; ++i) {
                                        var pbt = parenNode.body[i];

                                        if(
                                            pbt.type === 'WHITESPACE' || pbt.type === 'COMMENT'
                                        ) continue;

                                        if(
                                            !~ofIdx
                                            && (pbt.type === 'KEYWORD' || pbt.type === 'IDENTIFIER')
                                            && pbt.value === 'of'
                                        ) {
                                            ofIdx = i;
                                            break head;
                                        }
                                    }

                                    if(ofIdx < 0) {
                                        // plain for — CONSUME_PATTERN spliced $kw; put it back
                                        body.splice($cursor, 0, $kw);
                                        keepContext($kw, $parent);
                                        return;
                                    }

                                    $kw.__consumed__ = true;
                                    consume(body, cur.pos); // remove + mark PARENTHESIS

                                    var lhsNodes = parenNode.body.slice(0, ofIdx);
                                    var rhsNodes = parenNode.body.slice(ofIdx + 1);

                                    var owningBody = $parent.body
                                        , forOfBody = [];

                                    if(owningBody && owningBody.length) {
                                        body: for(var i = $cursor, eatNext = false; !!~i && i < owningBody.length; ++i) {
                                            var pbt = owningBody[i];

                                            if(baseline.nullish(pbt))
                                                break body;

                                            if(
                                                pbt.type === 'WHITESPACE'
                                                || pbt.type === 'COMMENT'
                                            ) continue body;

                                            pbt.kind = 'STATEMENT_BODY';
                                            pbt.__prehandle__ = true;

                                            if(pbt.type === 'OPERATOR' && pbt.value === ',') {
                                                eatNext = true;
                                                continue body;
                                            }

                                            if(false
                                                || (pbt.type === 'BRACES' && !eatNext)
                                                || (true
                                                    && !!~['OPERATOR', 'END_OF_FILE'].indexOf(pbt.type)
                                                    && !~[';', '\0'].indexOf(pbt.value)
                                                )
                                            ) {
                                                if(pbt.type === 'BRACES')
                                                    pbt.body.splice(0, 0, {
                                                        type: 'RAW_STRING'
                                                        , __raw__: globalEmptyTimerQueue.full + '();'
                                                    });

                                                break body;
                                            }

                                            eatNext = false;
                                        }
                                    }

                                    var node = ({
                                        parent: $parent
                                        , id: randomNanoID()
                                        , index: $kw.index
                                        , type: 'FOR_OF'
                                        , lhs: lhsNodes
                                        , rhs: rhsNodes
                                        , body: forOfBody
                                    });

                                    node.lhs.rhs = node.rhs;
                                    node.rhs.lhs = node.lhs;

                                    body.splice(cur.pos, 0, node);
                                    keep(node, $parent);
                                })
                                .ELSE(function() {
                                    // no PARENTHESIS found — put $kw back
                                    body.splice($cursor, 0, $kw);
                                    keepContext($kw, $parent);
                                });
                        })

                        // ── yield ──────────────────────────────────────
                        .ELSE_IF('KEYWORD["yield"]', function($kw, $cursor, $parent) {
                            $kw.__consumed__ = true;
                            var isDelegation = false;

                            PEEK_PATTERN('OPERATOR["*"]', $parent, $cursor)
                                .THEN(function(n, p, cur) {
                                    isDelegation = true;
                                    consume(body, cur.pos);
                                });

                            var expr = collectExpression(body, $cursor);
                            consumeRange(body, $cursor, expr.end - $cursor);

                            var node = ({
                                parent: $parent
                                , id: randomNanoID()
                                , index: $kw.index
                                , type: 'YIELD'
                                , delegation: isDelegation
                                , operand: expr.nodes
                            });
                            body.splice($cursor, 0, node);
                            keep(node, $parent);
                        })

                        // ── var / const / let / using ───────────────────────
                        .ELSE_IF('KEYWORD["var","let","const","using"]', function($kw, $cursor, $parent) {
                            $kw.__consumed__ = true;
                            // ── var / const / let / using ──────────────
                            var kind = $kw.value === 'const'
                                ? 'CONST'
                                : $kw.value === 'let'
                                    ? 'LET'
                                    : $kw.value === 'using'
                                        ? 'USING'
                                        : 'VAR';
                            var eod = false;

                            while($cursor < body.length && !eod) {
                                var deID = randomNanoID();
                                var decl = {
                                    parent: $parent
                                    , index: $kw.index
                                    , type: 'DECLARE'
                                    , kind: kind
                                    , id: [kind, deID].join('-')
                                    , body: []
                                };
                                var cur = { pos: $cursor, '\b': PEEK_PATTERN };
                                var rhsNodes = []; // original RHS tokens (pre-transform)

                                PEEK_PATTERN('BRACKETS, BRACES', $parent, cur)
                                    .THEN(function(n1, p1, cur) {
                                        n1.__consumed__ = true;
                                        decl.body.push(parseDestructPattern(n1));
                                        consume(body, cur.pos);
                                    })
                                    .ELSE_IF('IDENTIFIER, KEYWORD', function(n1, p1, cur) {
                                        n1.__consumed__ = true;
                                        decl.body.push(n1);
                                        consume(body, cur.pos);
                                    })
                                    .ELSE(function() {
                                        eod = true;
                                    });

                                if(!eod) {
                                    PEEK_PATTERN('OPERATOR["="]', $parent, cur)
                                        .THEN(function(n2, p2, cur) {
                                            n2.__consumed__ = true;
                                            consume(body, cur.pos); // consume '='

                                            var eob = false;

                                            while(cur.pos < body.length && !eob)
                                                PEEK_PATTERN('OPERATOR[",",";"], END_OF_FILE', $parent, cur)
                                                    .THEN(function(n4, p4, cur) {
                                                        if(n4.value !== '\0') {
                                                            n4.__consumed__ = true;
                                                            consume(body, cur.pos);
                                                        }
                                                        eob = true;
                                                        eod = (n4.value !== ',');
                                                    })
                                                    .ELSE(function(n4, p4, cur) {
                                                        if(!n4) return;
                                                        // splice only — NOT consume() — traversal will process
                                                        rhsNodes.push(n4);
                                                        decl.body.push(n4);
                                                        body.splice(cur.pos, 1);
                                                    });
                                        })
                                        .ELSE_IF('OPERATOR[",",";"], END_OF_FILE', function(n2, p2, cur) {
                                            if(n2.value !== '\0') {
                                                n2.__consumed__ = true;
                                                consume(body, cur.pos);
                                            }
                                            eod = (n2.value !== ',');
                                        })
                                        .ELSE(function() {
                                            eod = true;
                                        });
                                }

                                $cursor = cur.pos;
                                body.splice($cursor, 0, decl);
                                keep(decl, $parent);
                                // Traverse DECLARE's RHS body now — the outer snapshot
                                // won't visit this newly-inserted DECLARE node.
                                if(transformCallbacks.__traverse__)
                                    transformCallbacks.__traverse__(decl.body, decl);
                                if(transformCallbacks.__traverse__){
                                    var _lhs0=decl.body[0];
                                    if(_lhs0&&(_lhs0.type === 'DESTRUCT_ARRAY' || _lhs0.type === 'DESTRUCT_OBJECT'))
                                        (function _tdd(dn) {
                                            var _its=dn.elements||dn.props||[];
                                            for(var _di=0;_di<_its.length;++_di){
                                                var _it=_its[_di]; if(!_it) continue;
                                                if(_it.initial&&_it.initial.length){
                                                    for(var _dj=0;_dj<_it.initial.length;++_dj)
                                                        if(_it.initial[_dj]) _it.initial[_dj].__consumed__=false;
                                                    transformCallbacks.__traverse__(_it.initial,{body:_it.initial});
                                                }
                                                if(_it.value&&(_it.value.type==='DESTRUCT_ARRAY'||_it.value.type==='DESTRUCT_OBJECT'))
                                                    _tdd(_it.value);
                                            }
                                        }(_lhs0));
                                }
                                // Mark original RHS nodes consumed so the STATEMENT
                                // snapshot's visit of them is a no-op (they've been
                                // transformed in-place inside decl.body already).
                                for(var ri = 0; ri < rhsNodes.length; ++ri)
                                    rhsNodes[ri].__consumed__ = true;
                                ++$cursor;
                            }
                        })

                        // ── catch ──────────────────────────────────────
                        .ELSE_IF('KEYWORD["catch"]', function($kw, $cursor, $parent) {
                            PEEK_PATTERN('BRACES', $parent, $cursor)
                                .THEN(function(parenNode, p, cur) {
                                    $kw.__consumed__ = true;

                                    var braces = consume(body, cur.pos); // remove + mark BRACES

                                    var node = ({
                                        parent: $parent
                                        , id: randomNanoID()
                                        , index: $kw.index
                                        , type: 'CATCH_EMPTY'
                                        , value: braces
                                    });
                                    body.splice(cur.pos, 0, node);
                                    keep(node, $parent);
                                })
                                .ELSE(function() {
                                    // no BRACES found — put $kw back
                                    body.splice($cursor, 0, $kw);
                                    keepContext($kw, $parent);
                                });
                        })

                        // ── everything else passes through ─────────────
                        .ELSE(function($none, $cursor, $parent) {
                            keepContext(NODE, PARENT);
                        });
                }
            }

            // ── OPERATOR handler ──────────────────────────────────────
            , 'OPERATOR': {
                enter: function(NODE, PARENT) {
                    if(NODE.__consumed__)
                        return;

                    var body = PARENT.body
                        , ctx = baseline.coalesce(PARENT.__context__, []);
                    // If moved into a DECLARE/etc body, skip — re-visited with correct parent.
                    if(body.indexOf(NODE) < 0) return;

                    // ── Arrow function  (…) => body ───────────────────────────
                    if(NODE.value === '=>') {
                        var arrowHead  = null;
                        var arrowBody  = null;
                        var arrowStart = null;
                        var arrowIsBlock = false;

                        REWIND_PATTERN('PARENTHESIS, IDENTIFIER', PARENT, NODE)
                            .THEN(function(paramNode, p, cur) {
                                arrowStart = cur.pos;
                                arrowHead  = paramNode.type === 'PARENTHESIS'
                                    ? parseParams(paramNode)
                                    : [{
                                        parent: null
                                        , index: paramNode.index
                                        , type: 'PARAM'
                                        , rest: false
                                        , value: paramNode
                                        , initial: null
                                    }];

                                paramNode.__consumed__ = true;
                                NODE.__consumed__ = true;

                                consume(body, cur.pos); // remove param node
                                consume(ctx, cur.pos);
                                consume(body, body.indexOf(NODE)); // remove '=>' (shifted left)
                                consume(ctx, body.indexOf(NODE));

                                var cur2 = { pos: arrowStart, '\b': PEEK_PATTERN };

                                PEEK_PATTERN('BRACES', PARENT, cur2)
                                    .THEN(function(braces, p2, c2) {
                                        arrowIsBlock = true;
                                        arrowBody = braces.body;
                                        consume(body, c2.pos);
                                        consume(ctx, c2.pos);
                                    })
                                    .ELSE(function(n, p2, c2) {
                                        arrowBody = [];
                                        var eob = false;

                                        while(c2.pos < body.length && !eob) {
                                            PEEK_PATTERN('OPERATOR[",",";"], END_OF_FILE', PARENT, c2)
                                                .THEN(function(n3, p3, c3) { eob = true })
                                                .ELSE(function(n3, p3, c3) {
                                                    if(!n3) return;

                                                    // Captures bad actors...
                                                    if(n3.type === 'BRACES' && !arrowBody.length) {
                                                        arrowIsBlock = true;
                                                        arrowBody = n3.body;
                                                        eob = true;
                                                    }

                                                    n3.__consumed__ = true;
                                                    arrowBody.push(n3);
                                                    consume(body, c3.pos);
                                                    consume(ctx, c3.pos);
                                                });
                                        }
                                    });
                            });

                        if(arrowHead !== null) {
                            if(!arrowIsBlock)
                                for(var _ai = 0; _ai < arrowBody.length; ++_ai)
                                    if(arrowBody[_ai])
                                        arrowBody[_ai].__consumed__ = false;

                            if(transformCallbacks.__traverse__ && arrowBody.length)
                                transformCallbacks.__traverse__(arrowBody, ({ body:arrowBody }));

                            var fnNode = ({
                                parent: PARENT
                                , index: NODE.index
                                , type: 'FUNCTION'
                                , kind: 'ARROW'
                                , isBlock: arrowIsBlock
                                , id: randomNanoID()
                                , params: arrowHead
                                , body: arrowBody
                            });

                            body.splice(arrowStart, 0, fnNode);
                            ctx.splice(arrowStart, 0, fnNode);
                            keep(fnNode, PARENT);

                            return;
                        }
                    }

                    // ── Exponentiation assign  a **= b ────────────────────────
                    if(NODE.value === '**=') {
                        REWIND_PATTERN('IDENTIFIER, KEYWORD, BRACKETS', PARENT, NODE)
                            .THEN(function(lhs, p, cur) {
                                lhs.__consumed__ = true;
                                NODE.__consumed__ = true;
                                consume(body, cur.pos); // remove lhs
                                cur.pos = skipDeadspace(body, cur.pos); // skip ws before op
                                consume(body, cur.pos); // remove '**=' (shifted left)

                                var lhsNodes = [lhs];

                                // Extend lhs backward through any preceding member-expression
                                // chain so that `__['name'] **=` and `__.name **=` are
                                // captured whole rather than just the rightmost node.
                                extending: while(cur.pos > 0) {
                                    var pi = cur.pos - 1;
                                    while(pi >= 0 && body[pi] && (body[pi].type === 'WHITESPACE' || body[pi].type === 'COMMENT')) --pi;
                                    if(pi < 0 || !body[pi]) break extending;

                                    var prev = body[pi];

                                    // Absorb dot or #name operator
                                    if(prev.type === 'OPERATOR' && (prev.value === '.' || prev.value.charAt(0) === '#')) {
                                        prev.__consumed__ = true;
                                        consume(body, pi);
                                        lhsNodes.unshift(prev);
                                        cur.pos = pi;
                                        continue extending;
                                    }

                                    // Absorb base before dot/#-op or bare subscript
                                    var head = lhsNodes[0];
                                    var headIsDotOp    = head.type === 'OPERATOR' && (head.value === '.' || head.value.charAt(0) === '#');
                                    var headIsSubscript = head.type === 'BRACKETS';

                                    if(headIsDotOp || headIsSubscript) {
                                        if(false
                                            || prev.type === 'IDENTIFIER'
                                            || prev.type === 'KEYWORD'
                                            || prev.type === 'BRACKETS'
                                        ) {
                                            prev.__consumed__ = true;
                                            consume(body, pi);
                                            lhsNodes.unshift(prev);
                                            cur.pos = pi;
                                            continue extending;
                                        }
                                    }

                                    break extending;
                                }

                                var rhs = collectExpression(body, cur.pos);
                                consumeRange(body, cur.pos, rhs.end - cur.pos);

                                var node = ({
                                    parent: PARENT
                                    , id: randomNanoID(6)
                                    , index: NODE.index
                                    , type: 'EXPONENT_ASSIGN'
                                    , lhs: lhsNodes
                                    , rhs: rhs.nodes
                                });
                                body.splice(cur.pos, 0, node);
                                keep(node, PARENT);
                            });

                        return;
                    }

                    // ── Logical assign  a ||= b  a &&= b ─────────────────────
                    if(NODE.value === '||=' || NODE.value === '&&=') {
                        REWIND_PATTERN('IDENTIFIER, KEYWORD, BRACKETS', PARENT, NODE)
                            .THEN(function(lhs, p, cur) {
                                lhs.__consumed__ = true;
                                NODE.__consumed__ = true;
                                consume(body, cur.pos); // remove lhs
                                cur.pos = skipDeadspace(body, cur.pos); // skip ws before op
                                consume(body, cur.pos); // remove '&&=' (shifted left)

                                var lhsNodes = [lhs];

                                // Extend lhs backward through any preceding member-expression
                                // chain so that `__['name'] ||=` and `__.name &&=` are
                                // captured whole rather than just the rightmost node.
                                extending: while(cur.pos > 0) {
                                    var pi = cur.pos - 1;
                                    while(pi >= 0 && body[pi] && (body[pi].type === 'WHITESPACE' || body[pi].type === 'COMMENT')) --pi;
                                    if(pi < 0 || !body[pi]) break extending;

                                    var prev = body[pi];

                                    // Absorb dot or #name operator
                                    if(prev.type === 'OPERATOR' && (prev.value === '.' || prev.value.charAt(0) === '#')) {
                                        prev.__consumed__ = true;
                                        consume(body, pi);
                                        lhsNodes.unshift(prev);
                                        cur.pos = pi;
                                        continue extending;
                                    }

                                    // Absorb base before dot/#-op or bare subscript
                                    var head = lhsNodes[0];
                                    var headIsDotOp    = head.type === 'OPERATOR' && (head.value === '.' || head.value.charAt(0) === '#');
                                    var headIsSubscript = head.type === 'BRACKETS';

                                    if(headIsDotOp || headIsSubscript) {
                                        if(false
                                            || prev.type === 'IDENTIFIER'
                                            || prev.type === 'KEYWORD'
                                            || prev.type === 'BRACKETS'
                                        ) {
                                            prev.__consumed__ = true;
                                            consume(body, pi);
                                            lhsNodes.unshift(prev);
                                            cur.pos = pi;
                                            continue extending;
                                        }
                                    }

                                    break extending;
                                }

                                var rhs = collectExpression(body, cur.pos);
                                consumeRange(body, cur.pos, rhs.end - cur.pos);

                                var node = ({
                                    parent: PARENT
                                    , id: randomNanoID(6)
                                    , index: NODE.index
                                    , type: 'LOGICAL_ASSIGN'
                                    , op: NODE.value
                                    , lhs: lhsNodes
                                    , rhs: rhs.nodes
                                });
                                body.splice(cur.pos, 0, node);
                                keep(node, PARENT);
                            });

                        return;
                    }

                    // ── Nullish assign  a ??= b ───────────────────────────────
                    if(NODE.value === '??=') {
                        REWIND_PATTERN('IDENTIFIER, KEYWORD, BRACKETS', PARENT, NODE)
                            .THEN(function(lhs, p, cur) {
                                lhs.__consumed__ = true;
                                NODE.__consumed__ = true;
                                consume(body, cur.pos); // remove lhs
                                cur.pos = skipDeadspace(body, cur.pos); // skip ws before op
                                consume(body, cur.pos); // remove '??=' (shifted left)

                                var lhsNodes = [lhs];

                                // Extend lhs backward through any preceding member-expression
                                // chain so that `__['name'] ??=` and `__.name ??=` are
                                // captured whole rather than just the rightmost node.
                                extending: while(cur.pos > 0) {
                                    var pi = cur.pos - 1;
                                    while(pi >= 0 && body[pi] && (body[pi].type === 'WHITESPACE' || body[pi].type === 'COMMENT')) --pi;
                                    if(pi < 0 || !body[pi]) break extending;

                                    var prev = body[pi];

                                    // Absorb dot or #name operator
                                    if(prev.type === 'OPERATOR' && (prev.value === '.' || prev.value.charAt(0) === '#')) {
                                        prev.__consumed__ = true;
                                        consume(body, pi);
                                        lhsNodes.unshift(prev);
                                        cur.pos = pi;
                                        continue extending;
                                    }

                                    // Absorb base before dot/#-op or bare subscript
                                    var head = lhsNodes[0];
                                    var headIsDotOp    = head.type === 'OPERATOR' && (head.value === '.' || head.value.charAt(0) === '#');
                                    var headIsSubscript = head.type === 'BRACKETS';

                                    if(headIsDotOp || headIsSubscript) {
                                        if(false
                                            || prev.type === 'IDENTIFIER'
                                            || prev.type === 'KEYWORD'
                                            || prev.type === 'BRACKETS'
                                        ) {
                                            prev.__consumed__ = true;
                                            consume(body, pi);
                                            lhsNodes.unshift(prev);
                                            cur.pos = pi;
                                            continue extending;
                                        }
                                    }

                                    break extending;
                                }

                                var rhs = collectExpression(body, cur.pos);
                                consumeRange(body, cur.pos, rhs.end - cur.pos);

                                var node = ({
                                    parent: PARENT
                                    , id: randomNanoID(6)
                                    , index: NODE.index
                                    , type: 'NULLISH_ASSIGN'
                                    , lhs: lhsNodes
                                    , rhs: rhs.nodes
                                });
                                body.splice(cur.pos, 0, node);
                                keep(node, PARENT);
                            });

                        return;
                    }

                    // ── Nullish coalesce  a ?? b ──────────────────────────────
                    if(NODE.value === '??') {
                        REWIND_PATTERN('IDENTIFIER, KEYWORD, PARENTHESIS, BRACKETS, NULLISH, OPTIONAL_CHAIN, IDENTIFIER.PRIVATE, NUMBER, STRING', PARENT, NODE)
                            .THEN(function(lhs, p, cur) {
                                lhs.__consumed__ = true;
                                NODE.__consumed__ = true;
                                consume(body, cur.pos); // remove lhs
                                cur.pos = skipDeadspace(body, cur.pos); // skip ws before op
                                consume(body, cur.pos); // remove '??' (shifted left)

                                var PREFIX_KW = { 'void':1, 'typeof':1, 'delete':1, 'new':1 };
                                var lhsNodes = [lhs];

                                // Extend lhs backward through any preceding member-expression
                                // chain. REWIND finds the rightmost node before ??, which may
                                // be a BRACKETS subscript or PARENTHESIS call. Walk back to
                                // absorb dot-operators, #name-operators, and their bases so
                                // `this.#listeners[event]` is captured whole rather than just
                                // `[event]`.
                                extending: while (cur.pos > 0) {
                                    var pi = cur.pos - 1;
                                    while (pi >= 0 && body[pi] && (body[pi].type === 'WHITESPACE' || body[pi].type === 'COMMENT')) --pi;
                                    if (pi < 0 || !body[pi]) break extending;

                                    var prev = body[pi];

                                    // Absorb a preceding dot or #name operator, then loop to
                                    // absorb the base before it on the next iteration.
                                    if (prev.type === 'OPERATOR' && (prev.value === '.' || prev.value.charAt(0) === '#')) {
                                        prev.__consumed__ = true;
                                        consume(body, pi);
                                        lhsNodes.unshift(prev);
                                        cur.pos = pi;
                                        continue extending;
                                    }

                                    // Absorb a base IDENTIFIER/KEYWORD/BRACKETS/PARENTHESIS
                                    // only when the innermost lhsNodes head is a dot/#-op
                                    // (meaning we just absorbed one and need its left operand),
                                    // or when the current lhs head is a BRACKETS/PARENTHESIS
                                    // with no dot (bare subscript: `arr[i]`, `fn()[0]`).
                                    var head = lhsNodes[0];
                                    var headIsDotOp = head.type === 'OPERATOR' && (head.value === '.' || head.value.charAt(0) === '#');
                                    var headIsSubscript = head.type === 'BRACKETS' || head.type === 'PARENTHESIS';

                                    if (headIsDotOp || headIsSubscript) {
                                        if (prev.type === 'IDENTIFIER' || prev.type === 'KEYWORD'
                                        || prev.type === 'PARENTHESIS' || prev.type === 'BRACKETS') {
                                            prev.__consumed__ = true;
                                            consume(body, pi);
                                            lhsNodes.unshift(prev);
                                            cur.pos = pi;
                                            continue extending;
                                        }
                                    }

                                    // Absorb prefix keywords (void, typeof, delete, new)
                                    if ((prev.type === 'KEYWORD' || prev.type === 'IDENTIFIER') && PREFIX_KW[prev.value]) {
                                        prev.__consumed__ = true;
                                        consume(body, pi);
                                        lhsNodes.unshift(prev);
                                        cur.pos = pi;
                                        continue extending;
                                    }

                                    break extending;
                                }
                                var operands = [lhsNodes];
                                var scanning   = true;

                                while(scanning) {
                                    var next = body[skipDeadspace(body, cur.pos)];

                                    if(next && next.type === 'OPERATOR' && next.value === '??') {
                                        next.__consumed__ = true;
                                        consumeRange(body, cur.pos, skipDeadspace(body, cur.pos) - cur.pos);
                                        consume(body, cur.pos); // consume chained ??

                                        var rhs = collectExpression(body, cur.pos);
                                        consumeRange(body, cur.pos, rhs.end - cur.pos);
                                        operands.push(rhs.nodes);
                                    } else {
                                        var rhs = collectExpression(body, cur.pos);
                                        consumeRange(body, cur.pos, rhs.end - cur.pos);
                                        operands.push(rhs.nodes);
                                        scanning = false;
                                    }
                                }

                                var node = ({
                                    parent: PARENT
                                    , id: randomNanoID()
                                    , index: NODE.index
                                    , type: 'NULLISH'
                                    , operands: operands
                                });
                                body.splice(cur.pos, 0, node);
                                keep(node, PARENT);
                            });

                        return;
                    }

                    // ── Exponentiation  a ** b ────────────────────────────────
                    if(NODE.value === '**') {
                        REWIND_PATTERN('IDENTIFIER, KEYWORD, PARENTHESIS, BRACKETS, NULLISH, OPTIONAL_CHAIN, IDENTIFIER.PRIVATE, NUMBER', PARENT, NODE)
                            .THEN(function(lhs, p, cur) {
                                lhs.__consumed__ = true;
                                NODE.__consumed__ = true;
                                consume(body, cur.pos); // remove lhs
                                cur.pos = skipDeadspace(body, cur.pos); // skip ws before op
                                consume(body, cur.pos); // remove '**' (shifted left)

                                var rhs = collectExpression(body, cur.pos);
                                consumeRange(body, cur.pos, rhs.end - cur.pos);
                                if(transformCallbacks.__traverse__ && rhs.nodes.length){
                                    for(var _ri = 0; _ri < rhs.nodes.length; ++_ri)
                                        if(rhs.nodes[_ri])
                                            rhs.nodes[_ri].__consumed__ = false;
                                    transformCallbacks.__traverse__(rhs.nodes,({body:rhs.nodes}));
                                }

                                var node = ({
                                    parent: PARENT
                                    , id: randomNanoID()
                                    , index: NODE.index
                                    , type: 'EXPONENT'
                                    , lhs: [lhs]
                                    , rhs: rhs.nodes
                                });

                                node.lhs.rhs = node.rhs;
                                node.rhs.lhs = node.lhs;

                                body.splice(cur.pos, 0, node);
                                keep(node, PARENT);
                            });

                        return;
                    }

                    // ── Optional chain  a?.b  a?.[x]  a?.() ─────────────────
                    if(NODE.value === '?.') {
                        REWIND_PATTERN('IDENTIFIER, KEYWORD, PARENTHESIS, BRACKETS, NULLISH, OPTIONAL_CHAIN, IDENTIFIER.PRIVATE, NUMBER, STRING', PARENT, NODE)
                            .THEN(function(lhs, p, cur) {
                                lhs.__consumed__ = true;
                                NODE.__consumed__ = true;
                                consume(body, cur.pos);
                                cur.pos = skipDeadspace(body, cur.pos);
                                consume(body, cur.pos); // remove '?.'

                                var lhsNodes = [lhs];

                                extending: while(cur.pos > 0) {
                                    var pi = cur.pos - 1;
                                    while(pi >= 0 && body[pi] && (body[pi].type === 'WHITESPACE' || body[pi].type === 'COMMENT')) --pi;
                                    if(pi < 0 || !body[pi]) break extending;

                                    var prev = body[pi];

                                    if(prev.type === 'OPERATOR' && (prev.value === '.' || prev.value.charAt(0) === '#')) {
                                        prev.__consumed__ = true;
                                        consume(body, pi);
                                        lhsNodes.unshift(prev);
                                        cur.pos = pi;
                                        continue extending;
                                    }

                                    var head = lhsNodes[0];
                                    var headIsDotOp = head.type === 'OPERATOR' && (head.value === '.' || head.value.charAt(0) === '#');
                                    var headIsSubscript = head.type === 'BRACKETS' || head.type === 'PARENTHESIS';

                                    if(headIsDotOp || headIsSubscript) {
                                        if(prev.type === 'IDENTIFIER' || prev.type === 'KEYWORD'
                                        || prev.type === 'PARENTHESIS' || prev.type === 'BRACKETS') {
                                            prev.__consumed__ = true;
                                            consume(body, pi);
                                            lhsNodes.unshift(prev);
                                            cur.pos = pi;
                                            continue extending;
                                        }
                                    }

                                    var PREFIX_KW = { 'void':1, 'typeof':1, 'delete':1, 'new':1 };
                                    if((prev.type === 'KEYWORD' || prev.type === 'IDENTIFIER') && PREFIX_KW[prev.value]) {
                                        prev.__consumed__ = true;
                                        consume(body, pi);
                                        lhsNodes.unshift(prev);
                                        cur.pos = pi;
                                        continue extending;
                                    }

                                    break extending;
                                }
                                var lhsSynth = ({
                                    type: 'RAW_STRING'
                                    , __raw__: lhsNodes.map(function(n) { return generate(n) }).join('')
                                });

                                PEEK_PATTERN('IDENTIFIER, BRACKETS, PARENTHESIS', PARENT, cur)
                                    .THEN(function(access, p2, cur2) {
                                        access.__consumed__ = true;
                                        consume(body, cur2.pos);

                                        var node = ({
                                            parent: PARENT
                                            , id: randomNanoID(6)
                                            , index: NODE.index
                                            , type: 'OPTIONAL_CHAIN'
                                            , object: lhsSynth
                                            , access: access
                                        });
                                        body.splice(cur2.pos, 0, node);
                                        keep(node, PARENT);
                                    });
                            });
                    }

                    // ── Pipeline  x |> f ─────────────────────────────────────
                    if(NODE.value === '|>' && __OPTIONS__.allow_proposals) {
                        REWIND_PATTERN('IDENTIFIER, KEYWORD, PARENTHESIS, BRACKETS, NULLISH, OPTIONAL_CHAIN, IDENTIFIER.PRIVATE, NUMBER, STRING', PARENT, NODE)
                            .THEN(function(lhs, p, cur) {
                                lhs.__consumed__ = true;
                                NODE.__consumed__ = true;
                                consume(body, cur.pos); // remove lhs
                                cur.pos = skipDeadspace(body, cur.pos); // skip ws before op
                                consume(body, cur.pos); // remove '|>' (shifted left)

                                var UNARY_OPS = { '-':1, '+':1, '!':1, '~':1 };
                                var lhsStr = generate(lhs);
                                while(cur.pos > 0) {
                                    var ui = cur.pos-1;
                                    while(
                                        ui >= 0
                                        && body[ui]
                                        && (body[ui].type === 'WHITESPACE' || body[ui].type === 'COMMENT')
                                    )
                                        --ui;

                                    if(
                                        ui < 0
                                        || !body[ui]
                                        || body[ui].type !== 'OPERATOR'
                                        || !UNARY_OPS[body[ui].value]
                                    )
                                        break;

                                    var un = body[ui];

                                    un.__consumed__ = true;
                                    consume(body,ui);
                                    lhsStr = un.value + lhsStr;
                                    cur.pos = ui;
                                }

                                var lhsFinal=lhsStr===generate(lhs)?lhs:({type:'RAW_STRING',__raw__:lhsStr});
                                var stages = [[lhsFinal]];
                                var scanning  = true;

                                while(scanning) {
                                    var rhs = collectExpression(body, cur.pos);
                                    consumeRange(body, cur.pos, rhs.end - cur.pos);
                                    stages.push(rhs.nodes);

                                    // skip whitespace before checking for chained |>
                                    var peekPos = skipDeadspace(body, cur.pos);
                                    var next = body[peekPos];
                                    scanning = next && next.type === 'OPERATOR' && next.value === '|>';

                                    if(scanning) {
                                        // consume any leading deadspace then the |>
                                        consumeRange(body, cur.pos, peekPos - cur.pos);
                                        next.__consumed__ = true;
                                        consume(body, cur.pos); // consume '|>'
                                    }
                                }

                                var node = ({
                                    parent: PARENT
                                    , id: randomNanoID()
                                    , index: NODE.index
                                    , type: 'PIPELINE'
                                    , stages: stages
                                });
                                body.splice(cur.pos, 0, node);
                                keep(node, PARENT);
                            });

                        return;
                    }

                    // ── Reserved property access  obj.class ──────────────────
                    if(NODE.value === '.') {
                        PEEK_PATTERN('KEYWORD, IDENTIFIER', PARENT, NODE)
                            .THEN(function(propNode, p, cur) {
                                if(propNode.type !== 'KEYWORD' && RESERVED_KEYWORDS.has(propNode.value) !== true) {
                                    keepContext(NODE, PARENT);

                                    return;
                                }

                                propNode.__consumed__ = true;
                                consume(body, cur.pos); // remove prop name

                                REWIND_PATTERN('IDENTIFIER, PARENTHESIS, BRACKETS', PARENT, NODE)
                                    .THEN(function(obj, p2, cur2) {
                                        obj.__consumed__ = true;
                                        NODE.__consumed__ = true;
                                        consume(body, cur2.pos); // remove object
                                        consume(body, cur2.pos); // remove '.' (shifted left)

                                        var node = ({
                                            parent: PARENT
                                            , id: randomNanoID()
                                            , index: NODE.index
                                            , type: 'RESERVED_PROP'
                                            , object: obj
                                            , prop: propNode.value
                                        });
                                        body.splice(cur2.pos, 0, node);
                                        keep(node, PARENT);
                                    })
                                    .ELSE(function() { keepContext(NODE, PARENT) });
                            })
                            .ELSE(function() { keepContext(NODE, PARENT) });

                        return;
                    }

                    // ── Destructuring assignment  [a,b] = rhs  /  {a,b} = rhs ──
                    // Catches bare (no var/let/const) destructuring assignments.
                    // REWIND finds the preceding BRACKETS/BRACES, reclaims it, removes
                    // the stale keepContext'd copy from __context__, then emits a
                    // DECLARE(ASSIGN) node that generate() renders without `var`.
                    if(NODE.value === '=') {
                        var _prevNode = null;
                        var _prevPos  = -1;
                        REWIND_PATTERN('BRACKETS, BRACES', PARENT, NODE)
                            .THEN(function(lhs, p, cur) {
                                _prevNode = lhs;
                                _prevPos  = cur.pos;
                            });

                        if(_prevNode !== null) {
                            // Check the token before _prevNode — if it connects to _prevNode
                            // as a member expression (dot, identifier, closing bracket/paren),
                            // this is a subscript assignment not a destructuring pattern.
                            var _beforePos = _prevPos - 1;
                            while(_beforePos >= 0 && body[_beforePos]
                            && (body[_beforePos].type === 'WHITESPACE' || body[_beforePos].type === 'COMMENT'))
                                --_beforePos;

                            if(_beforePos >= 0 && body[_beforePos]) {
                                var _before = body[_beforePos];
                                if(false
                                    || _before.type === 'IDENTIFIER'
                                    || _before.type === 'KEYWORD'
                                    || _before.type === 'BRACKETS'
                                    || _before.type === 'PARENTHESIS'
                                    || (_before.type === 'OPERATOR' && (
                                        _before.value === '.'
                                        || _before.value === ')'
                                        || _before.value === ']'
                                    ))
                                ) {
                                    keepContext(NODE, PARENT);
                                    return;
                                }
                            }

                            NODE.__consumed__ = true;
                            _prevNode.__consumed__ = true;
                            consume(body, _prevPos);   // remove raw bracket/brace from body

                            // The container enter handler already keep()'d an output copy
                            // into PARENT.__context__ — remove it so it doesn't double-emit.
                            if(PARENT.__context__) {
                                for(var _ci2 = PARENT.__context__.length - 1; _ci2 >= 0; --_ci2) {
                                    var _cn = PARENT.__context__[_ci2];
                                    if(_cn
                                    && (_cn.type === 'BRACKETS' || _cn.type === 'BRACES')
                                    && _cn.index === _prevNode.index) {
                                        PARENT.__context__.splice(_ci2, 1);
                                        break;
                                    }
                                }
                            }

                            var eqPos = skipDeadspace(body, _prevPos);
                            consume(body, eqPos);      // remove '='

                            var rhs2 = collectExpression(body, _prevPos);
                            consumeRange(body, _prevPos, rhs2.end - _prevPos);

                            var destPat = parseDestructPattern(_prevNode);
                            var declNode = ({
                                parent: PARENT
                                , index: NODE.index
                                , type: 'DECLARE'
                                , kind: 'ASSIGN'
                                , body: [destPat].concat(rhs2.nodes)
                            });
                            body.splice(_prevPos, 0, declNode);
                            keep(declNode, PARENT);
                            return;
                        }
                    }

                    // ── All other operators pass through ──────────────────────
                    keepContext(NODE, PARENT);
                }
            }

            , 'END_OF_FILE': { enter: keepContext }

        }; // transformCallbacks

        traverse(ast, transformCallbacks);
        // (traverseArray was populated by traverse via callbacks.__traverse__)

        // console.log('Transformed:', AST);

        return AST;
    }

    /**
     * VAR
     * Returns `var ` or `globalThis.` for variable assignments.
     *
     * @param  {object<AST_Node>} node  The node to test if topmost-scope
     * @return {string}                 The scoped variable-setter name
     */
    function VAR(node) {
        return (node && node.parent && node.parent.isRoot && __OPTIONS__.explicitly_assign_top_scope_to_global)
            ? globalName + '.'
            : 'var ';
    }

    /**
     * skipDeadspace
     * Advances cursor past any WHITESPACE and COMMENT nodes without consuming
     * them.  Used by parsers and transform handlers whenever they need to
     * find the next meaningful token in a body array.
     *
     * Input:  body   — Array of AST nodes
     *         cursor — Starting index
     * Output: Index of the first non-whitespace, non-comment node
     *         (equals body.length if only deadspace remains)
     */
    function skipDeadspace(body, cursor) {
        while(cursor < body.length) {
            var t = body[cursor];

            if(t.type !== 'WHITESPACE' && t.type !== 'COMMENT')
                return cursor;

            ++cursor;
        }

        return cursor;
    }

    // ── Destructuring pattern parser ─────────────────────────────────
    /**
     * parseDestructPattern
     * Converts a BRACKETS or BRACES AST node into a typed destructuring
     * pattern tree (DESTRUCT_ARRAY or DESTRUCT_OBJECT).  Recursively
     * processes nested patterns.  Each element/prop carries:
     *   .value   — binding target (IDENTIFIER or nested DESTRUCT_*)
     *   .initial — array of default-value nodes (may be null)
     *   .rest    — boolean, true when preceded by `...`
     * Skip slots in array patterns are represented as null entries.
     * The result is consumed by generateDestructUnpack() at code-gen time.
     *
     * Input:  node — BRACKETS or BRACES AST node from parse()
     * Output: DESTRUCT_ARRAY | DESTRUCT_OBJECT node
     */
    function parseDestructPattern(node) {
        var isArray = node.type === 'BRACKETS';
        var kind    = isArray ? 'DESTRUCT_ARRAY' : 'DESTRUCT_OBJECT';
        var itemKey = isArray ? 'elements' : 'props';

        var result = ({ parent: node.parent, index: node.index, type: kind });
        result[itemKey] = [];

        var body   = node.body;
        var cursor = 0;
        var lastWasElement = false; // track whether previous was a real element

        items: while(cursor < body.length) {
            cursor = skipDeadspace(body, cursor);
            if(cursor >= body.length) break items;

            var tok = body[cursor];

            if(tok.type === 'OPERATOR' && tok.value === ',') {
                ++cursor;
                // Push null only for true skip slots:
                // a skip slot is a ',' that was NOT preceded by an element
                // e.g. [, skip] → leading skip; [a,, b] → middle skip
                if(isArray && !lastWasElement)
                    result.elements.push(null);
                lastWasElement = false;
                continue items;
            }

            var isRest = false;
            if(tok.type === 'OPERATOR' && tok.value === '...') {
                isRest = true;
                ++cursor;
                cursor = skipDeadspace(body, cursor);
                tok = body[cursor];
            }

            if(isArray) {
                var element = ({
                    parent: result
                    , index: tok.index
                    , type: 'DESTRUCT_ELEMENT'
                    , rest: isRest
                    , value: null
                    , initial: null
                });

                if(tok.type === 'BRACKETS' || tok.type === 'BRACES')
                    element.value = parseDestructPattern(tok);
                else
                    element.value = tok;

                ++cursor;
                cursor = skipDeadspace(body, cursor);

                if(cursor < body.length
                && body[cursor].type === 'OPERATOR'
                && body[cursor].value === '=') {
                    ++cursor;
                    var dflt = [];
                    while(cursor < body.length) {
                        var d = body[cursor];
                        if(d.type === 'OPERATOR' && (d.value === ',' || d.value === ';')) break;
                        dflt.push(d);
                        ++cursor;
                    }
                    element.initial = dflt;
                }

                result.elements.push(element);
                lastWasElement = true;
            } else {
                var prop = ({
                    parent: result
                    , index: tok.index
                    , type: 'DESTRUCT_PROP'
                    , rest: isRest
                    , key: null
                    , value: null
                    , initial: null
                });

                prop.key = tok;
                ++cursor;
                cursor = skipDeadspace(body, cursor);

                if(cursor < body.length
                && body[cursor].type === 'OPERATOR'
                && body[cursor].value === ':') {
                    ++cursor;
                    cursor = skipDeadspace(body, cursor);
                    var valTok = body[cursor];
                    if(valTok.type === 'BRACKETS' || valTok.type === 'BRACES')
                        prop.value = parseDestructPattern(valTok);
                    else
                        prop.value = valTok;
                    ++cursor;
                } else {
                    prop.value = prop.key;
                }

                cursor = skipDeadspace(body, cursor);

                if(cursor < body.length
                && body[cursor].type === 'OPERATOR'
                && body[cursor].value === '=') {
                    ++cursor;
                    var dflt = [];
                    while(cursor < body.length) {
                        var d = body[cursor];
                        if(d.type === 'OPERATOR' && (d.value === ',' || d.value === ';')) break;
                        dflt.push(d);
                        ++cursor;
                    }
                    prop.initial = dflt;
                }

                result.props.push(prop);
                lastWasElement = true;
            }
        }

        return result;
    }

    // ── Parameter list parser ─────────────────────────────────────────
    /**
     * parseParams
     * Converts a PARENTHESIS node (function parameter list) into an array
     * of PARAM descriptors.  Each PARAM carries:
     *   .value   — IDENTIFIER or DESTRUCT_* for destructured params
     *   .initial — array of default-value nodes (may be null)
     *   .rest    — boolean, true for the trailing ...rest parameter
     * Commas and surrounding whitespace are skipped automatically.
     * Destructured params are parsed via parseDestructPattern().
     *
     * Input:  parenNode — PARENTHESIS AST node whose .body is the param list
     * Output: array<PARAM>
     */
    function parseParams(parenNode) {
        var params = [];
        var body   = parenNode.body;
        var cursor = 0;

        while(cursor < body.length) {
            cursor = skipDeadspace(body, cursor);
            if(cursor >= body.length) break;

            // skip comma separator between params
            if(body[cursor].type === 'OPERATOR' && body[cursor].value === ',') {
                ++cursor;
                continue;
            }

            var isRest = false;
            if(body[cursor].type === 'OPERATOR' && body[cursor].value === '...') {
                isRest = true;
                ++cursor;
                cursor = skipDeadspace(body, cursor);
            }

            if(cursor >= body.length) break;

            var tok = body[cursor];
            var param = ({
                parent: parenNode
                , index: tok.index
                , type: 'PARAM'
                , rest: isRest
                , value: null
                , initial: null
            });

            if(tok.type === 'BRACKETS' || tok.type === 'BRACES')
                param.value = parseDestructPattern(tok);
            else
                param.value = tok;

            ++cursor;
            cursor = skipDeadspace(body, cursor);

            // default value:  = expr
            if(cursor < body.length
            && body[cursor].type === 'OPERATOR'
            && body[cursor].value === '=') {
                ++cursor;
                var dflt = [];
                while(cursor < body.length) {
                    var d = body[cursor];
                    if(d.type === 'OPERATOR' && (d.value === ',' || d.value === ';')) break;
                    dflt.push(d);
                    ++cursor;
                }
                param.initial = dflt;
            }

            params.push(param);
        }

        return params;
    }

    // ── Class body parser ─────────────────────────────────────────────
    /**
     * parseClassBody
     * Converts the raw BRACES body of a `class {}` declaration into an
     * ordered array of CLASS_MEMBER descriptors.  Recognised member kinds:
     *   CONSTRUCTOR, METHOD, GENERATOR_METHOD, GETTER, SETTER, FIELD
     * Private fields (prefix `#`) are read by the inner readKey() helper
     * which returns a mangled IDENTIFIER node and sets __private__ / __privateName__.
     * Static members set member.static = true.
     * The result is stored on the CLASS node and consumed by generateClass().
     *
     * Input:  bracesNode — BRACES AST node that is the class body
     * Output: array<CLASS_MEMBER>
     */
    function parseClassBody(bracesNode) {
        var members = [];
        var body    = bracesNode.body;
        var cursor  = 0;

        if(!body)
            return '';

        // Combine OPERATOR('#') + IDENTIFIER into a private-field key node
        function readKey() {
            var tok = body[cursor];
            // New format: IDENTIFIER with value '#name' (e.g. '#secret')
            if(tok.type === 'IDENTIFIER' && tok.value.charAt(0) === '#' && tok.value.length > 1) {
                ++cursor;
                var privateName = tok.value.slice(1); // strip '#'
                return ({
                    type: 'IDENTIFIER'
                    , value: '__' + privateName + '_' + randomNanoID(5)
                    , index: tok.index
                    , __private__: true
                    , __privateName__: privateName
                });
            }
            // Old format: OPERATOR('#') + IDENTIFIER (fallback)
            if(tok.type === 'OPERATOR' && tok.value === '#') {
                ++cursor;
                var nameTok = body[cursor] || ({ value: '_' });

                ++cursor;
                return ({
                    type: 'IDENTIFIER'
                    , value: '__' + nameTok.value + '_' + randomNanoID(5)
                    , index: tok.index
                    , __private__: true
                    , __privateName__: nameTok.value
                });
            }
            ++cursor;
            return tok;
        }

        members: while(cursor < body.length) {
            cursor = skipDeadspace(body, cursor);
            if(cursor >= body.length) break members;

            var tok = body[cursor];

            if(tok.type === 'OPERATOR' && tok.value === ';') {
                ++cursor;
                continue members;
            }

            var isFunction = false;
            if(tok.type === 'KEYWORD' && tok.value === 'function') {
                isFunction = true;
                ++cursor;
                cursor = skipDeadspace(body, cursor);
                tok = body[cursor];
            }

            var isStatic = false;
            if(tok.type === 'KEYWORD' && tok.value === 'static') {
                isStatic = true;
                ++cursor;
                cursor = skipDeadspace(body, cursor);
                tok = body[cursor];
            }

            // generator method: *name() {}
            var isGenerator = false;
            if(tok.type === 'OPERATOR' && tok.value === '*') {
                isGenerator = true;
                ++cursor;
                cursor = skipDeadspace(body, cursor);
                tok = body[cursor];
            }

            var memberKind = isFunction? 'FUNCTION': 'METHOD';
            if(tok.type === 'IDENTIFIER' && (tok.value === 'get' || tok.value === 'set')) {
                var peek = skipDeadspace(body, cursor + 1);
                if(peek < body.length && body[peek].type !== 'PARENTHESIS') {
                    memberKind = tok.value === 'get' ? 'GETTER' : 'SETTER';
                    ++cursor;
                    cursor = skipDeadspace(body, cursor);
                    tok = body[cursor];
                }
            }

            var keyNode = readKey();
            if(keyNode.type === 'IDENTIFIER' && keyNode.value === 'constructor')
                memberKind = 'CONSTRUCTOR';

            cursor = skipDeadspace(body, cursor);

            // Field — no PARENTHESIS follows the key
            if(cursor >= body.length || body[cursor].type !== 'PARENTHESIS') {
                var field = ({
                    parent: bracesNode
                    , index: keyNode.index
                    , type: 'CLASS_MEMBER'
                    , kind: 'FIELD'
                    , static: isStatic
                    , key: keyNode
                    , value: null
                });

                if(cursor < body.length
                && body[cursor].type === 'OPERATOR'
                && body[cursor].value === '=') {
                    ++cursor;
                    var fieldVal = [];
                    while(cursor < body.length) {
                        var d = body[cursor];
                        if(d.type === 'OPERATOR' && (d.value === ';' || d.value.charAt(0) === '#')) break;
                        if(d.type === 'KEYWORD' && d.value === 'static') break;
                        fieldVal.push(d);
                        ++cursor;
                    }
                    field.value = fieldVal;
                }

                members.push(field);
                continue members;
            }

            // Method
            var parenNode = body[cursor];
            ++cursor;
            cursor = skipDeadspace(body, cursor);
            var bodyNode = body[cursor];
            ++cursor;

            var fnNode = ({
                parent: bracesNode
                , index: keyNode.index
                , type: 'FUNCTION'
                , kind: isFunction
                    ? 'FUNCTION'
                    : isGenerator
                        ? 'GENERATOR_METHOD'
                        : 'METHOD'
                , id: randomNanoID()
                , params: parseParams(parenNode)
                , body: bodyNode ? bodyNode.body : []
            });

            members.push(({
                parent: bracesNode
                , index: keyNode.index
                , type: 'CLASS_MEMBER'
                , kind: memberKind
                , static: isStatic
                , key: keyNode
                , value: fnNode
                , isGenerator: isGenerator
            }));
        }

        return members;
    }

    // ================================================================
    // Shared selector parser
    // ================================================================
    // Syntax (precedence order): TYPE#id.kind["val","val"]
    // All parts optional. Comma at the top level separates terms.
    //
    // Examples:
    //   NUMBER
    //   .HEXADECIMAL
    //   BIGINT.OCTAL["0"]
    //   NUMBER#Abc_123.DECIMAL["255"]
    //   IDENTIFIER["get", "set"], KEYWORD["var","let","const"]

    /**
     * parseSelector
     * Parses a CSS-inspired selector string into an array of term objects
     * used by matchesSelector(), PEEK_PATTERN(), and CONSUME_PATTERN().
     *
     * Selector syntax (all parts optional, combined on one term):
     *   TYPE          — match node.type (e.g. "IDENTIFIER")
     *   TYPE#id       — also match node.id
     *   TYPE.KIND     — also match node.kind (uppercased)
     *   TYPE["v","v"] — also match node.value against a set of strings
     *   A, B          — comma separates alternate terms (logical OR)
     *
     * Input:  raw — Selector string
     * Output: array<term> where each term is { type, id?, kind?, values? }
     */
    function parseSelector(raw) {
        raw += '\0';

        var terms = [];

        parser: for(var i = 0, l = raw.length, term = { type: "" }, sub = false; i < l; ++i) {
            var ch = raw.charAt(i)
                , nx;

            switch(ch) {
                case '"':
                case "'": {
                    var quo = ch;
                    var str   = "";

                    string: while(i < l) {
                        ch = raw.charAt(++i);

                        if(ch === '\\') {
                            str += raw.charAt(++i);

                            continue string;
                        }

                        if(ch === quo) {
                            term.values.push(str);

                            continue parser;
                        }

                        str += ch;
                    }
                } break;

                case '[': {
                    sub = true;
                    term.values = [];
                } break;

                case ']': {
                    sub = false;
                } break;

                case ',':
                case '\0': {
                    if(sub)
                        continue parser;

                    if(term.type.length) {
                        terms.push(term);
                        term = { type: "" };
                    }
                } break;

                case '#': {
                    var id = "";

                    id: while(i < l) {
                        ch = raw.charAt(++i);
                        nx = raw.charAt(i + 1);

                        if(ch === '-')
                            ch = "_";

                        id += ch;

                        if(/[^\w\$\-]/.test(nx)) {
                            term.id = id;

                            continue parser;
                        }
                    }
                } break;

                case '.': {
                    var kind = "";

                    kind: while(i < l) {
                        ch = raw.charAt(++i);
                        nx = raw.charAt(i + 1);

                        if(ch === '-')
                            ch = "_";

                        kind += ch;

                        if(/[^\w\$\-]/.test(nx)) {
                            term.kind = kind.toUpperCase();

                            continue parser;
                        }
                    }
                } break;

                default: {
                    if(/[\s]/.test(ch))
                        continue parser;

                    term.type += ch;
                };
            } // switch ch
        } // :parser

        return terms;
    }

    /**
     * matchesSelector
     * Tests a single AST node against a pre-parsed array of selector terms.
     * Returns true if the node satisfies ANY term (terms are OR'd).
     * Within one term every present field is AND'd:
     *   term.type   must equal node.type   (if present)
     *   term.id     must equal node.id     (if present)
     *   term.kind   must equal node.kind   (if present)
     *   term.values must include node.value (if present — array membership)
     *
     * Input:  node  — AST node to test
     *         terms — array<term> from parseSelector()
     * Output: boolean
     */
    function matchesSelector(node, terms) {
        for(var i = 0; i < terms.length; ++i) {
            var term = terms[i];

            // All present parts must match — absent parts are wildcards
            if(term.type && node.type !== term.type)
                continue;
            if(term.id   && node.id   !== term.id)
                continue;
            if(term.kind && node.kind !== term.kind)
                continue;

            if(term.values) {
                var valueMatched = false;

                for(var j = 0; j < term.values.length; ++j) {
                    if(node.value === term.values[j]) {
                        valueMatched = true;

                        break;
                    }
                }

                if(!valueMatched)
                    continue;
            }

            return true;
        }

        return false;
    }

    /**
     * querySelector
     * Convenience wrapper: parses selector then immediately tests node.
     * Equivalent to matchesSelector(node, parseSelector(selector)).
     *
     * Input:  selector — Selector string
     *         node     — AST node to test
     * Output: boolean
     */
    function querySelector(selector, node) {
        return matchesSelector(node, parseSelector(selector));
    }

    // ================================================================
    // Pattern parser (extends selector syntax for CONSUME_PATTERN)
    // ================================================================
    // A pattern is a space-separated sequence of slots.
    // Each slot is one of:
    //
    //   selector              — one token matching the selector
    //   selector?             — optional token (null capture on miss)
    //   (A | B | ...)         — alternation; arms tried longest-first;
    //                           entire matched arm = one capture slot
    //   :not(selector)        — one token that does NOT match selector
    //   *:not(selector)       — greedy run of tokens not matching selector;
    //                           captured as array; pattern fails if zero match
    //   *:not(selector)?      — same but zero tokens is allowed
    //
    // Top-level commas separate alternate full patterns (tried in order).
    //
    // Deadspace (WHITESPACE, COMMENT) is skipped between slots unless
    // the selector explicitly names them or options.allowDeadspace is set.
    //
    // parsePattern(raw) → array<Pattern>
    //   Pattern  = array<Slot>
    //   Slot     = { kind, optional, terms?, notTerms?, alts? }
    //     kind:
    //       'single'   — terms: parsed selector terms
    //       'not'      — notTerms: parsed selector terms
    //       'star-not' — notTerms: parsed selector terms, greedy
    //       'alt'      — alts: array<array<Slot>> (each arm is a sub-pattern)

    /**
     * parsePattern
     * Extends selector syntax with sequence and quantifier constructs for
     * use by CONSUME_PATTERN.  A pattern is a space-separated sequence of
     * slots; top-level commas separate alternate full patterns (tried in order).
     *
     * Slot syntax:
     *   selector          — single required token matching the selector
     *   ?selector         — optional token (null capture on miss)
     *   (A | B | …)       — alternation; first matching arm is captured
     *   :not(selector)    — one token that does NOT match the selector
     *   *:not(selector)   — greedy run of non-matching tokens (≥1 required)
     *   *?:not(selector)  — greedy run of non-matching tokens (≥0 accepted)
     *
     * Input:  raw — Pattern string
     * Output: array<Pattern> where Pattern = array<Slot>
     *           Slot = { kind, optional, terms?, notTerms?, alts? }
     */
    function parsePattern(raw) {
        var patterns = []; // array<array<Slot>>
        var slots    = []; // current pattern's slots

        var i = 0
            , l = raw.length;

        function skipSpace() {
            while(i < l && /\s/.test(raw.charAt(i)))
                ++i;
        }

        // Read a raw selector string up to a stop character,
        // respecting quoted strings and [...] brackets.
        function readSelector(stops) {
            var buf   = '';
            var depth = 0; // [...] nesting

            while(i < l) {
                var ch = raw.charAt(i);

                if(ch === '[') {
                    ++depth;
                    buf += ch;
                    ++i;
                } else if(ch === ']') {
                    --depth;
                    buf += ch;
                    ++i;
                } else if(depth === 0 && stops.indexOf(ch) >= 0) {
                    break;
                } else if(ch === '"' || ch === "'") {
                    var q = ch;
                    var str = ch;
                    ++i;

                    while(i < l) {
                        var c = raw.charAt(i);

                        if(c === '\\') {
                            str += c + raw.charAt(i + 1);
                            i += 2;

                            continue;
                        }

                        str += c;
                        ++i;

                        if(c === q)
                            break;
                    }

                    buf += str;
                } else {
                    buf += ch;
                    ++i;
                }
            }

            return buf.trim();
        }

        // Parse a single slot starting at current position.
        function readSlot() {
            skipSpace();

            if(i >= l)
                return null;

            var ch = raw.charAt(i);

            // ── alternation group  (A | B | ...) ────────────────────────────
            if(ch === '(') {
                ++i; // consume '('

                var alts = [];
                var armRaw = '';
                var depth  = 1;

                // collect everything up to matching ')'
                while(i < l) {
                    ch = raw.charAt(i);

                    if(ch === '(') {
                        ++depth;
                        armRaw += ch;
                        ++i;
                    } else if(ch === ')') {
                        --depth;

                        if(depth === 0) {
                            ++i; // consume ')'

                            if(armRaw.trim().length)
                                alts.push(parsePattern(armRaw));

                            break;
                        }

                        armRaw += ch;
                        ++i;
                    } else if(ch === '|' && depth === 1) {
                        alts.push(parsePattern(armRaw));
                        armRaw = '';
                        ++i;
                    } else {
                        armRaw += ch;
                        ++i;
                    }
                }

                skipSpace();

                return ({ kind: 'alt', alts: alts, optional: false });
            }

            // ── quantifier prefixes: ?, *, *? ────────────────────────────────
            var optional = false; // ?  prefix — zero or one / ZOM for greedy
            var isGreedy = false; // *  prefix — one or more
            var isZOM    = false; // *? prefix — zero or more

            if(ch === '?') {
                optional = true;
                ++i;
                ch = raw.charAt(i);
            } else if(ch === '*') {
                isGreedy = true;
                ++i;
                ch = raw.charAt(i);

                if(ch === '?') {
                    isZOM    = true;
                    optional = true;
                    ++i;
                    ch = raw.charAt(i);
                }
            }

            // ── pseudo  :not(...), :deadspace, :dead-space ───────────────────
            if(ch === ':') {
                ++i; // consume ':'

                var pseudo = '';

                while(i < l && /[\w\-]/.test(raw.charAt(i))) {
                    pseudo += raw.charAt(i);
                    ++i;
                }

                skipSpace();

                // :deadspace / :dead-space — no argument, expands to WHITESPACE|COMMENT
                if(pseudo === 'deadspace' || pseudo === 'dead-space') {
                    // consume optional empty parens ()
                    if(i < l && raw.charAt(i)
                        === '(') {
                        ++i; // consume '('
                        skipSpace();

                        if(i < l && raw.charAt(i)
                            === ')')
                            ++i; // consume ')'
                    }

                    return ({
                        kind:     isGreedy ? 'star-not' : 'single'
                        , notTerms: isGreedy ? parseSelector('WHITESPACE, COMMENT') : null
                        , terms:    isGreedy ? null : parseSelector('WHITESPACE, COMMENT')
                        , optional: optional
                    });
                }

                // :not(...), *:not(...), *?:not(...)
                if(pseudo === 'not') {
                    if(raw.charAt(i)
                        !== '(')
                        throw new Error('CONSUME_PATTERN: expected "(" after :not');

                    ++i; // consume '('

                    var inner = readSelector([')']);
                    ++i; // consume ')'

                    var kind = isGreedy ? 'star-not' : 'not';

                    return ({ kind: kind, notTerms: parseSelector(inner), optional: optional });
                }

                // :repeat(...), *:repeat(...), *?:repeat(...)
                if(pseudo === 'repeat') {
                    if(raw.charAt(i)
                        !== '(')
                        throw new Error('CONSUME_PATTERN: expected "(" after :repeat');

                    ++i; // consume '('

                    var inner = readSelector([')']);
                    ++i; // consume ')'

                    return ({ kind: 'repeat', repeatPattern: parsePattern(inner), optional: optional });
                }

                throw new Error('CONSUME_PATTERN: unknown pseudo :' + pseudo);
            }

            // ── plain selector ───────────────────────────────────────────────
            var sel = readSelector([' ', '\t', '\n', '\r', ',', ')']);

            if(!sel.length)
                return null;

            return ({ kind: 'single', terms: parseSelector(sel), optional: optional });
        }

        // ── main loop ────────────────────────────────────────────────────────

        while(i < l) {
            skipSpace();

            if(i >= l)
                break;

            var ch = raw.charAt(i);

            // top-level comma → push current pattern, start new one
            if(ch === ',') {
                ++i;

                if(slots.length)
                    patterns.push(slots);

                slots = [];

                continue;
            }

            var slot = readSlot();

            if(slot !== null)
                slots.push(slot);
        }

        if(slots.length)
            patterns.push(slots);

        return patterns;
    }

    /**
     * closest
     * Walks the .parent chain from the bound node upward, returning the
     * first ancestor (including self) that matches the selector string.
     * Bound to every node via make() / keep() so it can be called as
     * node.closest("DECLARE") without passing the starting node explicitly.
     *
     * Input:  query — Selector string (parsed via parseSelector)
     * Output: Matching ancestor node, or null if none found
     */
    function closest(query) {
        var self        = this;
        var selector    = parseSelector(query);

        while(self) {
            if(matchesSelector(self, selector))
                return self;

            self = self.parent || null;
        }

        return null;
    }

    /**
     * PEEK_PATTERN
     * Forward lookahead helper with a promise-like chain API.
     * Scans forward from the cursor through parent.body, skipping deadspace,
     * and tests the next meaningful node against the selector.
     * NON-consuming: the cursor advances only past deadspace; the matched
     * node stays in body.
     *
     * Cursor forms:
     *   number     — absolute index into parent.body
     *   node       — starts scanning from indexOf(node)+1 (after the node)
     *   cursor box — reuses an existing { pos, \b } box from an outer call
     *
     * Chain methods (all return the chain for further chaining):
     *   .THEN(fn)           — fires if selector matches; fn(node, parent, cursorBox)
     *   .ELSE(fn)           — fires if no match
     *   .ELSE_IF(sel, fn)   — fires if unmatched and sel matches
     *
     * Input:  selector — Selector string
     *         parent   — Node whose .body is scanned
     *         _cursor  — Starting position (number | node | cursor box)
     * Output: Chain object { THEN, ELSE, ELSE_IF }
     */
    function PEEK_PATTERN(selector, parent, _cursor) {
        // ── Cursor (shared mutable box) ───────────────────────────────────────
        // Outermost PEEK_PATTERN owns the box; nested calls receive it directly.

        var cursorBox = (false
            || (_cursor != null && _cursor['\b'])
        )
            ? _cursor
            : typeof _cursor === 'number'
                ? { pos: Math.max(0, _cursor),                          '\b': PEEK_PATTERN }
                : { pos: Math.max(0, parent.body.indexOf(_cursor)) + 1, '\b': PEEK_PATTERN };

        // ── Scan forward skipping deadspace ──────────────────────────────────

        function scanNext(body) {
            var i = cursorBox.pos;

            while(i < body.length) {
                var t = body[i];

                if(t.type !== 'WHITESPACE' && t.type !== 'COMMENT') {
                    cursorBox.pos = i;

                    return t;
                }

                ++i;
            }

            cursorBox.pos = i;

            return null;
        }

        // ── State ─────────────────────────────────────────────────────────────

        var terms   = parseSelector(selector);
        var body  = parent.body;
        var matched = false; // did THEN / ELSE_IF fire?

        // ── Chain ─────────────────────────────────────────────────────────────

        var chain = ({

            /**
             * Fires if the next non-deadspace node matches the selector.
             * The callback receives (node, parent, cursorBox) and owns all mutations.
             */
            THEN: function(fn) {
                if(!matched) {
                    var node = scanNext(body);

                    if(node !== null && matchesSelector(node, terms)) {
                        matched = true;
                        fn(node, parent, cursorBox);
                    }
                }

                return chain;
            }

            /**
             * Fires if the next non-deadspace node did NOT match (no check performed —
             * purely the else-branch of THEN / ELSE_IF).
             */
            , ELSE: function(fn) {
                if(!matched) {
                    var node = scanNext(body);

                    fn(node, parent, cursorBox);
                }

                return chain;
            }

            /**
             * If still unmatched, replaces terms with the new selector and re-tests.
             * Acts as an additional THEN branch.
             */
            , ELSE_IF: function(extraSelector, fn) {
                if(!matched) {
                    var extraTerms = parseSelector(extraSelector);
                    terms = [];

                    for(var i = 0; i < extraTerms.length; ++i)
                        terms.push(extraTerms[i]);

                    var node = scanNext(body);

                    if(node !== null && matchesSelector(node, terms)) {
                        matched = true;
                        fn(node, parent, cursorBox);
                    }
                }

                return chain;
            }

            /**
             * If still unmatched, ORs the new selector into the running terms and re-tests.
             * Acts as an additional THEN branch.
             */
            , OR_IF: function(extraSelector, fn) {
                if(!matched) {
                    var extraTerms = parseSelector(extraSelector);

                    for(var i = 0; i < extraTerms.length; ++i)
                        terms.push(extraTerms[i]);

                    var node = scanNext(body);

                    if(node !== null && matchesSelector(node, terms)) {
                        matched = true;
                        fn(node, parent, cursorBox);
                    }
                }

                return chain;
            }

            /**
             * Always fires — like .finally.
             * Receives whatever node the cursor currently points at (may be null).
             */
            , FINALLY: function(fn) {
                var node = scanNext(body);

                fn(node, parent, cursorBox);

                return chain;
            }
        });

        return chain;
    }

    /**
     * REWIND_PATTERN
     * Backward lookahead helper with a promise-like chain API.
     * Scans backward from the cursor through parent.body, skipping deadspace,
     * and tests the previous meaningful node against the selector.
     * NON-consuming: the matched node stays in body.
     *
     * Cursor forms: same as PEEK_PATTERN (number | node | cursor box).
     * When a node is passed the scan starts at indexOf(node) (i.e. the pos
     * before the node, scanning leftward from there).
     *
     * Chain methods: same as PEEK_PATTERN.
     *
     * Input:  selector — Selector string
     *         parent   — Node whose .body is scanned
     *         _cursor  — Starting position (number | node | cursor box)
     * Output: Chain object { THEN, ELSE, ELSE_IF }
     */
    function REWIND_PATTERN(selector, parent, _cursor) {
        // ── Cursor (shared mutable box) ───────────────────────────────────────
        // Outermost REWIND_PATTERN owns the box; nested calls receive it directly.

        var cursorBox = (false
            || (_cursor != null && _cursor['\b'])
        )
            ? _cursor
            : typeof _cursor === 'number'
                ? { pos: Math.max(0, _cursor),                         '\b': REWIND_PATTERN }
                : { pos: Math.max(0, parent.body.indexOf(_cursor)),    '\b': REWIND_PATTERN };

        // ── Scan backward skipping deadspace ─────────────────────────────────

        function scanLast(body) {
            var i = cursorBox.pos - 1;

            while(i >= 0) {
                var t = body[i];

                if(t.type !== 'WHITESPACE' && t.type !== 'COMMENT') {
                    cursorBox.pos = i;

                    return t;
                }

                --i;
            }

            cursorBox.pos = 0;

            return null;
        }

        // ── State ─────────────────────────────────────────────────────────────

        var terms   = parseSelector(selector);
        var body  = parent.body;
        var matched = false; // did THEN / ELSE_IF fire?

        // ── Chain ─────────────────────────────────────────────────────────────

        var chain = ({

            /**
             * Fires if the previous non-deadspace node matches the selector.
             * The callback receives (node, parent, cursorBox) and owns all mutations.
             */
            THEN: function(fn) {
                if(!matched) {
                    var node = scanLast(body);

                    if(node !== null && matchesSelector(node, terms)) {
                        matched = true;
                        fn(node, parent, cursorBox);
                    }
                }

                return chain;
            }

            /**
             * Fires if the previous non-deadspace node did NOT match (no check performed).
             */
            , ELSE: function(fn) {
                if(!matched) {
                    var node = scanLast(body);

                    fn(node, parent, cursorBox);
                }

                return chain;
            }

            /**
             * If still unmatched, replaces terms with the new selector and re-tests.
             */
            , ELSE_IF: function(extraSelector, fn) {
                if(!matched) {
                    var extraTerms = parseSelector(extraSelector);
                    terms = [];

                    for(var i = 0; i < extraTerms.length; ++i)
                        terms.push(extraTerms[i]);

                    var node = scanLast(body);

                    if(node !== null && matchesSelector(node, terms)) {
                        matched = true;
                        fn(node, parent, cursorBox);
                    }
                }

                return chain;
            }

            /**
             * If still unmatched, ORs the new selector into the running terms and re-tests.
             */
            , OR_IF: function(extraSelector, fn) {
                if(!matched) {
                    var extraTerms = parseSelector(extraSelector);

                    for(var i = 0; i < extraTerms.length; ++i)
                        terms.push(extraTerms[i]);

                    var node = scanLast(body);

                    if(node !== null && matchesSelector(node, terms)) {
                        matched = true;
                        fn(node, parent, cursorBox);
                    }
                }

                return chain;
            }

            /**
             * Always fires — like .finally.
             */
            , FINALLY: function(fn) {
                var node = scanLast(body);

                fn(node, parent, cursorBox);

                return chain;
            }
        });

        return chain;
    }

    /**
     * make
     * Initialises a node's __context__ array, assigns a random id if absent,
     * binds node.closest, then pushes a shallow copy of the node into
     * parent.__context__.  The copy is used rather than the original to
     * avoid accidental aliasing; transform handlers work with the original.
     * Prefer keep() when no copy is needed.
     *
     * Input:  node   — AST node to initialise and register
     *         parent — Parent node to register into (fallback: node.parent)
     * Output: The original node (not the copy)
     */
    function CONSUME_PATTERN(pattern, parent, _cursor, options) {
        if(options == null) options = {};

        var allowDeadspace = !!options.allowDeadspace;

        // ── Cursor box ────────────────────────────────────────────────────────

        var cursorBox = (false
            || (_cursor != null && _cursor['\b'])
        )
            ? _cursor
            : typeof _cursor === 'number'
                ? { pos: Math.max(0, _cursor),                         '\b': CONSUME_PATTERN }
                : { pos: Math.max(0, parent.body.indexOf(_cursor)),    '\b': CONSUME_PATTERN };

        // ── Deadspace helpers ─────────────────────────────────────────────────

        function isDeadspace(node) {
            return node.type === 'WHITESPACE' || node.type === 'COMMENT';
        }

        function isDeadspaceSlot(slot) {
            if(slot.kind !== 'single' || !slot.terms)
                return false;

            for(var i = 0; i < slot.terms.length; ++i) {
                var t = slot.terms[i].type;

                if(false
                    || t === 'WHITESPACE'
                    || t === 'COMMENT'
                    || t === 'DEADSPACE'
                )
                    return true;
            }

            return false;
        }

        // ── Pattern matching ──────────────────────────────────────────────────
        //
        // tryPattern(slots, body, startPos)
        //   → null   (no match)
        //   → { captures: array, startPos: number, endPos: number }
        //
        // Each capture is: a node, an array of nodes (star-not / alt),
        // or null (optional miss).

        function tryPattern(slots, body, startPos) {
            var pos         = startPos;
            var captures  = [];

            for(var s = 0; s < slots.length; ++s) {
                var slot = slots[s];

                // skip deadspace between slots unless we want them or this slot is for deadspace
                if(!allowDeadspace && !isDeadspaceSlot(slot)) {
                    while(pos < body.length && isDeadspace(body[pos]))
                        ++pos;
                }

                if(pos >= body.length) {
                    if(slot.optional) {
                        captures.push(null);

                        continue;
                    }

                    return null;
                }

                var node = body[pos];

                // ── single ───────────────────────────────────────────────────
                if(slot.kind === 'single') {
                    if(matchesSelector(node, slot.terms)) {
                        captures.push(node);
                        ++pos;
                    } else if(slot.optional) {
                        captures.push(null);
                        // do NOT advance — node stays for next slot
                    } else {
                        return null;
                    }

                    continue;
                }

                // ── not ──────────────────────────────────────────────────────
                if(slot.kind === 'not') {
                    if(!matchesSelector(node, slot.notTerms)) {
                        captures.push(node);
                        ++pos;
                    } else if(slot.optional) {
                        captures.push(null);
                    } else {
                        return null;
                    }

                    continue;
                }

                // ── star-not ─────────────────────────────────────────────────
                if(slot.kind === 'star-not') {
                    var run = [];

                    while(pos < body.length) {
                        var cur = body[pos];

                        if(!allowDeadspace && !isDeadspaceSlot(slot)
                            && isDeadspace(cur)) {
                            ++pos;

                            continue;
                        }

                        if(matchesSelector(cur, slot.notTerms))
                            break;

                        run.push(cur);
                        ++pos;
                    }

                    if(run.length === 0 && !slot.optional)
                        return null;

                    captures.push(run);

                    continue;
                }

                // ── alt ──────────────────────────────────────────────────────
                if(slot.kind === 'alt') {
                    var altMatch = null;

                    // try each arm's first (and only) pattern
                    for(var a = 0; a < slot.alts.length; ++a) {
                        var armPatterns = slot.alts[a]; // array<array<Slot>>

                        // each arm from parsePattern is itself an array of patterns;
                        // an arm inside (...) has no top-level commas so it's one pattern
                        var armSlots = armPatterns[0];

                        if(!armSlots)
                            continue;

                        var armResult = tryPattern(armSlots, body, pos);

                        if(armResult !== null) {
                            altMatch = armResult;

                            break;
                        }
                    }

                    if(altMatch !== null) {
                        // flatten arm captures into a single array for this slot
                        captures.push(altMatch.captures);
                        pos = altMatch.endPos;
                    } else if(slot.optional) {
                        captures.push(null);
                    } else {
                        return null;
                    }

                    continue;
                }
            } // :slots

            return ({ captures: captures, startPos: startPos, endPos: pos });
        }

        // ── Parse all top-level patterns ──────────────────────────────────────

        var patterns = parsePattern(pattern);

        // ── State ─────────────────────────────────────────────────────────────

        var body  = parent.body;
        var matched = false;
        var result  = null; // { captures, startPos, endPos }

        // Try each alternate pattern starting from cursorBox.pos
        function tryAll() {
            for(var p = 0; p < patterns.length; ++p) {
                var r = tryPattern(patterns[p], body, cursorBox.pos);

                if(r !== null)
                    return r;
            }

            return null;
        }

        // ── Chain ─────────────────────────────────────────────────────────────

        var chain = ({

            /**
             * Fires if any pattern matches.
             * Splices matched nodes out of body; calls fn with positional captures
             * plus $cursor (startPos), $parent.
             */
            THEN: function(fn) {
                if(!matched) {
                    result = tryAll();

                    if(result !== null) {
                        matched = true;

                        // Splice matched span out of body
                        body.splice(result.startPos, result.endPos - result.startPos);

                        // Update shared cursor to insertion point
                        cursorBox.pos = result.startPos;

                        // Build args: ...captures, $cursor, $parent
                        var args = result.captures.concat([result.startPos, parent]);

                        fn.apply(null, args);
                    }
                }

                return chain;
            }

            /**
             * Fires if no pattern has matched yet (purely the else-branch).
             * Does not splice. Calls fn with (null, $cursor, $parent).
             */
            , ELSE: function(fn) {
                if(!matched)
                    fn.apply(null, [null, cursorBox.pos, parent]);

                return chain;
            }

            /**
             * Adds more patterns to try if still unmatched.
             * Same splice-on-success behaviour as THEN.
             */
            , ELSE_IF: function(extraPattern, fn) {
                if(!matched) {
                    var extraPatterns = parsePattern(extraPattern);

                    for(var p = 0; p < extraPatterns.length; ++p) {
                        var r = tryPattern(extraPatterns[p], body, cursorBox.pos);

                        if(r !== null) {
                            matched = true;
                            result  = r;

                            body.splice(r.startPos, r.endPos - r.startPos);

                            cursorBox.pos = r.startPos;

                            var args = r.captures.concat([r.startPos, parent]);

                            fn.apply(null, args);

                            break;
                        }
                    }
                }

                return chain;
            }

            /**
             * Always fires. Receives (matchedCaptures|null, $cursor, $parent).
             */
            , FINALLY: function(fn) {
                var args = result !== null
                    ? result.captures.concat([result.startPos, parent])
                    : [null, cursorBox.pos, parent];

                fn.apply(null, args);

                return chain;
            }
        });

        return chain;
    }

    /**
     * make
     * Initialises a node's __context__ array, assigns a random id if absent,
     * binds node.closest, then pushes a shallow copy of the node into
     * parent.__context__.  The copy is used rather than the original to
     * avoid accidental aliasing; transform handlers work with the original.
     * Prefer keep() when no copy is needed.
     *
     * Input:  node   — AST node to initialise and register
     *         parent — Parent node to register into (fallback: node.parent)
     * Output: The original node (not the copy)
     */
    function make(node, parent) {
        if(node.__context__ === void null || node.__context__ === null)
            node.__context__ = [];
        if(node.id === void null || node.id === null)
            node.id = randomNanoID();
        node.closest = closest.bind(node);

        parent = (parent !== void null && parent !== null) ? parent : node.parent;

        if(parent) {
            if(parent.__context__ === void null || parent.__context__ === null)
                parent.__context__ = [];

            var obj = { closest: closest.bind(node) };

            for(var key in node) {
                if(obj[key])
                    continue;

                obj[key] = node[key];
            }

            if(!~parent.__context__.findIndex(function(child) { return child.id === obj.id }))
                parent.__context__.push(obj);
        }

        return node;
    }

    /**
     * makeContext
     * Thin wrapper around make() that returns node.__context__ directly.
     * Useful when a handler needs to register a node AND immediately start
     * filling its output context in one expression.
     *
     * Input:  node   — AST node
     *         parent — Parent node
     * Output: node.__context__ array (may be empty)
     */
    function makeContext(node, parent) {
        return make(node, parent).__context__;
    }

    /**
     * keep
     * Lightweight alternative to make().  Assigns a random id and closest
     * binding if absent, then pushes the node itself (not a copy) into
     * parent.__context__.  Also sets node.__inOutput__ and
     * node.__context_parent__ so that consume() can retract the node later
     * if a REWIND handler reclaims it.
     *
     * Input:  node   — AST node to register
     *         parent — Parent node (fallback: node.parent)
     * Output: The same node
     */
    function keep(node, parent) {
        if(node.id === void null || node.id === null)
            node.id = randomNanoID();
        node.closest = closest.bind(node);

        parent = (parent !== void null && parent !== null) ? parent : node.parent;

        if(parent) {
            if(parent.__context__ === void null || parent.__context__ === null)
                parent.__context__ = [];
            node.__inOutput__ = true;
            node.__context_parent__ = parent;

            if(!~parent.__context__.findIndex(function(child) { return child.id === node.id }))
                parent.__context__.push(node);
        }

        return node;
    }

    /**
     * keepContext
     * Thin wrapper around keep() that returns node.__context__ directly.
     * The most common call in transform enter handlers: "register this node
     * and give me its output body to fill."
     *
     * Input:  node   — AST node
     *         parent — Parent node
     * Output: node.__context__ array
     */
    function keepContext(node, parent) {
        return keep(node, parent).__context__;
    }

    // ================================================================
    // 5. Generate ES3 output
    // ================================================================
    /**
     * generate
     * Recursively converts a transformed AST node into an ES3 source string.
     * Dispatches on node.type and handles all synthetic node types produced
     * by transform() as well as raw token leaf nodes.
     * When parent is absent a synthetic wrapper { body: [node] } is used so
     * that REWIND_PATTERN calls within the TEMPLATE case have a valid body.
     * All inner helpers (generateBody, generateDestructUnpack, …) are closures
     * so they share the current node/parent context without extra arguments.
     *
     * Input:  node   — Transformed AST node
     *         parent — Enclosing node (optional; defaults to a singleton wrapper)
     * Output: ES3-compatible source string
     */
    function generate(node, parent) {
        generate.__seen = generate.__seen != null
            ? generate.__seen
            : Object.create(null);

        if(node && node.id) {
            if(generate.__seen[node.id] && (node.__consumed__ || node.__inOutput__))
                return '';

            generate.__seen[node.id] = true;
        }

        parent = (parent !== void null && parent !== null) ? parent : ({ body: [node] });

        if(node == null || typeof node !== 'object')
            return '';

        // ── Helpers ────────────────────────────────────────────────────

        /**
         * generateBody  (inner)
         * Concatenates the generate() output of every node in the array.
         * Falls back to the enclosing parent when p is not supplied.
         * Used everywhere a sub-list of nodes needs to be rendered into a
         * contiguous source fragment (block bodies, argument lists, etc.).
         *
         * Input:  nodes — Array of AST nodes
         *         p     — Parent node (optional, defaults to enclosing parent)
         * Output: Concatenated source string
         */
        function generateBody(nodes, p) {
            var out = '';
            p = p || parent;

            for(var i = 0; i < nodes.length; ++i)
                out += generate.force(nodes[i], p);

            return out;
        }

        /**
         * generateDestructLHS  (inner)
         * Returns the temporary variable name used as the RHS source when
         * unpacking a destructuring pattern.  The name is memoised on
         * node.__temp__ so repeated calls return the same identifier.
         *
         * Input:  node — DESTRUCT_ARRAY or DESTRUCT_OBJECT node
         * Output: Temporary variable name string (e.g. "tmpVar_AbCd12")
         */
        function generateDestructLHS(node) {
            if(!node.__temp__)
                node.__temp__ = 'tmpVar_' + randomNanoID(6);

            return node.__temp__;
        }

        /**
         * generateDestructUnpack  (inner)
         * Renders a DESTRUCT_ARRAY or DESTRUCT_OBJECT pattern into a sequence
         * of ES3 `var binding = source[i];` (or `source.key`) statements.
         * Handles: skip slots (null elements), rest elements (.slice(i)),
         * nested patterns (recursive call), default values (conditional expression),
         * and object rest ({...rest} → IIFE copying non-destructured own keys).
         * For DECLARE(ASSIGN) nodes the caller strips the `var ` prefix so that
         * existing variables are updated rather than shadowed.
         *
         * Input:  destNode   — DESTRUCT_ARRAY | DESTRUCT_OBJECT node
         *         sourceName — Name of the temporary holding the RHS value
         * Output: ES3 source string of sequential var declarations / assignments
         */
        function generateDestructUnpack(destNode, sourceName) {
            var out = '';

            if(destNode.type === 'DESTRUCT_ARRAY') {
                for(var i = 0; i < destNode.elements.length; ++i) {
                    var el = destNode.elements[i];

                    // null = skip slot (bare comma in pattern)
                    if(el === null) continue;

                    if(el.rest) {
                        out += VAR(destNode) + generate.force(el.value) + '=' + sourceName + '.slice(' + i + ');';
                    } else if(false
                        || el.value.type === 'DESTRUCT_ARRAY'
                        || el.value.type === 'DESTRUCT_OBJECT'
                    ) {
                        var it = 'tmpVar_' + randomNanoID(6);
                        out += VAR(destNode) + it + '=' + sourceName + '[' + i + '];';
                        out += generateDestructUnpack(el.value, it);
                    } else {
                        var access = sourceName + '[' + i + ']';

                        // Literal undefined is the only value not accepted here; per-spec
                        if(el.initial) {
                            out += VAR(destNode) + generate.force(el.value) + '=baseline.defined(' + sourceName + '[' + i + '])?'
                                + access + ':(' + generateBody(el.initial) + ');';
                        } else {
                            out += VAR(destNode) + generate.force(el.value) + '=' + access + ';';
                        }
                    }
                }
            } else {
                for(var i = 0; i < destNode.props.length; ++i) {
                    var prop = destNode.props[i];

                    if(prop.rest) {
                        // ...rest → IIFE copying all non-destructured own keys
                        var restName = generate.force(prop.value);
                        var usedKeys = [];

                        for(var j = 0; j < i; ++j)
                            if(!destNode.props[j].rest)
                                usedKeys.push('"' + generate.force(destNode.props[j].key) + '"');

                        var restObj = 'tmpRest_'  + randomNanoID(6);
                        var keyVar  = 'tmpKey_'   + randomNanoID(6);
                        var keyArr  = '[' + usedKeys.join(',') + ']';

                        out += VAR(destNode) + restName + '=(function(' + sourceName + '){'
                            + VAR(destNode) + restObj + '={};'
                            + 'Object.keys(' + sourceName + ')'
                            + '.filter(function(' + keyVar + '){'
                            +   'return (' + keyArr + '.indexOf(' + keyVar + ')<0)'
                            +   '&&(Object.prototype.hasOwnProperty.call(' + sourceName + ',' + keyVar + ')'
                            +   '||' + sourceName + '[' + keyVar + ']===void null);'
                            + '})'
                            + '.forEach(function(' + keyVar + '){'
                            +   restObj + '[' + keyVar + ']=' + sourceName + '[' + keyVar + '];'
                            + '});'
                            + 'return ' + restObj + ';'
                            + '})(' + sourceName + ');';
                    } else {
                        var kn = generate.force(prop.key);
                        // dot notation for simple identifier keys; bracket for others
                        var ac = /^[A-Za-z_$][\w\$]*$/.test(kn) && !RESERVED_KEYWORDS.has(kn)
                            ? sourceName + '.' + kn
                            : sourceName + '["' + kn + '"]';

                        if(false
                            || prop.value.type === 'DESTRUCT_ARRAY'
                            || prop.value.type === 'DESTRUCT_OBJECT'
                        ) {
                            var it2 = 'tmpVar_' + randomNanoID(6);
                            out += VAR(destNode) + it2 + '=' + ac + ';';
                            out += generateDestructUnpack(prop.value, it2);
                        } else if(prop.initial) {
                            out += VAR(destNode) + generate.force(prop.value) + '=baseline.defined(' + ac + ')?' + ac + ':(' + generateBody(prop.initial) + ');';
                        } else {
                            out += VAR(destNode) + generate.force(prop.value) + '=' + ac + ';';
                        }
                    }
                }
            }

            return out;
        }

        function extractDestructNames(destNode) {
            var out = [];

            for(var i = 0, count = 0; i < destNode.elements.length; ++i) {
                var el = destNode.elements[i];

                // null = skip slot (bare comma in pattern)
                if(el === null) continue;

                if(el.rest) {
                    out.push([generate.force(el.value), count++]);
                } else if(false
                    || el.value.type === 'DESTRUCT_ARRAY'
                    || el.value.type === 'DESTRUCT_OBJECT'
                ) {
                    out.push([extractDestructNames(el.value), count++]);
                } else {
                    out.push([generate.force(el.value), count++]);
                }
            }

            return out;
        }

        /**
         * generateFunction  (inner)
         * Renders a FUNCTION node (including ARROW and METHOD variants) to an
         * ES3 function expression or declaration string.
         * Handles: named and anonymous functions, rest parameters (→ slice),
         * destructured parameters (→ unpack from temp), default parameter values
         * (→ inline guard), and arrow expression bodies (→ `return expr;`).
         * Arrow functions that reference `this` in their body are automatically
         * wrapped in `.bind(this)`.
         *
         * Input:  node         — FUNCTION node from transform()
         *         parent       — Enclosing node (for context)
         *         nameOverride — Optional string to use as the function name
         *                        instead of node.id (used by generateClass)
         * Output: ES3 function source string
         */
        function generateFunction(node, parent, nameOverride) {
            var out     = '';
            var isArrow = node.kind === 'ARROW';
            var fnName  = nameOverride || (node.id ? generate.force(node.id) : '') || '';
            var name = ['function', fnName];
            var delm = node.isMethod? ':': ' ';

            out += (node.isMethod? name.reverse(): name).join(delm) + '(';

            var paramNames = [];
            var paramSetup = '';

            for(var i = 0; i < node.params.length; ++i) {
                var p = node.params[i];
                var v = p.value;
                var t = node.isMethod? p.type: v.type;

                if(p.rest) {
                    var rn = t === 'IDENTIFIER'
                        ? generate.force(v)
                        : 'tmpArr_' + '_' + randomNanoID(5);

                    paramSetup += VAR(node) + rn + '=Array.prototype.slice.call(arguments,' + i + ');';

                    if(false
                        || t === 'DESTRUCT_ARRAY'
                        || t === 'DESTRUCT_OBJECT'
                    ) {
                        var rt2 = 'tmpVar_' + randomNanoID(6);
                        paramSetup += VAR(node) + rt2 + '=' + rn + ';';
                        paramSetup += generateDestructUnpack(v, rt2);
                    }

                    break;
                }

                if(false
                    || t === 'DESTRUCT_ARRAY'
                    || t === 'DESTRUCT_OBJECT'
                ) {
                    var pt = 'tmpPnt_' + '_' + randomNanoID(5);
                    paramNames.push(pt);
                    paramSetup += generateDestructUnpack(v, pt);
                } else {
                    var pname = typeof v == 'string'
                        ? v
                        : generate.force(v);

                    paramNames.push(pname);

                    if(p.initial)
                        paramSetup += pname + '=(baseline.defined(' + pname + ')?' + pname + ':(' + generateBody(p.initial) + '));';
                }
            }

            out += paramNames.join(',') + '){';
            out += paramSetup;

            // Generate the body content first so we can check for `this` usage
            var bodyStr
                , body = node.body.map(function(n) { n.__idempotent__ = true; return n });
            if(isArrow && !node.isBlock) {
                // Expression body: wrap in return
                bodyStr = generateBody(node.body, node).replace(/^(\s*=>\s*)?/, 'return ') + ';';
            } else {
                bodyStr = generateBody(node.body, node);
            }

            out += bodyStr + '}';

            // Arrow functions: only emit .bind(this) wrapping when body uses `this`
            if(isArrow && /\bthis\b/.test(bodyStr))
                return '(' + out + ').bind(this)';
            return out;
        }

        /**
         * generateClass  (inner)
         * Renders a CLASS node into an ES3 IIFE that emulates the class
         * semantics using constructor functions and prototype chains.
         * Private fields become closure variables with mangled names; their
         * references inside method bodies are rewritten by rewriteBody().
         * Supports: constructor, instance methods, static methods, getters,
         * setters, static/instance fields, private fields, and inheritance
         * via prototype-chain wiring and __super__ forwarding.
         *
         * Input:  node — CLASS node from transform()
         * Output: ES3 source string: `var ClassName = (function(){ … })();`
         */
        function generateClass(node) {
            var className = generate.force(node.id).trim() || 'tmpClass__' + randomNanoID(5);
            var superName = node.superClass ? generate.force(node.superClass) : null;
            var ctorMember = null;

            // Build private field map: privateName → mangled closure var name
            var privateMap  = Object.create(null);
            var privateVars = []; // { mangledName, initSrc }
            for(var i = 0; i < node.body.length; ++i) {
                var m = node.body[i];
                if(m.key && m.key.__private__) {
                    var mangled = '__' + m.key.__privateName__ + '_' + randomNanoID(5);
                    privateMap[m.key.__privateName__] = mangled;
                    var initSrc = m.value ? generateBody(m.value).trim() : 'void null';
                    privateVars.push({ name: mangled, init: initSrc, static: m.static });
                }
            }

            // Rewrite a source string: replace super/private refs
            function rewriteBody(src) {
                return src = (src
                    // new.target → (this instanceof ClassName)
                    .replace(/\bnew\s*\.\s*target\b/g, function(_) {
                        return '(this instanceof ' + className + '?' + className + ':void null)';
                    })
                    // this.#name → this.__mangled  (instance access)
                    .replace(/\bthis\s*\.\s*#([\w\$]+)/g, function(_, n) {
                        return 'this.' + (privateMap[n] || ('__' + n + '_' + randomNanoID(5)));
                    })
                    // bare #name (static) → ClassName.__mangled
                    .replace(
                        new RegExp('\\b' + className.replace(/[$()*+?.\\^|{}\[\]-]/g,'\\$&') + '\\.#([\\w\$]+)', 'g'),
                        function(_, n) { return className + '.' + (privateMap[n] || ('__' + n + '_' + randomNanoID(5))); }
                    )
                    .replace(/([^.\w])#([\w\$]+)/g, function(_, pre, n) {
                        return pre + className + '.' + (privateMap[n] || ('__' + n + '_' + randomNanoID(5)));
                    })
                    // super(...) in constructor → SuperName.call(this, ...)
                    .replace(/\bsuper\s*\(([^)]*)\)/g, function(_, args) {
                        if(!superName) return 'void null';
                        return superName + '.call(this' + (args.trim() ? ', ' + args : '') + ')';
                    })
                    // super.method(...) → SuperName.prototype.method.call(this, ...)
                    .replace(/\bsuper\s*\.\s*([\w\$]+)\s*\(/g, function(_, mname) {
                        if(!superName) return mname + '(';
                        return superName + '.prototype.' + mname + '.call(this, ';
                    })
                    // clean up accidental .call(this, ) with no args
                    .replace(/\.call\(this[,\s]+\)/g, '.call(this)')
                );
            }

            // Find constructor
            for(var i = 0; i < node.body.length; ++i)
                if(node.body[i].kind === 'CONSTRUCTOR') { ctorMember = node.body[i]; break; }

            // Build inner (non-IIFE) content
            var inner = ''
                , proto = []
                , outer = '';

            // Private field closure vars
            for(var i = 0; i < privateVars.length; ++i) {
                var p = privateVars[i];
                var v = p.name + ' = ' + p.init + ';\n';

                if(p.static)
                    outer += className + '.' + v;
                else
                    proto.push('this.' + v);
            }

            // Constructor function
            if(ctorMember && ctorMember.value) {
                if(proto.length) {
                    proto = transform(parse(tokenize(proto.join(''))));

                    ctorMember.value.body = proto.body.concat(ctorMember.value.body);
                }
                inner += rewriteBody(generateFunction(ctorMember.value, node, className));
            } else if(superName) {
                inner += 'function ' + className + '(){' + proto.join('') + superName + '.apply(this,arguments);}';
            } else {
                inner += 'function ' + className + '(){' + proto.join('') + '}';
            }

            // Prototype chain
            if(superName) {
                inner += '\n(function(__this__, __super__){'
                    + 'for(var key in __super__)'
                    + 'if(Object.prototype.hasOwnProperty.call(__super__,key))'
                    + '__this__[key]=__super__[key];'
                    + '__this__.prototype=__super__===void null'
                    + '?Object.create(null)'
                    + ':Object.create(__super__.prototype);'
                    + '__this__.prototype.constructor=__super__;'
                    + '})(' + [className, superName].join(',') + ');';
            }

            inner += outer;

            // Members
            for(var i = 0; i < node.body.length; ++i) {
                var member = node.body[i];

                if(member.kind === 'CONSTRUCTOR') continue;

                if(member.kind === 'FUNCTION') {
                    var name = generate.force(member.key);

                    inner += '\n' + rewriteBody(generateFunction(member.value, member, name));

                    continue;
                }

                var target = member.static
                    ? className
                    : className + '.prototype';

                // Computed key: BRACKETS node → emit as [expr]
                var keyStr;
                if(member.key.type === 'BRACKETS') {
                    keyStr = '[' + generateBody(member.key.body) + ']';
                } else {
                    // Use dot notation for simple identifier keys where possible
                    var kv = generate.force(member.key).trim();
                    keyStr = /^[A-Za-z_$][\w\$]*$/.test(kv) && !RESERVED_KEYWORDS.has(kv)
                        ? '.' + kv
                        : '["' + kv + '"]';
                }

                if(member.kind === 'FIELD') {
                    // Private fields are closure vars — skip prototype assignment
                    if(member.key.__private__) continue;
                    if(member.value)
                        inner += '\n' + target + keyStr + '=' + rewriteBody(generateBody(member.value).trim()) + ';';
                } else if(member.kind === 'GETTER' || member.kind === 'SETTER') {
                    inner += '\n/* [baseline] ' + member.kind + ' "' + generate.force(member.key) + '" skipped (ES3) */';
                } else {
                    var methodSrc;

                    if(member.isGenerator) {
                        member.value.type = 'GENERATOR';

                        methodSrc = rewriteBody(generate.force(member.value, member));
                    } else {
                        methodSrc = rewriteBody(generateFunction(member.value, member));
                    }
                    inner += '\n' + target + keyStr + '=' + methodSrc + ';';
                }
            }

            inner += '\nreturn ' + className + ';';

            // Wrap in IIFE so private vars are in closure scope
            return VAR(node) + className + '=(function(){\n' + inner + '\n})()';
        }

        // Pipeline stage application — mirrors baseline.applyOneStage
        function applyPipelineStage(accExpr, stageNodes) {
            var seg = generateBody(stageNodes).trim();

            if(seg.indexOf('%') >= 0)
                return seg.replace(/%/g, '(' + accExpr + ')');

            // If stage has a call: f(a,b) → f(acc,a,b)
            var openIdx = seg.indexOf('(');

            if(openIdx >= 0) {
                var callee    = seg.slice(0, openIdx).trim();
                var depth       = 0
                    , k         = openIdx
                    , closeIdx  = seg.length - 1;

                while(k < seg.length) {
                    if(seg.charAt(k) === '(') {
                        ++depth;
                    } else if(seg.charAt(k) === ')') {
                        --depth;

                        if(depth === 0) {
                            closeIdx = k;

                            break;
                        }
                    }

                    ++k;
                }

                var args   = seg.slice(openIdx + 1, closeIdx).trim();
                var suffix = seg.slice(closeIdx + 1);

                return callee + '(' + accExpr + (args ? ',' + args : '') + ')' + suffix;
            }

            return seg + '(' + accExpr + ')';
        }

        /**
         * generateImport  (inner)
         * Rewrites an `import` declaration into plain global imports so
         * the transpiled module can use bindings via a shared namespace.
         * Handles:
         *   import X, { a } from 'mod'         → global["default"] = X, global["a"] = <mod>.a
         *   import { a, b as c } from 'mod'    → global["a"] = <mod>.a, global["c"] = <mod>.b
         *   import * as X from 'mod'           → global["X"] = <mod>
         *   import X from 'mod'                → global["X"] = <mod>.X
         *   import 'mod'                       → global["default"] = <mod>
         *
         * Input:  node — EXPORT node from transform()
         * Output: ES3 source string
         */
        function generateImport(node) {
            // Reconstruct source text from raw token nodes, then apply
            // the same logic as baseline.transformModules
            var raw = generateBody(node.raw).trim().replace(/\s+/g, ' ');

            // default + named:  import X, { a } from 'mod'
            var m4 = raw.match(/^([A-Za-z_$][\w\$]*)\s*,\s*\{([^}]+)\}\s+from\s+(['"][^'"]+['"])\s*$/);
            if(m4) {
                var out4      = VAR(node) + m4[1] + ' = imports(' + m4[3] + ');';
                var parts4  = m4[2].split(',');

                for(var i = 0; i < parts4.length; ++i) {
                    var spec4 = parts4[i].trim();
                    var as4   = spec4.match(/^([A-Za-z_$][\w\$]*)\s+as\s+([A-Za-z_$][\w\$]*)$/);

                    if(!spec4)
                        continue;

                    if(as4) {
                        out4 += VAR(node) + as4[2] + ' = imports(' + m4[3] + ').' + as4[1] + ';';
                    } else {
                        out4 += VAR(node) + spec4 + ' = imports(' + m4[3] + ').' + spec4 + ';';
                    }
                }

                return out4;
            }

            // named:  import { a, b as c } from 'mod'
            var m3 = raw.match(/^\{([^}]+)\}\s+from\s+(['"][^'"]+['"])\s*$/);
            if(m3) {
                var modRef = m3[2];
                var parts  = m3[1].split(',');
                var out      = '';

                for(var i = 0; i < parts.length; ++i) {
                    var spec    = parts[i].trim();
                    var asMatch = spec.match(/^([A-Za-z_$][\w\$]*)\s+as\s+([A-Za-z_$][\w\$]*)$/);

                    if(!spec)
                        continue;

                    if(asMatch) {
                        out += VAR(node) + asMatch[2] + ' = imports(' + modRef + ').' + asMatch[1] + ';';
                    } else {
                        out += VAR(node) + spec + ' = imports(' + modRef + ').' + spec + ';';
                    }
                }

                return out;
            }

            // namespace:  import * as X from 'mod'
            var m2 = raw.match(/^\*\s+as\s+([A-Za-z_$][\w\$]*)\s+from\s+(['"][^'"]+['"])\s*$/);
            if(m2) return VAR(node) + m2[1] + ' = imports(' + m2[2] + ');';

            // default only:  import X from 'mod'
            var m1 = raw.match(/^([A-Za-z_$][\w\$]*)\s+from\s+(['"][^'"]+['"])\s*$/);
            if(m1) return VAR(node) + m1[1] + ' = imports(' + m1[2] + ');';

            // side-effect only:  import 'mod'
            var m0 = raw.match(/^(['"][^'"]+['"])\s*$/);
            if(m0) return 'imports(' + m0[1] + ');';

            return '/* [baseline] unhandled import: ' + raw + ' */';
        }

        /**
         * generateExport  (inner)
         * Rewrites an `export` declaration into plain global assignments so
         * the transpiled module can expose bindings via a shared namespace.
         * Handles:
         *   export default expr            → global["default"] = expr
         *   export { a, b as c }           → global["a"] = a; global["c"] = b
         *   export var/let/const/fn/class  → declaration (binding also assigned)
         *   export * from "mod"            → (namespace re-export; best-effort)
         *
         * Input:  node — EXPORT node from transform()
         * Output: ES3 source string
         */
        function generateExport(node) {
            var raw = generateBody(node.raw).trim();

            // export default ...
            if(/^default\b/.test(raw)) {
                var body = raw.slice(7).trim(); // strip 'default'
                return globalName + '.__esModule=true;\n' + globalName + '["default"]=' + baseline(body) + ';\n';
            }

            // export var/let/const NAME = ...
            var mV = raw.match(/^(var|let|const)\s+([A-Za-z_$][\w$]*)/);
            if(mV) {
                var type = mV[1]
                    , name = mV[2]
                    , prop = /^[A-Za-z_$][\w\$]*$/.test(name) && !RESERVED_KEYWORDS.has(name)
                        ? '.' + name
                        : '["' + name + '"]';

                return VAR(node) + ' ' + raw.slice(type.length + 1) + ';\n' + globalName + prop + '=' + name + ';\n';
            }

            // export function/class NAME ...  (already transformed, emit as-is + export)
            var mF = raw.match(/^(function\*?|class)\s+([A-Za-z_$][\w$]*)/);
            if(mF) {
                var type = mF[1]
                    , name = mF[2]
                    , prop = /^[A-Za-z_$][\w\$]*$/.test(name) && !RESERVED_KEYWORDS.has(name)
                        ? '.' + name
                        : '["' + name + '"]';

                return baseline(raw) + ';\n' + globalName + prop + '=' + name + ';\n';
            }

            // export { a, b as c }
            var mN = raw.match(/^\{([^}]*)\}$/);
            if(mN) {
                var out = '';
                var parts = mN[1].split(',');

                for(var i = 0; i < parts.length; ++i) {
                    var s  = parts[i].trim();
                    var am = s.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);

                    if(!s) continue;

                    out += am
                        ? globalName + '["' + am[2] + '"]=' + am[1] + ';\n'
                        : globalName + '["' + s     + '"]=' + s     + ';\n';
                }

                return out;
            }

            return '/* [baseline] unhandled export: ' + raw + ' */\n';
        }

        // ── Dispatch ───────────────────────────────────────────────────

        switch(node.type) {
            case 'STATEMENT':{
                return generateBody(node.body, node)
                    .replace(/\bnew\s+([A-Za-z_$][\w\$.]*(?:\.[A-Za-z_$][\w\$.]*)*)\s*\(\.\.\.([^)]+)\)/g,function(_m,ctor,rest) {
                        return 'new (Function.prototype.bind.apply(' + ctor + ',[null].concat(' + rest.trim() + ')))()'
                    })
                    .replace(/([A-Za-z_$][\w\$.]*(?:\.[A-Za-z_$][\w\$.]*)*)\s*\(\.\.\.([^)]+)\)/g,function(_m,callee,rest) {
                        var dot = callee.lastIndexOf('.');
                        if(dot < 0)
                            return callee + '.apply(null,' + rest.trim() + ')';
                        return callee + '.apply(' + callee.slice(0,dot) + ',' + rest.trim() + ')';
                    });
            } break;

            case 'RAW_STRING':  return node.__raw__;
            case 'WHITESPACE':  return node.value;
            case 'COMMENT':     return node.value;
            case 'IDENTIFIER':  return node.value;
            case 'KEYWORD': {
                // Keywords used as prefix operators need a space after them
                // to prevent token-merging (e.g. "new Dog" not "newDog")
                var kwVal = node.value;
                var NEEDS_SPACE = {
                    'new':1, 'delete':1, 'return':1, 'throw':1, 'void':1
                    , 'typeof':1, 'instanceof':1, 'in':1, 'async':1
                };
                return NEEDS_SPACE[kwVal] ? kwVal + ' ' : kwVal;
            }
            case 'NUMBER':      return node.value;
            case 'STRING':      return node.value;
            case 'END_OF_FILE': return '';

            case 'BIGINT':
                return 'new BigInt("' + node.value.slice(0, -1) + '")';

            case 'REGEX': {
                return downlevelRegex(node.source, node.flags);

                // ---

                function downlevelRegex(source, flags) {
                    var hasS = flags.indexOf('s') >= 0;
                    var hasU = flags.indexOf('u') >= 0;
                    var dropFlags = Object.create(null);
                    dropFlags.s = true;
                    dropFlags.d = true;
                    // 'u' dropped opportunistically below if no \p survived

                    var out = '';
                    var i = 0, n = source.length;
                    var inClass = false;
                    var groupCount = 0;
                    var groupNames = Object.create(null);   // name -> 1-based index
                    var deferredKRefs = [];                 // [{ pos, name }] for forward refs
                    var sawUnicodeProperty = false;

                    while (i < n) {
                        var c = source.charAt(i);

                        // --- escapes ---
                        if (c === '\\') {
                            var next = source.charAt(i + 1);

                            // \u{HHHHHH}
                            if (next === 'u' && source.charAt(i + 2) === '{') {
                                var end = source.indexOf('}', i + 3);
                                if (end > 0) {
                                    out += codePointEscape(parseInt(source.substring(i + 3, end), 16));
                                    i = end + 1;
                                    continue;
                                }
                            }

                            // \k<name>
                            if (next === 'k' && source.charAt(i + 2) === '<') {
                                var ke = source.indexOf('>', i + 3);
                                if (ke > 0) {
                                    var kname = source.substring(i + 3, ke);
                                    if (groupNames[kname] != null) {
                                        out += '\\' + groupNames[kname];
                                    } else {
                                        // forward ref -- patch in pass 2
                                        deferredKRefs.push({ pos: out.length, name: kname });
                                        out += '\\\u0000'; // placeholder
                                    }
                                    i = ke + 1;
                                    continue;
                                }
                            }

                            // \p{...} \P{...}
                            if (next === 'p' || next === 'P') {
                                sawUnicodeProperty = true;
                                // pass through verbatim, will throw at runtime if engine lacks support
                            }

                            out += c + next;
                            i += 2;
                            continue;
                        }

                        // --- character class boundaries ---
                        if (c === '[' && !inClass) { inClass = true;  out += c; ++i; continue; }
                        if (c === ']' &&  inClass) { inClass = false; out += c; ++i; continue; }

                        if (!inClass) {
                            // dotAll: . -> [\s\S]
                            if (c === '.' && hasS) { out += '[\\s\\S]'; ++i; continue; }

                            // group openings
                            if (c === '(') {
                                // (?<name>...) vs (?<= / (?<!
                                if (source.charAt(i + 1) === '?' && source.charAt(i + 2) === '<') {
                                    var look = source.charAt(i + 3);
                                    if (look !== '=' && look !== '!') {
                                        var ne = source.indexOf('>', i + 3);
                                        if (ne > 0) {
                                            ++groupCount;
                                            groupNames[source.substring(i + 3, ne)] = groupCount;
                                            out += '(';
                                            i = ne + 1;
                                            continue;
                                        }
                                    }
                                    // lookbehind: leave verbatim, will throw
                                } else if (source.charAt(i + 1) !== '?') {
                                    ++groupCount; // plain capture
                                }
                            }
                        }

                        out += c;
                        ++i;
                    }

                    // --- patch forward \k references ---
                    for (var d = deferredKRefs.length - 1; d >= 0; --d) {
                        var ref = deferredKRefs[d];
                        var idx = groupNames[ref.name];
                        var replacement = idx != null ? String(idx) : 'k<' + ref.name + '>'; // unresolved -> let it throw
                        out = out.substring(0, ref.pos + 1) + replacement + out.substring(ref.pos + 2);
                    }

                    // --- assemble flags ---
                    if (hasU && !sawUnicodeProperty) dropFlags.u = true;

                    var outFlags = '';
                    for (var fi = 0; fi < flags.length; ++fi) {
                        var f = flags.charAt(fi);
                        if (!dropFlags[f]) outFlags += f;
                    }

                    return '/' + out + '/' + outFlags;
                }

                function codePointEscape(cp) {
                    if (cp <= 0xFFFF) return '\\u' + ('0000' + cp.toString(16)).slice(-4);
                    cp -= 0x10000;
                    var hi = 0xD800 + (cp >> 10);
                    var lo = 0xDC00 + (cp & 0x3FF);
                    return '\\u' + hi.toString(16).toUpperCase() + '\\u' + lo.toString(16).toUpperCase();
                }
            } break;

            /** Operator precedence — NOT IMPLEMENTED
             * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Operator_precedence
             *
             * Highest → Lowest
             *
             * 18.  Grouping
             *      (...)
             * 17.  Access & Call
             *      x.y
             *      x?.y
             *      x[y]
             *      new x(y)
             *      x(y)
             *      import(x)
             * 16.  new
             *      new x
             * 15.  Postfix Operators
             *      x++
             *      x--
             * 14.  Prefix Operators
             *      ++x
             *      --x
             *      !x
             *      ~x
             *      +x
             *      -x
             *      typeof x
             *      void x
             *      delete x
             *      await x
             * 13.  Exponentiation (R→L)
             *      x**y
             * 12.  Multiplicatives (L→R)
             *      x * y
             *      x / y
             *      x % y
             * 11.  Additives (L→R)
             *      x + y
             *      x - y
             * 10.  Bitwise Shifts (L→R)
             *      x << y
             *      x >> y
             *      x >>> y
             * 9.   Relationals (L→R)
             *      x < y
             *      x <= y
             *      x > y
             *      x >= y
             *      x in y
             *      x instanceof y
             * 8.   Equalities (L→R)
             *      x == y
             *      x != y
             *      x === y
             *      x !== y
             * 7.   Bitwise AND (L→R)
             *      x & y
             * 6.   Bitwise XOR (L→R)
             *      x ^ y
             * 5.   Bitwise OR (L→R)
             *      x | y
             * 4.   Logical AND (L→R)
             *      x && y
             * 3.   Logical OR, Nullish Coalescing (L→R)
             *      x || y
             *      x ?? y
             * 2.   Assignments (R→L)
             *      x = y
             *      x += y
             *      x -= y
             *      x **= y
             *      x *= y
             *      x /= y
             *      x %= y
             *      x <<= y
             *      x >>= y
             *      x >>>= y
             *      x &= y
             *      x ^= y
             *      x |= y
             *      x &&= y
             *      x ||= y
             *      x ??= y
             *      x ? y : z
             *      x => y
             *      yield x
             *      yield* x
             *      ...x
             * 1.   Comma (L→R)
             *      x, y
             */
            case 'OPERATOR': {
                // Operators that should never reach generate as raw nodes
                // (they're handled in transform) — emit verbatim as fallback

                if(!!~['?.', '??', '@', '#'].indexOf(node.value))
                    return '';
                return node.value;
            } break;

            case 'TEMPLATE': {
                var parts    = [];
                var isTagged = false;
                var tagNode  = null;
                var raw      = [];
                var values   = [];

                for(var i = 0; i < node.body.length; ++i) {
                    var part = node.body[i];

                    if(i < 1)
                        isTagged = part.isTagged;

                    if(part.type === 'STRING') {
                        if(!isTagged && !part.value.length)
                            continue;

                        var quoted = stringify(part.value);

                        if(isTagged) {
                            raw.push(quoted);
                        } else {
                            parts.push(quoted);
                        }
                    } else {
                        var expr = '(' + generate(part, node) + ')';

                        if(isTagged) {
                            values.push(expr);
                        } else {
                            parts.push(expr);
                        }
                    }
                }

                if(isTagged) {
                    // Emit:  tag([raw0,raw1,...], val0, val1, ...)
                    // The tag identifier was already emitted by generateBody
                    // before reaching this node — we need to strip it from
                    // the accumulated output by returning a replacement that
                    // overwrites everything back to the tag.
                    // Since generate() returns a string and doesn't mutate
                    // the output buffer, we instead rely on the caller:
                    // generateBody emits each node sequentially, so the tag
                    // node emitted just before this TEMPLATE will be part of
                    // the same output string. We can't retract it here.
                    //
                    // Solution: mark the tag node on the TEMPLATE so
                    // generateBody can detect the pair and emit correctly.
                    // For now, generate returns the args only; the tag
                    // identifier naturally precedes it in the output.
                    //
                    // tag`str ${x}` → tag(["str"],x)
                    var allArgs = '[' + raw.join(',') + ']';
                    if(values.length) allArgs += ',' + values.join(',');
                    return '(' + allArgs + ')';
                }

                return parts.length
                    ? '(' + parts.join('+') + ')'
                    : '""';
            } break;

            case 'PARENTHESIS': return '(' + generateBody(node.body, node) + ')';

            case 'BRACKETS': {
                var _hasSp = false;
                for (var _si = 0; _si < node.body.length; ++_si) {
                    var _sn = node.body[_si];
                    if (_sn && _sn.type === 'OPERATOR' && _sn.value === '...') {
                        _hasSp = true;
                        break;
                    }
                }
                if (!_hasSp) return '[' + generateBody(node.body, node) + ']';
                var _segs = []
                    , _buf = [];
                for (var _si2 = 0; _si2 < node.body.length; ++_si2) {
                    var _sn2 = node.body[_si2];
                    if (!_sn2 || _sn2.type === 'WHITESPACE' || _sn2.type === 'COMMENT') continue;
                    if (_sn2.type === 'OPERATOR' && _sn2.value === ',') {
                        if (_buf.length) {
                            _segs.push('[' + generateBody(_buf, node) + ']');
                            _buf = [];
                        }
                    } else if (_sn2.type === 'OPERATOR' && _sn2.value === '...') {
                        if (_buf.length) {
                            _segs.push('[' + generateBody(_buf, node) + ']');
                            _buf = [];
                        }
                        ++_si2;
                        while (_si2 < node.body, node.body.length && node.body[_si2] && (node.body[_si2].type === 'WHITESPACE' || node.body[_si2].type === 'COMMENT')) ++_si2;
                        if (_si2 < node.body.length && node.body[_si2]) _segs.push(generate(node.body[_si2], node));
                    } else {
                        _buf.push(_sn2);
                    }
                }
                if (_buf.length) _segs.push('[' + generateBody(_buf, node).replace(/^\(|\)$/g, '') + ']');
                return '([].concat(' + _segs.join(',') + '))';
            } break;

            case 'BRACES': {
                var _body = node.body;

                if(node.__module__ || node.__prehandle__ || node.__block__)
                    return '{' + generateBody(_body, node).replace(/\s*[,]\s*$/, '') + '}';

                function _splitEntries(bd) {
                    var entries = []
                        , cur = []
                        , depth = 0;
                    for (var _ei = 0; _ei < bd.length; ++_ei) {
                        var _en = bd[_ei];
                        if (!_en || _en.type === 'WHITESPACE' || _en.type === 'COMMENT') continue;
                        if (_en.type === 'PARENTHESIS' || _en.type === 'BRACKETS' || _en.type === 'BRACES') {
                            cur.push(_en);
                            continue;
                        }
                        if (_en.type === 'OPERATOR' && (_en.value === '(' || _en.value === '[' || _en.value === '{')) depth++;
                        if (_en.type === 'OPERATOR' && (_en.value === ')' || _en.value === ']' || _en.value === '}')) {
                            if (depth > 0) depth--;
                        }
                        if (depth === 0 && _en.type === 'OPERATOR' && _en.value === ',') {
                            if (cur.length) entries.push(cur);
                            cur = [];
                        } else cur.push(_en);
                    }
                    if (cur.length) entries.push(cur);
                    return entries;
                }

                function _classify(e) {
                    if (!e.length) return 'plain';
                    var f = e[0];
                    if (f.type === 'OPERATOR' && f.value === '...') return 'spread';
                    if ((f.type === 'IDENTIFIER') && (f.value === 'get' || f.value === 'set') && e.length > 1) {
                        var ns = e[1];
                        if (ns && (ns.type === 'IDENTIFIER' || ns.type === 'KEYWORD')) return f.value === 'get' ? 'getter' : 'setter';
                    }
                    if (f.type === 'BRACKETS' && e.length > 1 && e[1].type === 'PARENTHESIS') return 'computed_method';
                    if (f.type === 'BRACKETS') return 'computed';
                    if ((f.type === 'IDENTIFIER' || f.type === 'KEYWORD') && e.length > 1 && e[1].type === 'PARENTHESIS') return 'method';
                    for (var _ci = 0; _ci < e.length; ++_ci)
                        if (e[_ci].type === 'OPERATOR' && e[_ci].value === ':') return 'plain';
                    if (e.length === 1 && (f.type === 'IDENTIFIER' || f.type === 'KEYWORD')) return 'shorthand';
                    return 'plain';
                }

                var _entries = _splitEntries(_body);
                var _needsIife = false
                    , _hasOSp = false;

                for (var _ni = 0; _ni < _entries.length; ++_ni) {
                    var _ek = _classify(_entries[_ni]);
                    if (_ek === 'shorthand' || _ek === 'computed' || _ek === 'method' || _ek === 'computed_method') _needsIife = true;
                    if (_ek === 'spread') _hasOSp = true;
                }

                if (_hasOSp) {
                    var _osegs = []
                        , _obuf = [];
                    var _flushO = function() {
                        while (_obuf.length && _obuf[_obuf.length - 1].value === ',') _obuf.pop();
                        if (_obuf.length) {
                            _osegs.push('{' + generateBody(_obuf, node).replace(/\s*[,]\s*$/, '') + '}');
                            _obuf = [];
                        }
                    };
                    for (var _oi = 0; _oi < _body.length; ++_oi) {
                        var _on = _body[_oi];
                        if (!_on || _on.type === 'WHITESPACE' || _on.type === 'COMMENT') continue;
                        if (_on.type === 'OPERATOR' && (_on.value === ',' || _on.value === ';')) {
                            if (_obuf.length) _obuf.push(_on);
                        } else if (_on.type === 'OPERATOR' && _on.value === '...') {
                            _flushO();
                            ++_oi;
                            while (_oi < _body.length && _body[_oi] && (_body[_oi].type === 'WHITESPACE' || _body[_oi].type === 'COMMENT')) ++_oi;
                            if (_oi < _body.length && _body[_oi]) _osegs.push(generate(_body[_oi], node));
                        } else {
                            _obuf.push(_on);
                        }
                    }
                    _flushO();
                    if (!_osegs.length) return '{}';
                    return 'Object.assign({},' + _osegs.join(',') + ')';
                }

                if (!_needsIife)
                    return '{' + generateBody(_body, node).replace(/\s*[,]\s*$/, '') + '}';

                var _seeds = []
                    , _inits = [];

                for (var _ii = 0; _ii < _entries.length; ++_ii) {
                    var _e = _entries[_ii]
                        , _k = _classify(_e);
                    if (_k === 'plain' || _k === 'getter' || _k === 'setter') {
                        var _n = { id: null, params: null, isBlock: false, isMethod: true, body: null };

                        for(var _iii = 0, _ee = _e.slice(1); _iii < _ee.length; ++_iii) {
                            var _N = _ee[_iii];

                            if(_N.type === 'IDENTIFIER' && !_n.id)
                                _n.id = [_N.value, _k].join('_');
                            else if(_N.type === 'PARENTHESIS' && !_n.params)
                                _n.params = _N.body;
                            else if(_N.type === 'BRACES' && !_n.body)
                                _n.body = _N.body;

                            // Drop everything else...
                        }

                        if(_n.id && _n.params && _n.body)
                            _seeds.push(generateFunction(_n, [_n], _n.id));
                    } else if (_k === 'shorthand') {
                        var _nm = generate(_e[0]);
                        _inits.push('this.' + _nm + '=' + _nm + ';');
                    } else if (_k === 'computed') {
                        var _kn = _e[0]
                            , _ci2 = -1;
                        for (var _cj = 1; _cj < _e.length; ++_cj)
                            if (_e[_cj].type === 'OPERATOR' && _e[_cj].value === ':') {
                                _ci2 = _cj;
                                break;
                            }
                        if (_ci2 < 0) {
                            _seeds.push(generateBody(_e, node));
                            continue;
                        }
                        _inits.push('this[' + generateBody(_kn.body, _kn) + ']=' + generateBody(_e.slice(_ci2 + 1), node) + ';');
                    } else if (_k === 'method') {
                        var _mn = generate(_e[0])
                            .replace(/^\*/, '');
                        var _mp = _e[1]
                            , _mb = _e[2];
                        if (!_mb || _mb.type !== 'BRACES') {
                            _seeds.push(generateBody(_e, node));
                            continue;
                        }
                        _inits.push('this.' + _mn + '=function ' + _mn + '(' + generateBody(_mp.body, _mp) + '){' + generateBody(_mb.body, _mb) + '};');
                    } else if (_k === 'computed_method') {
                        var _ck = _e[0]
                            , _cp = _e[1]
                            , _cb = _e[2];
                        if (!_cb || _cb.type !== 'BRACES') {
                            _seeds.push(generateBody(_e, node));
                            continue;
                        }
                        _inits.push('this[' + generateBody(_ck.body, _ck) + ']=function(' + generateBody(_cp.body, _cp) + '){' + generateBody(_cb.body, _cb) + '};');
                    } else {
                        _seeds.push(generateBody(_e, node));
                    }
                }
                return '(function(){ ' + _inits.join('') + 'return this }).call({' + _seeds.join(',') + '})';
            } break;

            case 'DECLARE': {
                var lhs = node.body[0];

                if(lhs == null)
                    return '';

                if(false
                    || lhs.type === 'DESTRUCT_ARRAY'
                    || lhs.type === 'DESTRUCT_OBJECT'
                ) {
                    var rhs = '';

                    for(var i = 1; i < node.body.length; ++i) {
                        if(false
                            || node.body[i].type === 'WHITESPACE'
                            || node.body[i].type === 'COMMENT'
                        )
                            continue;

                        rhs += generate(node.body[i]);
                    }

                    var st  = 'tmpVar_' + randomNanoID(6);
                    var unpackOut = generateDestructUnpack(lhs, st);
                    var out = '';

                    if(node.kind === 'ASSIGN') {
                        out = VAR(node) + st + '=' + rhs + ';'
                            + unpackOut.replace(/\bvar ([A-Za-z_$][\w$]*\s*)=/g, '$1=');
                    } else {
                        out = VAR(node) + st + '=' + rhs + ';' + unpackOut;
                    }

                    return node.kind === 'USING' ? isUsing(out, lhs, st) : out;
                }

                var idStr = generate(lhs);
                var rhs     = '';

                for(var i = 1; i < node.body.length; ++i) {
                    if(false
                        || node.body[i].type === 'WHITESPACE'
                        || node.body[i].type === 'COMMENT'
                    )
                        continue;

                    rhs += generate(node.body[i]);
                }

                var out = VAR(node) + idStr + (rhs.length ? '=' + rhs : '') + ';';

                return node.kind === 'USING' ? isUsing(out, lhs, idStr) : out;
            } break;

            case 'FUNCTION':  return generateFunction(node, parent);
            case 'CLASS':     return generateClass(node);

            case 'GENERATOR': {
                var params = node.params.map(function(p) { return generate(p.value) }).join(',');
                var body   = generateBody(node.body, node);
                var fnExpr = 'new GeneratorFunction(function(' + params + '){' + body + '})';

                if(parent && parent.type === 'ASYNC_FN') return fnExpr;
                if(node.fnName)
                    return VAR(node) + generate(node.fnName) + '=' + fnExpr + ';';

                return fnExpr;
            } break;

            case 'TYPEOF':
                return (global.ES6 && typeof global.ES6.typeOf === 'function'? 'ES6.typeOf': 'typeof') + '(' + generateBody(node.operand) + ')';

            case 'AWAIT':
                return 'await(' + generateBody(node.operand) + ')';

            case 'YIELD':
                return node.delegation
                    ? 'yield.all(' + generateBody(node.operand) + ')'
                    : 'yield(' + generateBody(node.operand) + ')';

            case 'CATCH_EMPTY':
                return 'catch(' + randomNanoID(8) +')' + generate(node.value);

            case 'ASYNC_FN': {
                var _inner = node.inner;
                var _innerFn = null;
                for(var _ai = 0; _ai < _inner.length; ++_ai) {
                    var _an = _inner[_ai];

                    if(_an && _an.type !== 'WHITESPACE' && _an.type !== 'COMMENT') {
                        _innerFn = _an;
                        break;
                    }
                }

                var _innerSrc = generateBody(_inner, node);
                var _fnName = '';

                if(_innerFn) {
                    if(_innerFn.type === 'FUNCTION' && _innerFn.kind === 'DECLARATION' && _innerFn.id)
                        _fnName = generate(_innerFn.id).trim();
                    else if(_innerFn.type === 'GENERATOR' && _innerFn.fnName)
                        _fnName = generate(_innerFn.fnName).trim();
                }

                if(_fnName)
                    return VAR(node) + _fnName + '=async(' + _innerSrc.trim() + ');';
                return 'async(' + _innerSrc + ')';
            } break;

            case 'EXPONENT': {
                var lhs = generateBody(node.lhs).trim();
                var rhs = generateBody(node.rhs).trim();

                return 'Math.pow(' + lhs + ',' + rhs + ')';
            } break;

            case 'EXPONENT_ASSIGN': {
                var lhs = generateBody(node.lhs);
                var rhs = generateBody(node.rhs).trim();

                return lhs + ' = Math.pow(' + lhs + ',' + rhs + ')';
            } break;

            case 'NULLISH': {
                var operands = [];
                var i = 0;

                for(; i < node.operands.length - 1; ++i) {
                    var value = generateBody(node.operands[i]).trim();

                    operands.push('baseline.defined(' + globalTemp.full + '=' + value + ')?' + globalTemp.full);
                }

                operands.push(generateBody(node.operands[i]).trim());

                return '(' + operands.join(':') + ')';
            } break;

            case 'NULLISH_ASSIGN': {
                var lhs = generateBody(node.lhs);
                var rhs = generateBody(node.rhs).trim();

                return lhs + ' = (baseline.defined(' + globalTemp.full + '=' + lhs + ')?' + globalTemp.full + ':' + rhs + ')';
            } break;

            case 'LOGICAL_ASSIGN': {
                var lhs   = generateBody(node.lhs);
                var rhs   = generateBody(node.rhs).trim();
                var logOp = node.op === '||=' ? '||' : '&&';

                return lhs + '=' + lhs + logOp + rhs;
            } break;

            case 'OPTIONAL_CHAIN': {
                var obj  = generate(node.object);
                var acc  = node.access;
                var tmpO = 'tmpObj_' + node.id;
                var tmpF = 'tmpFun_' + node.id;

                var tmpD    = __DELIMITER__;
                var tmpX    = new RegExp('\\?@(?:' + __DELIMITER__ + ')$');
                var tmp_X   = new RegExp('\\)\\?@(?:' + __DELIMITER__ + ')$');
                var tmpY    = new RegExp('\\?#(?:' + __DELIMITER__ + ')$');
                var tmp_Y   = new RegExp('\\)\\?#(?:' + __DELIMITER__ + ')$');
                var tmpZ    = new RegExp('\\?[@#](?:' + __DELIMITER__ + ')$');
                var tmp_Z   = new RegExp('\\)\\?[@#](?:' + __DELIMITER__ + ')$');

                if(Array.isArray(obj)) {
                    var comp = [
                        (obj[0].charAt(0) === '\0'
                            ? obj[0]
                            : '\0baseline.toAny(' + obj[0] + ')?@' + tmpD
                        )
                        , obj.slice(1).join('')
                    ].join('');

                    obj = comp;
                } else if(typeof obj === 'string') {
                    obj = (obj.charAt(0) === '\0'
                        ? obj
                        : '\0baseline.toAny(' + obj + ')?@' + tmpD
                    );
                }

                if(acc.type === 'IDENTIFIER') {
                    var val = stringify(acc.value)
                        , add = tmpZ.test(obj);

                    if(add)
                        return obj.replace(tmp_Z, ',' + val + ')?@' + tmpD);
                    return obj.replace(tmp_Z, '') + ',' + val + ')?@' + tmpD;
                }

                if(acc.type === 'BRACKETS') {
                    // Optional call: fn?.()
                    // Build args array — handle spread elements via concat
                    var hasSpread = false;
                    for(var _si = 0; _si < acc.body.length; ++_si) {
                        var _sn = acc.body[_si];
                        if(_sn && _sn.type === 'OPERATOR' && _sn.value === '...') {
                            hasSpread = true;
                            break;
                        }
                    }

                    var idx;
                    if(hasSpread) {
                        // [...a, b, ...c] → [].concat(a, [b], c)
                        var _segs = [], _buf = [];
                        for(var _si = 0; _si < acc.body.length; ++_si) {
                            var _sn = acc.body[_si];
                            if(!_sn || _sn.type === 'WHITESPACE' || _sn.type === 'COMMENT') continue;
                            if(_sn.type === 'OPERATOR' && _sn.value === ',') {
                                if(_buf.length) { _segs.push('[' + generateBody(_buf) + ']'); _buf = []; }
                            } else if(_sn.type === 'OPERATOR' && _sn.value === '...') {
                                if(_buf.length) { _segs.push('[' + generateBody(_buf) + ']'); _buf = []; }
                                ++_si;
                                while(_si < acc.body.length && acc.body[_si]
                                && (acc.body[_si].type === 'WHITESPACE' || acc.body[_si].type === 'COMMENT')) ++_si;
                                if(_si < acc.body.length && acc.body[_si])
                                    _segs.push(generate(acc.body[_si]));
                            } else {
                                _buf.push(_sn);
                            }
                        }
                        if(_buf.length) _segs.push('[' + generateBody(_buf) + ']');
                        idx = '([].concat(' + _segs.join(',') + '))';
                    } else {
                        idx = '[' + generateBody(acc.body) + ']';
                    }

                    var add = tmpZ.test(obj);

                    if(add)
                        return obj.replace(tmp_Z, ',' + idx + ')?#' + tmpD);
                    return obj.replace(tmp_Z, '') + ',' + idx +')?#' + tmpD;
                }

                if(acc.type === 'PARENTHESIS') {
                    // Optional call: fn?.()
                    // Build args array — handle spread elements via concat
                    var hasSpread = false;
                    for(var _si = 0; _si < acc.body.length; ++_si) {
                        var _sn = acc.body[_si];
                        if(_sn && _sn.type === 'OPERATOR' && _sn.value === '...') {
                            hasSpread = true;
                            break;
                        }
                    }

                    var args;
                    if(hasSpread) {
                        // [...a, b, ...c] → [].concat(a, [b], c)
                        var _segs = [], _buf = [];
                        for(var _si = 0; _si < acc.body.length; ++_si) {
                            var _sn = acc.body[_si];
                            if(!_sn || _sn.type === 'WHITESPACE' || _sn.type === 'COMMENT') continue;
                            if(_sn.type === 'OPERATOR' && _sn.value === ',') {
                                if(_buf.length) { _segs.push('[' + generateBody(_buf) + ']'); _buf = []; }
                            } else if(_sn.type === 'OPERATOR' && _sn.value === '...') {
                                if(_buf.length) { _segs.push('[' + generateBody(_buf) + ']'); _buf = []; }
                                ++_si;
                                while(_si < acc.body.length && acc.body[_si]
                                && (acc.body[_si].type === 'WHITESPACE' || acc.body[_si].type === 'COMMENT')) ++_si;
                                if(_si < acc.body.length && acc.body[_si])
                                    _segs.push(generate(acc.body[_si]));
                            } else {
                                _buf.push(_sn);
                            }
                        }
                        if(_buf.length) _segs.push('[' + generateBody(_buf) + ']');
                        args = '([].concat(' + _segs.join(',') + '))';
                    } else {
                        args = '[' + generateBody(acc.body) + ']';
                    }

                    var add = tmpZ.test(obj);

                    if(add)
                        return obj.replace(/^\0/, '').replace(tmp_Z, ',(' + args + '),baseline.stopAny)');
                    return obj.replace(/^\0/, '').replace(tmpZ, '');
                }

                return obj.replace(/\0/g, ''); // fallback
            } break;

            case 'FOR_OF': {
                // for(var x of iterable) → for(var x, x_index=0, x_iterable=Array.from(iterable); ...)
                // LHS nodes contain the declaration keyword + binding
                var loopVars = [];

                parseParams({ body: node.lhs }).map(function(p, i, a) {
                    if(i < 1 && p.value.type === 'KEYWORD')
                        return;

                    if(!~['DESTRUCT_ARRAY', 'DESTRUCT_OBJECT'].indexOf(p.value.type))
                        loopVars.push(generate(p.value));
                    else
                        loopVars.push(extractDestructNames(p.value));
                });

                var lhsStr = [], rhsStr = [];
                var loopName = randomNanoID(6);
                var idxVar = 'tmpVar_' + loopName;
                var iterVar = 'tmpArr_' + loopName;

                loopVars.map(function(n, i, a) {
                    (Array.isArray(n)? n: n.split(',')).map(function(l, j, b) {
                        if(Array.isArray(l)) {
                            var name = l[0]
                                , index = l[1];

                            if(!/^[\w\$]+$/i.test(name))
                                return;

                            if(!rhsStr.length)
                                rhsStr.push([loopName, iterVar + '[' + idxVar + ']'].join('='));

                            lhsStr.push(name);
                            rhsStr.push([name, loopName + '[' + index + ']'].join('='));
                        } else {
                            lhsStr.push(l);
                            rhsStr.push([l, iterVar + '[' + idxVar + ']'].join('='));
                        }
                    });
                });

                lhsStr = [lhsStr, loopName].filter(function(v) { return v && v.trim && v.trim().length }).join(',');
                rhsStr = rhsStr.map(function(r, i, a) {
                    return '&&typeof(' + r + ')'
                }).join('');

                var rhs  = generateBody(node.rhs).trim();
                var body = node.body.map(function(n) { return generate(n, node) }).join(' ').trim();

                return [
                    'for(var ' + lhsStr + ',' + idxVar + ' = 0,' + iterVar + ' = Array.from(' + rhs + ')'
                    , '(' + idxVar + '<' + iterVar + '.length)' + rhsStr
                    , '++' + idxVar + ')' + body
                ].join(';');
            } break;

            case 'PIPELINE': {
                var acc = generateBody(node.stages[0]).trim();

                for(var i = 1; i < node.stages.length; ++i)
                    acc = applyPipelineStage(acc, node.stages[i]);

                return acc;
            } break;

            case 'RESERVED_PROP':
                return generate(node.object) + '["' + node.prop + '"]';

            case 'IMPORT':  return generateImport(node);

            case 'EXPORT':  return generateExport(node);

            case 'DESTRUCT_ARRAY':
            case 'DESTRUCT_OBJECT':
                return generateDestructLHS(node);

            case 'PARAM':
            case 'DESTRUCT_ELEMENT':
            case 'DESTRUCT_PROP':
            case 'CLASS_MEMBER':
                return '/* [baseline] unexpected standalone ' + node.type + ' */';

            default:
                throw new Error('[baseline] generate: unknown node type "' + node.type + '"');

        } // switch node.type
    }

    generate.force = function(node, parent) {
        generate.__seen = generate.__seen != null
            ? generate.__seen
            : Object.create(null);

        if(node && node.id && !node.__idempotent__)
            generate.__seen[node.id] = false;

        return generate(node, parent);
    };

    // ================================================================
    // `using` declaration wrapper
    // ================================================================
    // Emits a try/finally that calls Symbol.dispose (if available) or
    // nulls the binding, implementing TC39 explicit resource management.
    //
    //   declCode — the 'var …' string already emitted for the declarator
    //   lhs      — the AST node (IDENTIFIER | DESTRUCT_*)
    //   srcName  — the runtime variable name holding the resource

    /**
     * isUsing
     * Called when a `using` declaration is encountered.  Records the binding's
     * source-name in the global __USING__ list so that wrapUsing() can emit
     * the disposal loop at the end of the output.  Returns the declaration
     * code unchanged so the caller can use it directly in the output string.
     *
     * Input:  declCode — Already-generated declaration source string
     *         lhs      — LHS node (IDENTIFIER or DESTRUCT_*) — unused currently
     *         srcName  — The temporary/binding name to dispose
     * Output: declCode (passed through unmodified)
     */
    function isUsing(declCode, lhs, srcName) {
        // Both IDENTIFIER and destructured using share the same dispose pattern:
        // prefer [Symbol.dispose](); fall back to nulling the source binding.
        __USING__.push(srcName);

        return declCode;
    }

    /**
     * wrapUsing
     * Generates the `using`-declaration disposal epilogue.  If any `using`
     * declarations were encountered during this transpile, emits a labelled
     * block that iterates __USING__ names and calls Symbol.dispose on each,
     * falling back to nulling the binding.  Returns an empty string when no
     * `using` declarations were seen.
     * Appended directly to the generate() output by baseline().
     *
     * Input:  (none — reads the module-scoped __USING__ array)
     * Output: ES3 source string, or "" if __USING__ is empty
     */
    function wrapUsing() {
        if(!__USING__.length)
            return '';

        var label = '__DISPOSAL_' + randomNanoID(6) + '__'
            , index = randomNanoID(6)
            , iterable = randomNanoID(6)
            , value = randomNanoID(6)
            , using = __USING__.map(function(v) { return '"' + v + '"' });

        return (''
            + label + ': if(' + globalName + ' && ' + globalName + '.Symbol && ' + globalName + '.Symbol.dispose) {'
            +   'for(var ' + index + ' = 0, ' + iterable + ' = [' + using + ']; ' + index + ' < ' + iterable + '.length; ++' + index + ')'
            +       'try {'
            +           globalName + '[' + iterable + '[' + index + ']][' + globalName + '.Symbol.dispose]();'
            +       '} finally {'
            +           globalName + '[' + iterable + '[' + index + ']] = void null;'
            +       '}'
            + '}'
        );
    }

    // ================================================================
    // Miniature Map implementation
    // ================================================================
    /**
     * _Map
     * A minimal ES3-compatible Map using a flat array of [key, value] pairs.
     * Used internally for OPERATOR_NAMES where a native Map may not be available.
     * Supports: has, set, get, remove.
     */
    var _Map = baseline._Map = (baseline._Map !== void null && baseline._Map !== null) ? baseline._Map : (function() {
        var $value = '[[PrimitiveValue]]';

        function _Map(iterable) {
            if(iterable == null)
                iterable = [];

            this[$value] = [];

            for(var index = 0, length = iterable.length; index < length; ++index) {
                var key = iterable[index][0];
                var val = iterable[index][1];

                this.set(key, val);
            }

            return this;
        }

        _Map.prototype.has = function(key) {
            for(var index = 0; index < this[$value].length; ++index)
                if(this[$value][index][0] === key)
                    return true;

            return false;
        };

        _Map.prototype.set = function(key, value) {
            for(var index = 0; index < this[$value].length; ++index) {
                if(this[$value][index][0] === key) {
                    this[$value][index][1] = value;

                    return this;
                }
            }

            this[$value].push([key, value]);

            return this;
        };

        _Map.prototype.get = function(key) {
            for(var index = 0; index < this[$value].length; ++index)
                if(this[$value][index][0] === key)
                    return this[$value][index][1];
        };

        _Map.prototype.remove = function(key) {
            for(var index = 0; index < this[$value].length; ++index)
                if(this[$value][index][0] === key)
                    return this[$value].splice(index, 1);
        };

        return _Map;
    })();

    // ================================================================
    // Global constants
    // ================================================================

    var OPERATOR_NAMES = new _Map([
        // 18. Grouping

        // 17. Access & Call
        ['.',       'MEMBER_ACCESS']
        , ['?.',    'OPTIONAL_CHAIN']
        , ['#',     'PRIVATE_MEMBER_ACCESS']

        // 16.  new

        // 15.  Postfix Operators
        , ['++',    'INCREMENT']
        , ['--',    'DECREMENT']

        // 14.  Prefix Operators
        , ['!',     'LOGICAL_NOT']
        , ['~',     'BITWISE_NOT']

        // 13.  Exponentiation (R→L)
        , ['**',    'EXPONENT']

        // 12.  Multiplicatives (L→R)
        , ['*',     'MULTIPLY']
        , ['/',     'DIVISION']
        , ['%',     'MODULO']

        // 11.  Additives (L→R)
        , ['+',     'ADDITION']
        , ['-',     'SUBTRACT']

        // 10.  Bitwise Shifts (L→R)
        , ['<<',    'LEFT_SHIFT']
        , ['>>',    'RIGHT_SHIFT']
        , ['>>>',   'UNSIGNED_RIGHT_SHIFT']

        // 9.   Relationals (L→R)
        , ['<',     'LESS_THAN']
        , ['<=',    'LESS_THAN_OR_EQUAL']
        , ['>',     'GREATER_THAN']
        , ['>=',    'GREATER_THAN_OR_EQUAL']

        // 8.   Equalities (L→R)
        , ['==',    'EQUAL']
        , ['!=',    'INEQUAL']
        , ['===',   'STRICT_EQUAL']
        , ['!==',   'STRICT_INEQUAL']

        // 7.   Bitwise AND (L→R)
        , ['&',     'BITWISE_AND']

        // 6.   Bitwise XOR (L→R)
        , ['^',     'BITWISE_XOR']

        // 5.   Bitwise OR (L→R)
        , ['|',     'BITWISE_OR']

        // 4.   Logical AND (L→R)
        , ['&&',    'LOGICAL_AND']

        // 3.   Logical OR, Nullish Coalescing (L→R)
        , ['||',    'LOGICAL_OR']
        , ['??',    'NULLISH_COALESCE']

        // 2.   Assignments (R→L)
        , ['=',     'ASSIGN']
        // .=
        , ['~=',    'BITWISE_NOT_ASSIGN']
        , ['+=',    'ADDITION_ASSIGN']
        , ['-=',    'SUBTRACT_ASSIGN']
        , ['**=',   'EXPONENT_ASSIGN']
        , ['*=',    'MULTIPLY_ASSIGN']
        , ['/=',    'DIVIDE_ASSIGN']
        , ['%=',    'MODULO_ASSIGN']
        , ['<<=',   'LEFT_SHIFT_ASSIGN']
        , ['>>=',   'RIGHT_SHIFT_ASSIGN']
        , ['>>>=',  'UNSIGNED_RIGHT_SHIFT_ASSIGN']
        , ['&=',    'BITWISE_AND_ASSIGN']
        , ['^=',    'BITWISE_XOR_ASSIGN']
        , ['|=',    'BITWISE_OR_ASSIGN']
        , ['&&=',   'LOGICAL_AND_ASSIGN']
        , ['||=',   'LOGICAL_OR_ASSIGN']
        , ['??=',   'NULLISH_COALESCE_ASSIGN']

        , ['?',     'TERNARY_OPEN']
        , [':',     'TERNARY_CLOSE']

        , ['=>',    'ARROW']
        , ['...',   'SPREAD']

        // 1.   Comma (L→R)
        , [',',     'COMMA']
        , [';',     'SEMICOLON']

        // 0.   Unassigned
        , ['.=',    'MEMBER_ACCESS_ASSIGN']
        , ['@',     'AT']
    ]);

    var RESERVED_KEYWORDS = [
        'break', 'case', 'catch', 'class', 'const', 'continue'
        , 'debugger', 'default', 'delete', 'do', 'else', 'export'
        , 'extends', 'false', 'finally', 'for', 'function', 'if'
        , 'import', 'in', 'instanceof', 'new', 'null', 'return'
        , 'super', 'switch', 'this', 'throw', 'true', 'try'
        , 'typeof', 'var', 'void', 'while', 'with'
    ];

    RESERVED_KEYWORDS.strict_mode = [
        // Strict mode reserved words
        'let', 'using', 'static', 'yield', 'implements', 'interface'
        , 'package', 'private', 'protected', 'public', 'arguments', 'eval'
        , 'async'
    ];

    RESERVED_KEYWORDS.modules = [
        // Module-only reserved words
        'await', 'as', 'from'
    ];

    RESERVED_KEYWORDS.future = [
        // Future reserved words
        'enum'
    ];

    RESERVED_KEYWORDS.retroactive = [
        // Retroactive reserved words (may cause issues in older engines)
        'abstract', 'boolean', 'byte', 'char', 'double', 'double'
        , 'final', 'float', 'goto', 'int', 'long', 'native'
        , 'short', 'synchronized', 'throws', 'transient', 'volatile'
    ];

    RESERVED_KEYWORDS.has = function(word) {
        if(!!~RESERVED_KEYWORDS.indexOf(word))
            return true;

        var contexts = ['strict_mode', 'modules', 'future', 'retroactive'];

        for(var i = 0; i < contexts.length; ++i) {
            if(!!~RESERVED_KEYWORDS[contexts[i]].indexOf(word))
                return contexts[i];
        }

        return false;
    };

    // ================================================================
    // Required helpers
    // ================================================================
    Function.prototype.bind = baseline.defined(Function.prototype.bind)
        ? Function.prototype.bind
        : function(to/*:any*/) /*:function*/ {
            var self    = this
                , bound = [];

            for(var index = 1; index < arguments.length; ++index)
                bound.push(arguments[index]);

            return function() {
                var args = bound.slice();
                for(var index = 0; index < arguments.length; ++index)
                    args.push(arguments[index]);
                return self.apply(to, args);
            };
        };

    Object.assign = baseline.defined(Object.assign)
        ? Object.assign
        : function(target/*:object*/) /*:object*/ {
            for(var index = 1; index < arguments.length; ++index)
                for(var key in arguments[index])
                    target[key] = arguments[index][key];
            return target;
        };

    Object.create = baseline.defined(Object.create)
        ? Object.create
        : function(prototype/*:object*/, properties/*:object*/) /*:object*/ {
            function _() {}
            _.prototype = prototype;

            var result   = new _()
                , property;

            if(typeof properties == 'object' || properties instanceof Object)
                for(property in properties)
                    if(Object.prototype.hasOwnProperty.call(properties, property))
                        result[property] = properties[property].value;

            return result;
        };

    Object.keys = baseline.defined(Object.keys)
        ? Object.keys
        : function(object/*:object*/) /*:Array*/ {
            if(object && typeof object.Exists == 'unknown')
                return object.Keys().toArray();

            var keys = [];
            for(var key in object)
                keys.push(key);
            return keys;
        };

    Object.defineProperty = baseline.defined(Object.defineProperty)
        ? Object.defineProperty
        : function(target, property, descriptor) {
            var configurable = descriptor.configurable || false;
            var enumerable = descriptor.enumerable || true;
            var writable = descriptor.writable || false;

            var value = descriptor.value;

            var getter = descriptor.get;
            var setter = descriptor.set;

            if((baseline.defined(value) || writable) && (baseline.defined(getter) || baseline.defined(setter)))
                throw new Error('Invalid property descriptor. Cannot both specify accessors and a value or writable attribute');

            if(baseline.defined(getter))
                target.__defineGetter__ && target.__defineGetter__(property, getter);
            if(baseline.defined(setter))
                target.__defineSetter__ && target.__defineSetter__(property, setter);

            if(baseline.defined(value))
                target[property] = value;

            return target;
        };

    Object.defineProperties = baseline.defined(Object.defineProperties)
        ? Object.defineProperties
        : function(target, descriptors) {
            for(var key in descriptors)
                Object.defineProperty(target, key, descriptors[key]);

            return target;
        };

    Array.from = baseline.defined(Array.from)
        ? Array.from
        : function(iterable/*:any*/, map/*:function*/, self/*:any*/) /*:Array*/ {
            var results = []
                , $value = '[[PrimitiveValue]]'
                , $inter = '[[IntermediateValue]]';

            self = baseline.coalesce(self, null);
            map  = baseline.coalesce(map, function(value) { return value });

            if($inter in iterable) {
                if(iterable.constructor === GeneratorFunction) {
                    var empty = { EmptyObject: {} }
                        , array = []
                        , value = { done: false, value: empty };

                    do {
                        value = iterable.next();
                        if(value.value !== empty)
                            array.push(value.value);
                    } while(value.done === false);

                    return array;
                }

                return Array.from(iterable[$inter], map, self);
            } else if($value in iterable) {
                if(iterable.constructor === Iterator)
                    return iterable.toArray();
                return Array.from(iterable[$value], map, self);
            } else if(Array.isArray(iterable)) {
                return Array.prototype.slice.apply(iterable);
            } else if(typeof iterable.Item == 'unknown') {
                return Array.enumerate(iterable, map, self);
            } else if(typeof iterable.toArray == 'function') {
                return Array.from(iterable.toArray(), map, self);
            } else if(typeof iterable.next == 'function') {
                var result;
                while(true) {
                    result = iterable.next();
                    if(result.done)
                        break;
                    results.push(map.call(self, result.value, results.length));
                }
            } else if(typeof iterable.at == 'function') {
                for(var index = 0; index < iterable.length; ++index)
                    results.push(map.call(self, iterable.at(index), index));
            } else {
                for(var index = 0; index < iterable.length; ++index)
                    results.push(map.call(self, iterable[index], index));
            }

            return results;
        };

    Array.enumerate = baseline.defined(Array.enumerate)
        ? Array.enumerate
        : function(enumerable/*:any*/, map/*:function*/, self/*:any*/) /*:Array*/ {
            var results = [];

            self = baseline.coalesce(self, null);
            map  = baseline.coalesce(map, function(value) { return value });

            for(var e = new Enumerator(enumerable), index = 0; !e.atEnd(); ++index, e.moveNext())
                results.push(map.call(self, e.item(), index));

            delete e;
            e = null;

            return results;
        };

    Array.isArray = baseline.defined(Array.isArray)
        ? Array.isArray
        : function(object/*:any*/) /*:boolean*/ {
            return (false
                || object instanceof Array
                || (object && object.constructor === Array)
                || (true
                    && baseline.defined(object)
                    && baseline.defined(object.length)
                    && baseline.defined(object.constructor)
                    && (typeof object == 'object' || object instanceof Object)
                    && baseline.nullish.literal(object[object.length])
                )
            );
        };

    Array.prototype.at = baseline.defined(Array.prototype.at)
        ? Array.prototype.at
        : function(index/*:number*/) /*:any*/ {
            var asArray = Array.from(this);
            return asArray[index < 0? asArray.length + index: index];
        };

    Array.prototype.concat = baseline.defined(Array.prototype.concat)
        ? Array.prototype.concat
        : function() {
            var asArray = Array.from(this);

            for(var index = 0; index < arguments.length; ++index) {
                var value = arguments[index];

                if(Array.isArray(value))
                    for(var i = 0; i < value.length; ++i)
                        asArray.push(value[i]);
                else
                    asArray.push(value);
            }

            return asArray;
        };

    Array.prototype.indexOf = baseline.defined(Array.prototype.indexOf)
        ? Array.prototype.indexOf
        : function(element/*:any*/) /*:number*/ {
            for(var index = 0; index < this.length; ++index)
                if(this[index] === element)
                    return index;
            return -1;
        };

    Array.prototype.filter = baseline.defined(Array.prototype.filter)
        ? Array.prototype.filter
        : function(comparator/*:function*/, self/*:any*/) /*:Array*/ {
            var asArray = Array.from(this)
                , results = [];

            self = baseline.coalesce(self, null);

            for(var index = 0, value; index < asArray.length; ++index)
                if(comparator.call(self, value = asArray[index], index, asArray))
                    results.push(value);

            return results;
        };

    Array.prototype.forEach = baseline.defined(Array.prototype.forEach)
        ? Array.prototype.forEach
        : function(callback/*:function*/, self/*:any*/) /*:void*/ {
            Array.from(this).map(callback, self);
        };

    Array.prototype.map = baseline.defined(Array.prototype.map)
        ? Array.prototype.map
        : function(callback/*:function*/, self/*:any*/) /*:Array*/ {
            var asArray = Array.from(this)
                , results = [];

            self = baseline.coalesce(self, null);

            for(var index = 0; index < asArray.length; ++index)
                results.push(callback.call(self, asArray[index], index, asArray));

            return results;
        };

    Array.prototype.slice = baseline.defined(Array.prototype.slice)
        ? Array.prototype.slice
        : function(from, to) {
            var asArray = Array.from(this);
            var output = []
                , length = asArray.length | 0;

            if(from >= length)
                return [];
            if((from | 0) < -length)
                from = 0;
            if(from < 0)
                from += length;

            if(to >= length)
                to = length;
            if((to | 0) < -length)
                to = 0;
            if(to < 0)
                to += length;

            if(to < from)
                return [];

            for(; from < to; ++from)
                output.push(asArray[from]);

            return output;
        };

    Array.prototype.find = baseline.defined(Array.prototype.find)
        ? Array.prototype.find
        : function(query, self) {
            var asArray = Array.from(this);

            self = baseline.coalesce(self, null);

            for(var index = 0, value; index < asArray.length; ++index)
                if(query.call(self, value = asArray[index], index, asArray))
                    return value;
        };

    Array.prototype.findIndex = baseline.defined(Array.prototype.findIndex)
        ? Array.prototype.findIndex
        : function(query, self) {
            var asArray = Array.from(this);

            self = baseline.coalesce(self, null);

            for(var index = 0; index < asArray.length; ++index)
                if(query.call(self, asArray[index], index, asArray))
                    return index;

            return -1;
        };

    Array.prototype.unshift = baseline.defined(Array.prototype.unshift)
        ? Array.prototype.unshift
        : function() {
            var asArray = Array.from(this);

            asArray.splice.apply(asArray, [0, 0, arguments].flat());

            return asArray.length;
        };

    Number.isNaN = baseline.defined(Number.isNaN)
        ? Number.isNaN
        : function(value/*:any*/) /*:boolean*/ {
            return value !== value;
        };

    String.prototype.at = baseline.defined(String.prototype.at)
        ? String.prototype.at
        : function(index/*:number*/) /*:string*/ {
            return this.charAt(index < 0? this.length + index: index);
        };

    String.prototype.indexOf = baseline.defined(String.prototype.indexOf)
        ? String.prototype.indexOf
        : function(value) {
            for(var index = 0; index < this.length; ++index)
                if(this.charAt(index) === value)
                    return index;

            return -1;
        };

    String.prototype.concat = baseline.defined(String.prototype.concat)
        ? String.prototype.concat
        : function() {
            var results = new String(this);

            for(var index = 0; index < arguments.length; ++index)
                results += new String(arguments[index]);

            return results;
        };

    String.prototype.slice = baseline.defined(String.prototype.slice)
        ? String.prototype.slice
        : function(from, to) {
            var length = this.length;
            from = from >> 0;
            to = ((to !== void null && to !== null)? to >> 0: length);

            if(from < 0)
                from = Math.max(length + from, 0);

            if(to < 0)
                to = Math.max(length + to, 0);

            var string = [];
            for(var i = from; i < to && i < length; ++i)
                string.push(this.charAt(i));

            return string.join('');
        };

    String.prototype.trim = baseline.defined(String.prototype.trim)
        ? String.prototype.trim
        : function() {
            return this.replace(/^\s+|\s+$/g, '');
        };

    // ================================================================
    // global.*
    // ================================================================

    global.baseline = baseline;
    global.imports = baseline.defined(global.imports)
        ? global.imports
        : function imports(moduleName, options) {
            // ---- path resolution ------------------------------------------------
            // 1) Add .js if no file extension is present
            // 2) Swap forward-slashes for backslashes (WSH / FSO convention)
            // 3) Resolve to an absolute path relative to CWD via FSO
            var importPath = /\.[^\\\/\.]+$/.test(moduleName)
                ? moduleName
                : moduleName + '.js';

            importPath = importPath.replace(/\//g, '\\');

            var fso = imports._fso !== void null && imports._fso !== null
                ? imports._fso
                : (imports._fso = new ActiveXObject('Scripting.FileSystemObject'));

            // Resolve relative to the directory of the calling script so that
            // "./utils" works predictably regardless of the process CWD.
            var baseDir = fso.GetParentFolderName(WScript.ScriptFullName);
            if (!/^[A-Za-z]:[\\\/]|^[\\\/]{2}/.test(importPath))
                importPath = fso.BuildPath(baseDir, importPath);

            importPath = fso.GetAbsolutePathName(importPath);

            // ---- cache / load ---------------------------------------------------
            var importObject = {};

            try {
                if (moduleName in imports) {
                    importObject = imports[moduleName];
                } else {
                    // Reserve slot immediately so circular imports get the
                    // (partially populated) object rather than triggering re-entry
                    imports[moduleName] = importObject;

                    if (!fso.FileExists(importPath))
                        throw new Error('File not found: ' + importPath);

                    var stream = fso.OpenTextFile(importPath, 1, false);
                    var source = stream.ReadAll();
                    stream.Close();

                    source = baseline(source);
                    source = [
                        '/* import "' + importPath + '" */'
                        , '(function(global) {'
                        , source
                        , '})(imports["' + moduleName + '"])'
                    ].join('\n');

                    try {
                        eval(source);
                    } catch (evalError) {
                        // Module body threw — importObject may be partially populated;
                        // leave the cache entry as-is so callers get whatever exported.
                    }
                }

                // ---- options / with-clause (reserved for future use) ------------
                if (options !== void null && options !== null) {
                    // import ... with options
                } else {
                    // import ...
                }

                // ---- return default or namespace --------------------------------
                return importObject.__esModule
                    ? importObject.initial
                    : importObject;

            } catch (error) {
                throw new Error(
                    "Failed to import module '" + moduleName + "': "
                    + (error.description || error.message || String(error))
                );
            }
        };

    global.atob = baseline.defined(global.atob)
        ? global.atob
        : function atob(string) {
            string = String(string).replace(/[\t\n\f\r ]+/g, "");

            if(!/^(?:[A-Z\d+\/\=]{4})*?(?:[A-Z\d+\/]{2}(?:==)?|[A-Z\d+\/]{3}=?)?$/i.test(string))
                throw new TypeError("Failed to execute 'atob' on 'Window': The string to be decoded is not correctly encoded.");

            string += "==".slice(2 - (string.length & 3));

            var bm, r1, r2,
                i = 0, R = "",
                k = string;

            for(; i < string.length;) {
                bm = k.indexOf(string.charAt(i++)) << 18
                    | k.indexOf(string.charAt(i++)) << 12
                    | (r1 = k.indexOf(string.charAt(i++))) << 6
                    | (r2 = k.indexOf(string.charAt(i++)))

                R += r1 == 64?
                    String.fromCharCode(bm >> 16 & 255):
                r2 == 64?
                    String.fromCharCode(bm >> 16 & 255, bm >> 8 & 255):
                String.fromCharCode(bm >> 16 & 255, bm >> 8 & 255, bm & 255);
            }

            return R.replace(/\0+$/, '');
        };

    global.btoa = baseline.defined(global.btoa)
        ? global.btoa
        : function btoa(string) {
            string = String(string);

            var bm, a, b, c,
                R = "", i = 0,
                r = string.length % 3,
                k = string;

            for(; i < string.length;) {
                if(false
                    || (a = string.charCodeAt(i++)) > 255
                    || (b = string.charCodeAt(i++)) > 255
                    || (c = string.charCodeAt(i++)) > 255
                ) throw new TypeError("Failed to execute 'btoa' on 'Window': The string to be encoded contains characters outside of the Latin1 range.");

                bm = (a << 16) | (b << 8) | c;
                R += k.charAt(bm >> 18 & 63)
                    + k.charAt(bm >> 12 & 63)
                    + k.charAt(bm >> 6 & 63)
                    + k.charAt(bm & 63);
            }

            return R;
        };

    global.yield = baseline.defined(global.yield)
        ? global.yield
        : function(value/*:any*/) /*:any*/ {
            var self = yield.to.length < 1? null: yield.to.at(-1);

            if(false
                || self == null
            ) return value;

            if(false
                || typeof self.yield == 'function'
                || self.yield instanceof Function
            ) return self.yield.apply(self, [value]);

            return value;
        };

    global.yield.to = baseline.defined(yield.to)
        ? global.yield.to
        : [];

    global.yield.all = function(iterable/*:any*/) /*:any*/ {
        var self = yield.to.length < 1? null: yield.to.at(-1);

        // No active generator — nothing to push into
        if(false
            || self == null
            || !(typeof self.yield == 'function' || self.yield instanceof Function)
        ) return iterable;

        // Obtain an iterator from the operand
        var iter;
        try {
            iter = (false
                || iterable == null
                || typeof iterable[Symbol.iterator] != 'function'
            )
                ? iterable
                : iterable[Symbol.iterator]();
        } catch(e) {
            return yield.apply(self, [iterable]);
        }

        // If it's not actually an iterator, treat as a plain yield
        if(false
            || iter == null
            || typeof iter.next != 'function'
        ) return yield.apply(self, [iterable]);

        // Walk the iterator, forwarding each value; capture the return value
        var result
            , finalValue = void null;
        while(true) {
            try { result = iter.next(); }
            catch(e) { break; }

            if(result.done) {
                finalValue = result.value;
                break;
            }

            self.yield(result.value);
        }

        return finalValue;
    };

    global.Iterator = baseline.defined(global.Iterator)
        ? global.Iterator
        : (function() {
            var $value = '[[PrimitiveValue]]';
            var $inter = '[[IntermediateValue]]';

            function Iterator() {
                this[$value] = new Array;
                return this;
            }

            Iterator.name = 'Iterator';
            Iterator[Symbol.toStringTag] = 'of';

            Iterator.from = function(object/*:any*/) /*:Iterator*/ {
                var it = new Iterator;
                it[$value] = Array.from(object);
                return it;
            };

            // Active array: prefer $inter (chained working set) over $value (source)
            function active(self) {
                return (($inter in self)? self[$inter]: self[$value]);
            }

            Iterator.prototype.drop = function(limit/*:number*/) /*:Iterator*/ {
                limit = parseInt(limit);

                if(false
                    || Number.isNaN(limit)
                    || limit < 0
                ) throw new RangeError('Iterator.prototype.drop: limit must be a non-negative integer');

                active(this).splice(0, limit);

                return this;
            };

            Iterator.prototype.every = function(callback/*:function*/) /*:boolean*/ {
                var values = active(this);

                for(var index = 0, length = values.length; index < length; ++index)
                    if(!callback(values[index], index))
                        return false;

                return true;
            };

            Iterator.prototype.filter = function(callback/*:function*/) /*:Iterator*/ {
                var values = active(this)
                    , kept = [];

                for(var index = 0, length = values.length; index < length; ++index)
                    if(callback(values[index], index))
                        kept.push(values[index]);

                values.splice(0, values.length);

                for(var k = 0; k < kept.length; ++k)
                    values.push(kept[k]);

                return this;
            };

            Iterator.prototype.find = function(callback/*:function*/) /*:any*/ {
                var values = active(this);

                for(var index = 0, length = values.length, value; index < length; ++index)
                    if(callback(value = values[index], index))
                        return value;

                return void null;
            };

            Iterator.prototype.forEach = function(callback/*:function*/) /*:void*/ {
                var values = active(this);

                for(var index = 0, length = values.length; index < length; ++index)
                    callback(values[index], index);
            };

            Iterator.prototype.map = function(callback/*:function*/) /*:Iterator*/ {
                var values = active(this);

                for(var index = 0, length = values.length; index < length; ++index)
                    values.splice(index, 1, callback(values[index], index));

                return this;
            };

            Iterator.prototype.reduce = function(reducer/*:function*/, initial/*:any*/) /*:any*/ {
                var values = active(this)
                    , accumulator = initial;

                for(var index = 0, length = values.length; index < length; ++index)
                    accumulator = reducer(accumulator, values[index], index);

                return accumulator;
            };

            Iterator.prototype.some = function(callback/*:function*/) /*:boolean*/ {
                var values = active(this);

                for(var index = 0, length = values.length; index < length; ++index)
                    if(callback(values[index], index))
                        return true;

                return false;
            };

            Iterator.prototype.take = function(limit/*:number*/) /*:Iterator*/ {
                limit = parseInt(limit);

                if(false
                    || Number.isNaN(limit)
                    || limit < 0
                ) throw new RangeError('Iterator.prototype.take: limit must be a non-negative integer');

                var values = active(this);
                values.splice(limit, values.length - limit);

                return this;
            };

            Iterator.prototype.toArray = function() /*:Array*/ {
                return active(this);
            };

            return Iterator;
        })();

    global.GeneratorFunction = baseline.defined(global.GeneratorFunction)
        ? global.GeneratorFunction
        : (function() {
            var $state = '[[GeneratorState]]';

            // Sentinel pushed after the callback completes; marks the logical end of the
            // yield sequence. Lets next() distinguish "last real value" from "exhausted",
            // matching the spec: the final yield has done:false, the post-body
            // next() call has done:true and value:undefined.
            var DONE = {};

            function makeInstance(callback/*:function*/, args/*:Array*/) /*:object*/ {
                var queue = [];

                var instance = {
                    '[[GeneratorState]]': GeneratorFunction.OPEN
                    , constructor: GeneratorFunction

                    , yield: function(value/*:any*/) /*:any*/ {
                        queue.push(value);
                        return value;
                    }

                    , next: function() /*:{value:any, done:boolean}*/ {
                        if(queue.length < 1 || queue[0] === DONE) {
                            instance[$state] = GeneratorFunction.CLOSED;
                            return { value: void null, done: true };
                        }

                        return { value: queue.shift(), done: false };
                    }

                    , returns: function(value/*:any*/) /*:{ value:any, done:boolean }*/ {
                        if(value === void null)
                            value = (queue.length > 0 && queue[0] !== DONE)? queue.shift(): void null;

                        queue.splice(0, queue.length);
                        instance[$state] = GeneratorFunction.CLOSED;

                        return { value: value, done: true };
                    }

                    , throws: function(error/*:any*/) /*:{ value:any, done:boolean }*/ {
                        var item = (queue.length > 0 && queue[0] !== DONE)? queue.shift(): void null
                            , done = queue.length < 1 || queue[0] === DONE;

                        if(false
                            || typeof instance.catches == 'function'
                            || instance.catches instanceof Function
                        )
                            try { instance.catches(error); } catch(e) { /* propagated to .catches */ }

                        if(done) instance[$state] = GeneratorFunction.CLOSED;

                        return { value: item, done: done };
                    }
                };

                instance[Symbol.iterator] = function() { return instance; };

                // Eagerly run the callback, collecting yield() calls into the queue,
                // then push DONE so next() can identify the true end of the sequence.
                yield.to.push(instance);
                callback.apply(instance, args);
                yield.to.pop();
                queue.push(DONE);

                return instance;
            }

            function GeneratorFunction(callback/*:function*/) /*:function*/ {
                function factory() {
                    return makeInstance(callback, Array.from(arguments));
                }

                factory.constructor = GeneratorFunction;
                return factory;
            }

            GeneratorFunction.OPEN   = 'suspended';
            GeneratorFunction.CLOSED = 'closed';

            GeneratorFunction.name = 'GeneratorFunction';
            GeneratorFunction[Symbol.toStringTag] = 'Function*';

            return GeneratorFunction;
        })();

    global.setTimeout = baseline.defined(global.setTimeout)
        ? global.setTimeout
        : function(callback/*:function*/, delay/*:?number<integer>*/) /*:number<integer>*/ {
            var id = ++this[globalTimerId];
            var args = Array.from(arguments).slice(2);

            global[globalTimers].push({
                id: id
                , callback: callback
                , arguments: args
                , self: this
                , time: Date.now() + (delay | 0)
                , interval: 0
            });

            return id;
        };

    global.clearTimeout = baseline.defined(global.clearTimeout)
        ? global.clearTimeout
        : function(id/*:?number<integer>*/) /*:void*/ {
            for(var index = 0, TIMERS = global[globalTimers]; index < TIMERS.length; ++index)
                if(TIMERS[index].id === id)
                    return void TIMERS.splice(index--, 1);
        };

    global.setInterval = baseline.defined(global.setInterval)
        ? global.setInterval
        : function(callback/*:function*/, delay/*:?number<integer>*/) /*:number<integer>*/ {
            var id = ++global[globalTimerId];
            var args = Array.from(arguments).slice(2);

            global[globalTimers].push({
                id: id
                , callback: callback
                , arguments: args
                , self: this
                , time: Date.now() + (delay | 0)
                , interval: delay | 0
            });

            return id;
        };

    global.clearInterval = baseline.defined(global.clearInterval)
        ? global.clearInterval
        : function(id/*:?number<integer>*/) /*:void*/ {
            for(var index = 0, TIMERS = global[globalTimers]; index < TIMERS.length; ++index)
                if(TIMERS[index].id === id)
                    return void TIMERS.splice(index--, 1);
        };

})(this);
