// streams.esx.js
// ReadableStream: a source that enqueues at start and on pull, reads in order, locking,
// cancel, errors, tee, for await, and a body read through its stream.

// Characters outside ASCII print as escapes, since a redirected console would change them.
const say = (...parts) => console.log(parts.map(String).join(' ').replace(/[^\x20-\x7E]/g, (character) => '\\u' + (0x10000 + character.charCodeAt(0)).toString(16).slice(1)));

let pulls = 0;

const counted = new ReadableStream({
    start(controller) {
        controller.enqueue('a');
    }
    , pull(controller) {
        ++pulls;

        if(pulls < 3)
            controller.enqueue('pulled ' + pulls);
        else
            controller.close();
    }
});

const reader = counted.getReader();

say('locked', counted.locked);

const reads = [];

chunks: while(true) {
    const result = await reader.read();

    reads.push(result.done ? 'done' : result.value);

    if(result.done)
        break chunks;
} // :chunks

say('reads', reads.join(', '), 'pulls', pulls);
reader.releaseLock();
say('released', counted.locked);

try {
    counted.getReader().releaseLock();
    new ReadableStream().getReader();
    say('second reader', 'ok');
} catch(error) {
    say('second reader', error.name);
}

const busy = new ReadableStream();

busy.getReader();

try {
    busy.getReader();
} catch(error) {
    say('locked twice', error.name);
}

let cancelled = null;

const cancelling = new ReadableStream({
    cancel(reason) {
        cancelled = reason;
    }
});

await cancelling.cancel('enough');
say('cancel', cancelled, (await cancelling.getReader().read()).done);

const failing = new ReadableStream({
    start(controller) {
        controller.error(new RangeError('broken'));
    }
});

try {
    await failing.getReader().read();
} catch(error) {
    say('errored', error.name, error.message);
}

const [left, right] = new ReadableStream({
    start(controller) {
        controller.enqueue(1);
        controller.enqueue(2);
        controller.close();
    }
}).tee();

const collect = async (stream) => {
    const items = [];

    for await (const item of stream)
        items.push(item);

    return items.join('+');
};

say('tee', await collect(left), await collect(right));

const body = new Response('streamed body').body;
const bodyReader = body.getReader();
const first = await bodyReader.read();

say('body chunk', first.value instanceof Uint8Array, first.value.length, (await bodyReader.read()).done);

const early = new Response('stop early');

for await (const chunk of early.body) {
    say('early', chunk.length);

    break;
}

say('early used', early.bodyUsed, early.body.locked);
say('tag', Object.prototype.toString.call(body));
