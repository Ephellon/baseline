// channel.esx.js
// How the debugger's two windows talk: through a folder, since Windows Script
// Host has no pipe or socket between two processes. Each message is a file of
// JSON, `to-inspector-000001.json` or `to-program-000001.json`, written beside
// its name as .tmp and then renamed, so the other side never reads half of one
// (a rename within a folder is atomic). Each side numbers its own messages and
// reads the other's in order, deleting each once read. The JSON is ASCII, every
// other character written as \uXXXX, so the files need no code page.
//
// Each side also keeps a heartbeat, `program.alive` or `inspector.alive`, the
// time it last showed it was there, so the other can tell a closed window from
// a slow one, and writes `program.gone` or `inspector.gone` when it leaves.
//
//   const channel = createChannel(folder, 'program');
//   channel.send({ type: 'hello' });
//   const message = channel.wait(30000);   // or null after 30 s

const files = new ActiveXObject("Scripting.FileSystemObject");

// The sides, each with the prefix of the files it writes.
const PREFIXES = { program: 'to-inspector', inspector: 'to-program' };

/*
 * asciiJSON
 * A value as JSON with every character outside printable ASCII escaped.
 */
function asciiJSON(value /*:any*/) /*:string*/ {
    return JSON.stringify(value).replace(/[^\x20-\x7e]/g, (character, $$, $_) => '\\u' + ('000' + character.charCodeAt(0).toString(16)).slice(-4));
}

/*
 * writeText / readText
 * A whole file of ASCII text, written (replacing any) or read.
 */
function writeText(path /*:string*/, text /*:string*/) /*:void*/ {
    const file = files.CreateTextFile(path, true, false);

    try {
        file.Write(text);
    } finally {
        file.Close();
    }
}

function readText(path /*:string*/) /*:string*/ {
    const file = files.OpenTextFile(path, 1, false, 0);

    try {
        return file.AtEndOfStream ? '' : file.ReadAll();
    } finally {
        file.Close();
    }
}

/**
 * Opens one side of a session's channel.
 *
 * @param {string} folder - the session's folder, which both sides share
 * @param {string} side   - 'program' or 'inspector'
 * @returns {object} { folder, side, send(message), receive(), wait(timeout, idle), beat(), leave(), alive(stale), remove() }
 */
export function createChannel(folder /*:string*/, side /*:string*/) /*:object*/ {
    if(!Object.prototype.hasOwnProperty.call(PREFIXES, side))
        throw new TypeError("A channel's side is 'program' or 'inspector', not " + JSON.stringify(side));

    const other  = side === 'program' ? 'inspector' : 'program';
    const named  = (prefix, number) => files.BuildPath(folder, prefix + '-' + ('00000' + number).slice(-6) + '.json');
    let sent     = 0
        , read   = 0;

    const channel = {
        folder
        , side

        /*
         * send
         * Writes the next message for the other side.
         */
        , send(message /*:object*/) /*:void*/ {
            const path = named(PREFIXES[side], ++sent);

            writeText(path + '.tmp', asciiJSON(message));
            files.MoveFile(path + '.tmp', path);
        }

        /*
         * receive
         * The other side's next message, or null when it has not written one yet.
         */
        , receive() /*:?object*/ {
            const path = named(PREFIXES[other], read + 1);

            if(!files.FileExists(path))
                return null;

            const text = readText(path);

            files.DeleteFile(path);
            ++read;

            return JSON.parse(text);
        }

        /*
         * wait
         * The other side's next message, waiting for it up to `timeout` ms (none:
         * for ever), and calling idle() between looks; idle() returning false ends
         * the wait early. Null when no message came.
         */
        , wait(timeout /*:?number*/, idle /*:?function*/) /*:?object*/ {
            const started = Date.now();

            waiting: while(true) {
                const message = channel.receive();

                if(message !== null)
                    return message;

                if(timeout != null && Date.now() - started >= timeout)
                    return null;

                if(idle != null && idle() === false)
                    return null;

                WScript.Sleep(20);
            } // :waiting
        }

        /*
         * beat
         * Notes that this side is there, now.
         */
        , beat() /*:void*/ {
            writeText(files.BuildPath(folder, side + '.alive'), String(Date.now()));
        }

        /*
         * leave
         * Notes that this side is gone for good.
         */
        , leave() /*:void*/ {
            try {
                writeText(files.BuildPath(folder, side + '.gone'), String(Date.now()));
            } catch(error) {
                /* INTENTIONALLY LEFT BLANK: the folder is gone already */
            }
        }

        /*
         * alive
         * Whether the other side has shown it is there within the last `stale` ms.
         * A heartbeat not written yet, or caught being written, counts as there;
         * a side that left, or a folder that is gone, does not.
         */
        , alive(stale /*:number*/) /*:boolean*/ {
            const path = files.BuildPath(folder, other + '.alive');

            if(!files.FolderExists(folder) || files.FileExists(files.BuildPath(folder, other + '.gone')))
                return false;

            try {
                const time = Number(readText(path));

                return !(time > 0) || Date.now() - time < stale;
            } catch(error) {
                return true;
            }
        }

        /*
         * remove
         * Deletes the session's folder, for the side that finishes last.
         */
        , remove() /*:void*/ {
            try {
                files.DeleteFolder(folder, true);
            } catch(error) {
                /* INTENTIONALLY LEFT BLANK: gone already, or a file still open */
            }
        }
    };

    return channel;
}
