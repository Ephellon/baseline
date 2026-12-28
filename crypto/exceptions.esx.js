// exceptions.esx.js
// The DOMException interface of the WHATWG Web IDL Living Standard
// (https://webidl.spec.whatwg.org/, Last Updated 21 December 2026), with its derived
// interface QuotaExceededError (§2.8.3), for Windows Script Host. Importing this
// module installs each on the global object when the host has none.
//
// A DOMException's name, message and code are read-only attributes of its prototype,
// as Web IDL's attributes are, so an exception has no own name or message. Its code
// is the legacy code the error names table (§2.8.1) gives its name, or 0. Its
// prototype's prototype is Error.prototype, and Error's own constructor makes it, so
// it is an Error to instanceof and to Error.prototype.toString.

// The error names table (§2.8.1): each name that has a legacy code, by that code.
const LEGACY_CODES = {
    IndexSizeError:               1
    , HierarchyRequestError:      3
    , WrongDocumentError:         4
    , InvalidCharacterError:      5
    , NoModificationAllowedError: 7
    , NotFoundError:              8
    , NotSupportedError:          9
    , InUseAttributeError:        10
    , InvalidStateError:          11
    , SyntaxError:                12
    , InvalidModificationError:   13
    , NamespaceError:             14
    , InvalidAccessError:         15
    , TypeMismatchError:          17
    , SecurityError:              18
    , NetworkError:               19
    , AbortError:                 20
    , URLMismatchError:           21
    , QuotaExceededError:         22
    , TimeoutError:               23
    , InvalidNodeTypeError:       24
    , DataCloneError:             25
};

// DOMException's constants, on the interface object and its prototype. 2, 6 and 16
// name no error any more, but stay constants.
const CONSTANTS = {
    INDEX_SIZE_ERR:                1
    , DOMSTRING_SIZE_ERR:          2
    , HIERARCHY_REQUEST_ERR:       3
    , WRONG_DOCUMENT_ERR:          4
    , INVALID_CHARACTER_ERR:       5
    , NO_DATA_ALLOWED_ERR:         6
    , NO_MODIFICATION_ALLOWED_ERR: 7
    , NOT_FOUND_ERR:               8
    , NOT_SUPPORTED_ERR:           9
    , INUSE_ATTRIBUTE_ERR:         10
    , INVALID_STATE_ERR:           11
    , SYNTAX_ERR:                  12
    , INVALID_MODIFICATION_ERR:    13
    , NAMESPACE_ERR:               14
    , INVALID_ACCESS_ERR:          15
    , VALIDATION_ERR:              16
    , TYPE_MISMATCH_ERR:           17
    , SECURITY_ERR:                18
    , NETWORK_ERR:                 19
    , ABORT_ERR:                   20
    , URL_MISMATCH_ERR:            21
    , QUOTA_EXCEEDED_ERR:          22
    , TIMEOUT_ERR:                 23
    , INVALID_NODE_TYPE_ERR:       24
    , DATA_CLONE_ERR:              25
};

// Each exception's internal slots: { name, message }, and { quota, requested } for a
// QuotaExceededError.
const EXCEPTIONS = new WeakMap();
const QUOTAS     = new WeakMap();

/**
 * An object's internal slots, or a TypeError when it is not one of the class's
 * objects (Web IDL's brand check).
 *
 * @param {WeakMap} table   - the class's slots
 * @param {*} object        - the `this` of the call
 * @param {string} where    - the attribute, for the message
 * @returns {object}
 */
function slotsOf(table /*:WeakMap*/, object /*:any*/, where /*:string*/) /*:object*/ {
    const slots = object !== null && typeof object === 'object' ? table.get(object) : void null;

    if(slots === void null)
        throw new TypeError(where + ": Illegal invocation");

    return slots;
}

/**
 * Web IDL's DOMString conversion: ToString, which refuses a Symbol.
 *
 * @param {*} value
 * @returns {string}
 */
export function domString(value /*:any*/) /*:string*/ {
    if(typeof value === 'symbol')
        throw new TypeError("Cannot convert a Symbol value to a string");

    return String(value);
}

/**
 * Web IDL's double conversion: a finite number.
 *
 * @param {*} value
 * @param {string} where - the member, for the message
 * @returns {number}
 */
function finiteDouble(value /*:any*/, where /*:string*/) /*:number*/ {
    const number = Number(value);

    if(!Number.isFinite(number))
        throw new TypeError(where + " is not a finite floating-point value");

    return number;
}

/**
 * Makes an interface's attributes and constants look as Web IDL defines them:
 * attributes enumerable on the prototype, constants read-only and enumerable on both
 * the interface object and the prototype, and the prototype's class string.
 *
 * @param {function} type
 * @param {string[]} attributes
 * @param {object} constants
 */
function shapeInterface(type /*:function*/, attributes /*:string[]*/, constants /*:object*/) /*:void*/ {
    attributing: for(const name of attributes)
        Object.defineProperty(type.prototype, name, { enumerable: true });

    defining: for(const name of Object.keys(constants)) {
        const constant = { value: constants[name], writable: false, enumerable: true, configurable: false };

        Object.defineProperty(type, name, constant);
        Object.defineProperty(type.prototype, name, constant);
    } // :defining

    Object.defineProperty(type.prototype, Symbol.toStringTag, { value: type.name, writable: false, enumerable: false, configurable: true });
}

/**
 * DOMException (§4.4): an exception with a name from the error names table.
 */
export class DOMException extends Error {
    /**
     * @param {*} message  - what went wrong; "" when undefined
     * @param {*} name     - one of the error names table's names; "Error" when undefined
     */
    constructor(message /*:any*/ = '', name /*:any*/ = 'Error') {
        super();
        EXCEPTIONS.set(this, { name: domString(name), message: domString(message) });
    }

    get name() /*:string*/ {
        return slotsOf(EXCEPTIONS, this, "DOMException.name").name;
    }

    get message() /*:string*/ {
        return slotsOf(EXCEPTIONS, this, "DOMException.message").message;
    }

    get code() /*:number*/ {
        const name = slotsOf(EXCEPTIONS, this, "DOMException.code").name;

        return Object.hasOwn(LEGACY_CODES, name) ? LEGACY_CODES[name] : 0;
    }
}

shapeInterface(DOMException, ['name', 'message', 'code'], CONSTANTS);

/**
 * QuotaExceededError (§2.8.3): a DOMException for an operation that asked for more
 * than its quota, with both amounts when the thrower knows them.
 */
export class QuotaExceededError extends DOMException {
    /**
     * @param {*} message  - what went wrong; "" when undefined
     * @param {*} options  - a QuotaExceededErrorOptions dictionary: { quota, requested }
     */
    constructor(message /*:any*/ = '', options /*:any*/ = void null) {
        super(message, 'QuotaExceededError');

        if(true
            && options !== void null
            && options !== null
            && typeof options !== 'object'
            && typeof options !== 'function'
        )
            throw new TypeError("QuotaExceededError: the options are not an object");

        const given     = options ?? {}
            , quota     = given.quota === void null ? null : finiteDouble(given.quota, "QuotaExceededError: quota")
            , requested = given.requested === void null ? null : finiteDouble(given.requested, "QuotaExceededError: requested");

        if(quota !== null && quota < 0)
            throw new RangeError("QuotaExceededError: quota is less than 0");

        if(requested !== null && requested < 0)
            throw new RangeError("QuotaExceededError: requested is less than 0");

        if(true
            && quota !== null
            && requested !== null
            && requested < quota
        )
            throw new RangeError("QuotaExceededError: requested is less than quota");

        QUOTAS.set(this, { quota, requested });
    }

    get quota() /*:?number*/ {
        return slotsOf(QUOTAS, this, "QuotaExceededError.quota").quota;
    }

    get requested() /*:?number*/ {
        return slotsOf(QUOTAS, this, "QuotaExceededError.requested").requested;
    }
}

shapeInterface(QuotaExceededError, ['quota', 'requested'], {});

// Installed where the host has none of its own.
const INSTALLED = { DOMException, QuotaExceededError };

install: for(const name of Object.keys(INSTALLED))
    if(typeof globalThis[name] !== 'function')
        Object.defineProperty(globalThis, name, { value: INSTALLED[name], writable: true, enumerable: false, configurable: true });
