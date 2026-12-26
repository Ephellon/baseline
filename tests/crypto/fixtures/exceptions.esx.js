// DOMException (Web IDL §4.4): its defaults, attributes, codes and constants.

const plain = new DOMException();

console.log('defaults:', JSON.stringify(plain.name), JSON.stringify(plain.message), plain.code);

const found = new DOMException('Nothing here', 'NotFoundError');

console.log('given:', found.name, '/', found.message, '/', found.code, '/', String(found));
console.log('an Error:', found instanceof Error, found instanceof DOMException, Object.getPrototypeOf(DOMException.prototype) === Error.prototype);
console.log('class string:', Object.prototype.toString.call(found));
console.log('own name or message:', Object.hasOwn(found, 'name'), Object.hasOwn(found, 'message'));

// A name the table gives no code has code 0; the name is kept as given.
for(const name of ['InvalidCharacterError', 'TypeMismatchError', 'QuotaExceededError', 'SyntaxError', 'DataError', 'OperationError', 'Error', 'Whatever'])
    console.log(name, new DOMException('', name).code);

// Arguments become strings.
const converted = new DOMException(42, null);

console.log('converted:', JSON.stringify(converted.message), JSON.stringify(converted.name));

// The constants, on the interface object and its prototype.
for(const name of ['INDEX_SIZE_ERR', 'DOMSTRING_SIZE_ERR', 'INVALID_CHARACTER_ERR', 'NO_DATA_ALLOWED_ERR', 'VALIDATION_ERR', 'TYPE_MISMATCH_ERR', 'QUOTA_EXCEEDED_ERR', 'DATA_CLONE_ERR'])
    console.log(name, DOMException[name], found[name]);

const constant = Object.getOwnPropertyDescriptor(DOMException, 'INDEX_SIZE_ERR');

console.log('a constant:', constant.writable, constant.enumerable, constant.configurable);

const attribute = Object.getOwnPropertyDescriptor(DOMException.prototype, 'name');

console.log('an attribute:', typeof attribute.get, attribute.set, attribute.enumerable, attribute.configurable);

// The attributes check what they are read from.
try {
    attribute.get.call({});
    console.log('read from a plain object: no error');
} catch(error) {
    console.log('read from a plain object:', error.name);
}

// The constructor needs new.
try {
    DOMException('x');
    console.log('called without new: no error');
} catch(error) {
    console.log('called without new:', error.name);
}

console.log('length:', DOMException.length, DOMException.name);
