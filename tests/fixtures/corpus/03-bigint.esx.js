// Corpus §3: BigInt literals. Values are logged through String() (tests/README.md).
log(String(42n), String(0xDEADn), String(0b1010n), String(0o17n));
log(String(123456789012345678901234567890n));
log(typeof 42n);
log("42n");
log(String(BigInt("123")), String(BigInt(7).toString(2)));
