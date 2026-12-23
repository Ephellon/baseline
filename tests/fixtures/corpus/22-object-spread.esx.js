// Corpus §22: object spread.
const osA = { x: 1, y: 2 };
const osB = { y: 99, z: 3 };

log({ ...osA, ...osB }, { ...osA, extra: true }, { prefix: 0, ...osA });

function mergeDefaults(opts) {
    return { timeout: 5000, retries: 3, ...opts };
}

log(mergeDefaults({ retries: 5 }));

// null and undefined spread to nothing; a string spreads its characters.
log({ ...null, ...undefined, ..."ab" });
