// streams.esx.js
// The part of the WHATWG Streams Living Standard (https://streams.spec.whatwg.org/)
// that a fetched body needs: a ReadableStream with a default reader, its controller,
// async iteration, and tee. Algorithm names below are that page's.
//
// Left out: byte streams and BYOB readers, queuing strategies other than a count of
// chunks, pipeTo / pipeThrough, and the writable and transform streams.

// Each stream's and reader's internal slots.
const STREAMS = new WeakMap();
const READERS = new WeakMap();

/**
 * A ReadableStream's slots, or a TypeError for anything else.
 *
 * @param {*} stream
 * @param {string} where
 * @returns {object}
 */
function streamSlots(stream /*:any*/, where /*:string*/) /*:object*/ {
    const slots = stream !== null && typeof stream === 'object' ? STREAMS.get(stream) : void null;

    if(slots === void null)
        throw new TypeError(where + ": Illegal invocation");

    return slots;
}

/**
 * ReadableStreamClose: no more chunks; each pending read gets `done`.
 *
 * @param {object} slots
 */
function closeStream(slots /*:object*/) /*:void*/ {
    slots.state = 'closed';

    if(slots.reader !== null) {
        drain: for(const request of slots.reader.requests.splice(0))
            request.resolve({ value: void null, done: true });

        slots.reader.resolveClosed();
    }
}

/**
 * ReadableStreamError: the stream fails, with each pending read.
 *
 * @param {object} slots
 * @param {*} error
 */
function errorStream(slots /*:object*/, error /*:any*/) /*:void*/ {
    if(slots.state !== 'readable')
        return;

    slots.state = 'errored';
    slots.error = error;
    slots.queue = [];

    if(slots.reader !== null) {
        drain: for(const request of slots.reader.requests.splice(0))
            request.reject(error);

        slots.reader.rejectClosed(error);
    }
}

/**
 * ReadableStreamCancel: the queue is dropped, the stream closes, and the source's
 * cancel runs.
 *
 * @param {object} slots
 * @param {*} reason
 * @returns {Promise}
 */
function cancelStream(slots /*:object*/, reason /*:any*/) /*:Promise*/ {
    slots.disturbed = true;

    if(slots.state === 'closed')
        return Promise.resolve(void null);

    if(slots.state === 'errored')
        return Promise.reject(slots.error);

    slots.queue = [];
    closeStream(slots);

    try {
        return Promise.resolve(typeof slots.source.cancel === 'function' ? slots.source.cancel(reason) : void null).then(() => void null);
    } catch(error) {
        return Promise.reject(error);
    }
}

/**
 * ReadableStreamDefaultControllerCallPullIfNeeded: asks the source for more while a
 * read waits or the queue is below its high-water mark, one pull at a time.
 *
 * @param {object} slots
 */
function pullIfNeeded(slots /*:object*/) /*:void*/ {
    const wanted = slots.reader !== null && slots.reader.requests.length > 0;

    if(false
        || !slots.started
        || slots.state !== 'readable'
        || slots.closeRequested
        || typeof slots.source.pull !== 'function'
    )
        return;

    if(!wanted && slots.queue.length >= slots.highWaterMark)
        return;

    if(slots.pulling) {
        slots.pullAgain = true;

        return;
    }

    slots.pulling = true;

    let pulled;

    try {
        pulled = Promise.resolve(slots.source.pull(slots.controller));
    } catch(error) {
        pulled = Promise.reject(error);
    }

    pulled.then(() => {
        slots.pulling = false;

        if(slots.pullAgain) {
            slots.pullAgain = false;
            pullIfNeeded(slots);
        }
    }, (error) => errorStream(slots, error));
}

/**
 * The controller a source is given: enqueue, close, error and desiredSize.
 *
 * @param {object} slots
 * @returns {object}
 */
function makeController(slots /*:object*/) /*:object*/ {
    return {
        get desiredSize() {
            return slots.state === 'errored' ? null : slots.state === 'closed' ? 0 : slots.highWaterMark - slots.queue.length;
        }
        , enqueue(chunk /*:any*/) {
            if(slots.closeRequested || slots.state !== 'readable')
                throw new TypeError("ReadableStreamDefaultController.enqueue: the stream is closed or closing");

            if(slots.reader !== null && slots.reader.requests.length > 0)
                slots.reader.requests.shift().resolve({ value: chunk, done: false });
            else
                slots.queue.push(chunk);

            pullIfNeeded(slots);
        }
        , close() {
            if(slots.closeRequested || slots.state !== 'readable')
                throw new TypeError("ReadableStreamDefaultController.close: the stream is closed or closing");

            slots.closeRequested = true;

            if(slots.queue.length === 0)
                closeStream(slots);
        }
        , error(error /*:any*/) {
            errorStream(slots, error);
        }
    };
}

/**
 * ReadableStream: chunks that arrive over time, read through a reader or `for await`.
 */
export class ReadableStream {
    /**
     * @param {?object} source   - { start(controller), pull(controller), cancel(reason) }
     * @param {?object} strategy - { highWaterMark }, a count of chunks (default 1)
     */
    constructor(source /*:?object*/ = void null, strategy /*:?object*/ = void null) {
        if(source !== void null && (source === null || typeof source !== 'object'))
            throw new TypeError("ReadableStream constructor: the underlying source must be an object");

        if(source !== void null && source.type !== void null)
            throw new RangeError("ReadableStream constructor: byte streams are not supported here");

        const slots = {
            state: 'readable', queue: [], reader: null, disturbed: false, error: void null, closeRequested: false
            , pulling: false, pullAgain: false, started: false, source: source || {}
            , highWaterMark: strategy && strategy.highWaterMark !== void null ? Number(strategy.highWaterMark) : 1
        };

        if(!(slots.highWaterMark >= 0))
            throw new RangeError("ReadableStream constructor: highWaterMark must be a non-negative number");

        slots.controller = makeController(slots);
        STREAMS.set(this, slots);

        let started;

        try {
            started = Promise.resolve(typeof slots.source.start === 'function' ? slots.source.start(slots.controller) : void null);
        } catch(error) {
            // SetUpReadableStreamDefaultController: an error start throws is the constructor's.
            STREAMS.delete(this);

            throw error;
        }

        started.then(() => {
            slots.started = true;
            pullIfNeeded(slots);
        }, (error) => errorStream(slots, error));
    }

    get locked() /*:boolean*/ {
        return streamSlots(this, "ReadableStream.locked").reader !== null;
    }

    /**
     * ReadableStream.prototype.cancel: cancels the stream with a reason. A
     * rejection when the stream is locked to a reader.
     *
     * @param {Promise} [reason]
     * @returns {Promise}
     */
    cancel(reason /*:any*/ = void null) /*:Promise*/ {
        let slots;

        try {
            slots = streamSlots(this, "ReadableStream.cancel");
        } catch(error) {
            return Promise.reject(error);
        }

        if(slots.reader !== null)
            return Promise.reject(new TypeError("ReadableStream.cancel: the stream is locked to a reader"));

        return cancelStream(slots, reason);
    }

    /**
     * ReadableStream.prototype.getReader: a default reader; BYOB readers are not
     * supported here.
     *
     * @param {ReadableStreamDefaultReader} [options]
     * @returns {ReadableStreamDefaultReader}
     */
    getReader(options /*:?object*/ = void null) /*:ReadableStreamDefaultReader*/ {
        streamSlots(this, "ReadableStream.getReader");

        if(options && options.mode !== void null) {
            if(String(options.mode) === 'byob')
                throw new TypeError("ReadableStream.getReader: BYOB readers are not supported here");

            throw new TypeError("ReadableStream.getReader: '" + String(options.mode) + "' is not a valid reader mode");
        }

        return new ReadableStreamDefaultReader(this);
    }

    tee() /*:ReadableStream[]*/ {
        streamSlots(this, "ReadableStream.tee");

        return teeStream(this);
    }

    /**
     * The stream's chunks, for `for await`; leaving the loop early cancels the stream
     * unless `preventCancel` is set.
     *
     * @param {?object} options - { preventCancel }
     */
    async *values(options /*:?object*/ = void null) {
        const reader        = this.getReader()
            , preventCancel = !!(options && options.preventCancel);

        let finished = false;

        try {
            chunks: while(true) {
                const result = await reader.read();

                if(result.done) {
                    finished = true;

                    return;
                }

                yield result.value;
            } // :chunks
        } finally {
            if(!finished && !preventCancel)
                await reader.cancel();

            reader.releaseLock();
        }
    }
}

Object.defineProperty(ReadableStream.prototype, Symbol.asyncIterator, { value: ReadableStream.prototype.values, writable: true, configurable: true });
Object.defineProperty(ReadableStream.prototype, Symbol.toStringTag, { value: 'ReadableStream', configurable: true });

/**
 * ReadableStreamDefaultReader: reads a stream's chunks one at a time, and keeps others
 * from reading it until its lock is released.
 */
export class ReadableStreamDefaultReader {
    /**
     * @param {ReadableStream} stream
     */
    constructor(stream /*:ReadableStream*/) {
        const slots = streamSlots(stream, "ReadableStreamDefaultReader constructor");

        if(slots.reader !== null)
            throw new TypeError("ReadableStreamDefaultReader constructor can only accept readable streams that are not yet locked to a reader");

        const reader = { stream: slots, requests: [], closed: null, resolveClosed: null, rejectClosed: null };

        reader.closed = new Promise((resolve, reject) => {
            reader.resolveClosed = resolve;
            reader.rejectClosed = reject;
        });

        // A closed promise nobody waits on must not be reported as an unhandled rejection.
        reader.closed.catch(() => void null);

        if(slots.state === 'closed')
            reader.resolveClosed();
        else if(slots.state === 'errored')
            reader.rejectClosed(slots.error);

        slots.reader = reader;
        READERS.set(this, reader);
    }

    get closed() /*:Promise*/ {
        const reader = READERS.get(this);

        return reader === void null ? Promise.reject(new TypeError("ReadableStreamDefaultReader.closed: Illegal invocation")) : reader.closed;
    }

    /**
     * ReadableStreamDefaultReader.prototype.read: a promise for the next chunk, or
     * for the end. A rejection when the reader has been released.
     *
     * @returns {Promise}
     */
    read() /*:Promise*/ {
        const reader = READERS.get(this);

        if(reader === void null)
            return Promise.reject(new TypeError("ReadableStreamDefaultReader.read: Illegal invocation"));

        if(reader.stream === null)
            return Promise.reject(new TypeError("ReadableStreamDefaultReader.read: the reader has been released"));

        const slots = reader.stream;

        slots.disturbed = true;

        if(slots.state === 'closed')
            return Promise.resolve({ value: void null, done: true });

        if(slots.state === 'errored')
            return Promise.reject(slots.error);

        if(slots.queue.length > 0) {
            const chunk = slots.queue.shift();

            if(slots.closeRequested && slots.queue.length === 0)
                closeStream(slots);
            else
                pullIfNeeded(slots);

            return Promise.resolve({ value: chunk, done: false });
        }

        return new Promise((resolve, reject) => {
            reader.requests.push({ resolve, reject });
            pullIfNeeded(slots);
        });
    }

    /**
     * ReadableStreamDefaultReader.prototype.releaseLock: frees the stream,
     * rejecting the reads that are still waiting.
     */
    releaseLock() /*:void*/ {
        const reader = READERS.get(this);

        if(reader === void null)
            throw new TypeError("ReadableStreamDefaultReader.releaseLock: Illegal invocation");

        if(reader.stream === null)
            return;

        const released = new TypeError("ReadableStreamDefaultReader.releaseLock: the reader was released");

        drain: for(const request of reader.requests.splice(0))
            request.reject(released);

        // ReadableStreamReaderGenericRelease: the closed promise rejects, or is replaced
        // by a rejected one when it had settled.
        reader.rejectClosed(released);
        reader.closed = Promise.reject(released);
        reader.closed.catch(() => void null);
        reader.stream.reader = null;
        reader.stream = null;
    }

    cancel(reason /*:any*/ = void null) /*:Promise*/ {
        const reader = READERS.get(this);

        if(reader === void null || reader.stream === null)
            return Promise.reject(new TypeError("ReadableStreamDefaultReader.cancel: the reader has been released"));

        return cancelStream(reader.stream, reason);
    }
}

Object.defineProperty(ReadableStreamDefaultReader.prototype, Symbol.toStringTag, { value: 'ReadableStreamDefaultReader', configurable: true });

/**
 * ReadableStreamDefaultTee: two streams that each give every chunk of one, read from
 * it as the faster branch asks. The source is canceled once both branches are.
 *
 * @param {ReadableStream} stream
 * @returns {ReadableStream[]}
 */
export function teeStream(stream /*:ReadableStream*/) /*:ReadableStream[]*/ {
    const reader     = new ReadableStreamDefaultReader(stream)
        , branches   = [null, null]
        , canceled  = [false, false];

    let reading = false;

    /**
     * Reads the source's next chunk, once for both branches of the tee, and gives
     * it to each branch that is not canceled.
     */
    const pull = () => {
        if(reading)
            return Promise.resolve();

        reading = true;

        return reader.read().then((result) => {
            reading = false;

            each: for(let index = 0; index < 2; ++index) {
                if(canceled[index])
                    continue each;

                if(result.done)
                    branches[index].close();
                else
                    branches[index].enqueue(result.value);
            } // :each
        }, (error) => {
            branches[0].error(error);
            branches[1].error(error);
        });
    };

    /**
     * One branch of the tee: a stream that pulls through the shared reader, and
     * cancels the source when both branches are canceled.
     *
     * @param {*} index
     */
    const branch = (index) => new ReadableStream({
        start(controller) {
            branches[index] = controller;
        }
        , pull
        , cancel() {
            canceled[index] = true;

            if(canceled[0] && canceled[1])
                return reader.cancel();
        }
    });

    return [branch(0), branch(1)];
}

/**
 * Whether a stream has been read or canceled (IsReadableStreamDisturbed).
 *
 * @param {ReadableStream} stream
 * @returns {boolean}
 */
export function disturbed(stream /*:ReadableStream*/) /*:boolean*/ {
    return streamSlots(stream, "disturbed").disturbed;
}

/**
 * A stream that is closed and has been read, for a body read without one.
 *
 * @returns {ReadableStream}
 */
export function closedStream() /*:ReadableStream*/ {
    const stream = new ReadableStream({
        start(controller) {
            controller.close();
        }
    });

    STREAMS.get(stream).disturbed = true;

    return stream;
}

/**
 * Reads all of a stream, as Fetch's "fully read" does: each chunk must be a Uint8Array.
 *
 * @param {ReadableStream} stream
 * @returns {Promise} the bytes, as lower-case hex digits
 */
export function readAll(stream /*:ReadableStream*/) /*:Promise*/ {
    const reader = new ReadableStreamDefaultReader(stream)
        , chunks = [];

    /**
     * Reads the stream to its end, collecting each chunk as hex.
     */
    const step = () => reader.read().then((result) => {
        if(result.done) {
            reader.releaseLock();

            return chunks.join('');
        }

        if(!(result.value instanceof Uint8Array))
            throw new TypeError("a body's stream gave a chunk that is not a Uint8Array");

        chunks.push(result.value.toHex());

        return step();
    });

    return step();
}
