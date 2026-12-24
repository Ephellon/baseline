// baseline's radix literals (GRAMMAR.md §5.3): base-36 integers, base-36 BigInts, and
// fractions in a literal's own radix. 25-radix-literals.ref.js is the reference.
log(0_baseline, 0_ba_se, 0_Z, 0_10);
log(String(0_base_n), typeof 0_base_n);
log(0x1.8, 0o0.4, 0b0.1, 0_z.i);
