// base64-hex.ref.js
// The expected lines of base64-hex.esx.js, which Node 24 cannot run. They were
// worked out from the proposal's spec (tc39.es/proposal-arraybuffer-base64, the
// Stage 4 draft of 2025-10-28): FromBase64, FromHex, the lastChunkHandling
// branches, the early stop before a chunk that would not fit, and the bytes
// setFromBase64 / setFromHex write before they throw. The plain encodings agree
// with Node's Buffer, except that base64url keeps its padding unless
// omitPadding is set, where Buffer never pads.

log("48656c6c6f20776f726c64", "48656c6c6f", "fbff", "", true);
log("\"QQ\"", "41", "SyntaxError", "");
log("\"QQ==\"", "41", "41", "41");
log("\"QR==\"", "41", "SyntaxError", "41");
log("\"QQ=\"", "SyntaxError", "SyntaxError", "");
log("\"Q\"", "SyntaxError", "SyntaxError", "");
log("\"QQ==QQ\"", "SyntaxError", "SyntaxError", "SyntaxError");
log("\"=\"", "SyntaxError", "SyntaxError", "SyntaxError");
log("\"QQ==\\n \"", "41", "41", "41");
log("\"QUJD\"", "414243", "414243", "414243");
log("\"QU@D\"", "SyntaxError", "SyntaxError", "SyntaxError");
log("\"+/8=\"", "fbff", "fbff", "fbff");
log("\"QQ=\\t=\"", "41", "41", "41");
log("SyntaxError", "SyntaxError");
log("+/8AAQ==", "-_8AAQ==", "+/8AAQ", "+/8A", "-_8", "", "fbff0001", "");
log("00ffaa", "SyntaxError", "SyntaxError", "");
log("{\"read\":4,\"written\":3}", "01020300", "{\"read\":9,\"written\":4}", "{\"read\":0,\"written\":0}");
log("{\"read\":6,\"written\":3}", "{\"read\":2,\"written\":1}");
log("SyntaxError", "0102030000", "SyntaxError", "01020000");
log("TypeError,TypeError,TypeError,TypeError,TypeError,TypeError,TypeError,TypeError,TypeError,TypeError", 1, 1, 0, 1, "undefined");
