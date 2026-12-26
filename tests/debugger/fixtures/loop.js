// A long loop for tests/debugger, to pause while it runs.
let n = 0;
for(let i = 0; i < 20000; ++i)
    n += i % 7;
n;
