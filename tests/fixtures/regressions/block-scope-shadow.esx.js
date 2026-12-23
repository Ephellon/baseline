// An inner `let` shadows the outer one only inside its block.
// The Nov 26 build turned both into one `var x`, so the outer x read 2.
let x = 1;

{
    let x = 2;

    log(x);
}

log(x);

if(true) {
    const x = 3;

    log(x);
}

log(x);
