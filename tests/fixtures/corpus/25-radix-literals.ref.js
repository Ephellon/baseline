// Reference for 25-radix-literals.esx.js in standard JS.
// z = 35 and i = 18 in base 36, so 0_z.i is 35 + 18/36.
log(parseInt("baseline", 36), parseInt("base", 36), 35, 36);
log(String(BigInt(parseInt("base", 36))), "bigint");
log(1.5, 0.5, 0.5, 35.5);
