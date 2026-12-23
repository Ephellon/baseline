// Corpus §5: let / const.
let lx = 1;
const y = 2;
let lz;

const PI    = 3.14159265358979;
const EULER = 2.71828182845905;

log(lx, y, lz, PI > EULER);

if(PI > EULER) {
    let blockLet   = "inner";
    const blockCon = "also inner";

    log(blockLet, blockCon);
}

log(typeof blockLet, typeof blockCon);
