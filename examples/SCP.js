        // SCP.js - ESX (baseline) port. Run via cscript (not wscript):
        //   cscript //nologo C:\baseline\run.js SCP.js
        // WScript.StdIn/StdOut exist only under cscript, and the typewriter
        // effect needs unbuffered character output.

        const shell = new ActiveXObject("WScript.Shell");

        let hasStdOut = false;
        try { hasStdOut = !!WScript.StdOut; } catch (error) { hasStdOut = false; }

        let hasStdIn = false;
        try { hasStdIn = !!WScript.StdIn; } catch (error) { hasStdIn = false; }

        function write(text) {
            if (hasStdOut) WScript.StdOut.Write(text);
            else WScript.Echo(text);
        }

        function writeLine(text) {
            if (hasStdOut) WScript.StdOut.WriteLine(text);
            else WScript.Echo(text);
        }

        function readLine(prompt) {
            screen.cursor.show();
            if (prompt) write(prompt);
            if (!hasStdIn) return null;
            try {
                return WScript.StdIn.ReadLine();
            } catch (error) {
                return null;
            }
        }

        function sleep(seconds) {
            // WScript.Sleep blocks timers too; this game is synchronous by design.
            WScript.Sleep(Math.max(0, Math.round(seconds * 1000)));
        }

        function waitRandom() {
            sleep(1 + Math.floor(Math.random() * 3));
        }

        // Trimmed ESX form of the pre-baseline ES3 terminal helper, on the
        // write() adapter above. Dropped, as WSH cannot honor them: cursor
        // position and size() (WScript.StdOut has no Line/Column, and
        // "mode con" output is localized), palette get/set (the terminal's
        // OSC 4 reply cannot be read back -- there is no raw stdin), and the
        // alternate buffer (restoring it would swallow the final messages).
        function vt(text) {
            if (hasStdOut) write(text);
        }

        const screen = {
            reset() { vt("\u001b[0m\u001b[!p"); },
            clear() { vt("\u001b[2J\u001b[1;1H"); },
            clearAfter() { vt("\u001b[0J"); },
            title(text) { vt(`\u001b]0;${text}\u0007`); },
            cursor: {
                hide() { vt("\u001b[?25l"); },
                show() { vt("\u001b[?25h"); },
                save() { vt("\u001b[s"); },
                load() { vt("\u001b[u"); },
                home() { vt("\u001b[1;1H"); },
            },
        };

        function clearScreen() {
            screen.clear();
        }

        function scribe(string, speed = 0.01, end = "\n") {
            screen.cursor.hide();
            for (let index = 0; index < string.length; ++index) {
                write(string.charAt(index));
                sleep(speed);
            }
            write(end);
            screen.cursor.show();
        }

        const RESET = "\x1b[0m";
        function color(code, text) { return `\x1b[${code}m${text}${RESET}`; }
        function black(s) { return color(30, s); }
        function grey(s) { return color(90, s); }
        function red(s) { return color(31, s); }
        function green(s) { return color(32, s); }
        function orange(s) { return color(33, s); }
        function blue(s) { return color(34, s); }
        function purple(s) { return color(35, s); }
        function cyan(s) { return color(36, s); }
        function white(s) { return color(37, s); }
        function yellow(s) { return color(93, s); }
        function dim(s) { return color(2, s); }
        function blink(text, fast) {
            return color(fast ? 6 : 5, text);
        }

        const OPPOSITES = { N: "S", S: "N", E: "W", W: "E", U: "D", D: "U" };
        const DIRECTION_ORDER = ["N", "S", "E", "W", "U", "D"];
        const FLOOR_NAMES = { 0: "Ground Floor", 1: "1st Floor", 2: "2nd Floor" };

        // Coord is [floor, col, row]; Map keys are its "f,c,r" text form.
        function coordKey(coord) {
            return coord.slice(0, 3).join(",");
        }

        class Room {
            constructor(coord, options = {}) {
                const opts = options ?? {};
                this.coord = coord;
                this.neighbors = {};
                this.item = opts.item ?? null;
                this.villain = opts.villain ?? false;
                this.label = opts.label ?? null;
            }
        }

        class MapGraph {
            constructor() {
                this.rooms = new Map();
                this.visited = new Set();
                this.itemsCollected = new Set();
            }

            addRoom(coord, options) {
                const room = new Room(coord, options);
                this.rooms.set(coordKey(coord), room);
                return room;
            }

            roomAt(coord) {
                return this.rooms.get(coordKey(coord));
            }

            connect(a, b, direction) {
                this.roomAt(a).neighbors[direction] = b;
            }

            connectBi(a, b, direction) {
                this.connect(a, b, direction);
                this.connect(b, a, OPPOSITES[direction]);
            }

            visit(coord) {
                this.visited.add(coordKey(coord));
            }

            collectItem(coord) {
                this.itemsCollected.add(coordKey(coord));
                this.roomAt(coord).item = null;
            }

            move(coord, direction) {
                const room = this.roomAt(coord);
                if (!room) return null;
                const dest = room.neighbors[direction];
                return dest === undefined ? null : dest;
            }
        }

        function countItems(graph) {
            let total = 0;
            for (const room of graph.rooms.values()) {
                if (room.item) ++total;
            }
            return total;
        }

        // Layout (by floor), as in the Python:
        //   Floor 2: [2,0,0]-[2,1,0] ... [2,0,3]-[2,1,3] (stairs down at [2,1,3])
        //   Floor 1: north wing, center [1,1,1], south wing, east wing [1,2,2] villain
        //   Ground:  [0,2,0]-[0,3,0] / [0,2,1]-[0,3,1]-[0,4,1] / [0,2,2]-[0,3,2]-[0,4,2]
        // Two Python bugs are fixed here, not carried over: re-adding a room wiped
        // neighbors already wired to it, and [1,2,1]->[1,2,2] was linked "N"
        // although row 1 -> row 2 is south (it is "S" below).
        function buildMap() {
            const graph = new MapGraph();

            graph.addRoom([1, 1, 1]);
            graph.addRoom([1, 0, 1], { label: "Start" });
            graph.addRoom([1, 1, 0]);
            graph.addRoom([1, 2, 0], { item: "CARAMEL CANDY" });
            graph.addRoom([1, 0, 0], { label: "Stairs\u2193G" });
            graph.addRoom([1, 1, 2], { item: "JAWBREAKER" });
            graph.addRoom([1, 0, 2], { label: "Stairs\u2191F2" });
            graph.addRoom([1, 2, 1], { item: "MINT CANDY" });
            graph.addRoom([1, 2, 2], { villain: true });

            graph.connectBi([1, 0, 1], [1, 1, 1], "E");
            graph.connectBi([1, 1, 1], [1, 1, 0], "N");
            graph.connectBi([1, 1, 1], [1, 1, 2], "S");
            graph.connectBi([1, 1, 1], [1, 2, 1], "E");
            graph.connectBi([1, 1, 0], [1, 2, 0], "E");
            graph.connectBi([1, 1, 0], [1, 0, 0], "W");
            graph.connectBi([1, 1, 2], [1, 0, 2], "W");
            graph.connectBi([1, 2, 1], [1, 2, 2], "S");

            graph.roomAt([1, 0, 0]).neighbors.D = [0, 2, 0];
            graph.roomAt([1, 0, 2]).neighbors.U = [2, 1, 3];

            graph.addRoom([2, 1, 3], { label: "Stairs\u2193F1" });
            graph.addRoom([2, 0, 3]);
            graph.addRoom([2, 0, 2]);
            graph.addRoom([2, 0, 1]);
            graph.addRoom([2, 0, 0], { item: "HARD CANDY" });
            graph.addRoom([2, 1, 0], { villain: true });

            graph.roomAt([2, 1, 3]).neighbors.D = [1, 0, 2];
            graph.connectBi([2, 1, 3], [2, 0, 3], "W");
            graph.connectBi([2, 0, 3], [2, 0, 2], "N");
            graph.connectBi([2, 0, 2], [2, 0, 1], "N");
            graph.connectBi([2, 0, 1], [2, 0, 0], "N");
            graph.connectBi([2, 0, 0], [2, 1, 0], "E");

            graph.addRoom([0, 2, 0], { label: "Stairs\u2191F1" });
            graph.addRoom([0, 3, 0], { item: "CHEWY CANDY" });
            graph.addRoom([0, 2, 1]);
            graph.addRoom([0, 3, 1]);
            graph.addRoom([0, 4, 1], { item: "UNKNOWN CANDY" });
            graph.addRoom([0, 2, 2], { item: "FRUIT CANDY" });
            graph.addRoom([0, 3, 2]);
            graph.addRoom([0, 4, 2], { villain: true });

            graph.roomAt([0, 2, 0]).neighbors.U = [1, 0, 0];

            graph.connectBi([0, 2, 0], [0, 3, 0], "E");
            graph.connectBi([0, 2, 0], [0, 2, 1], "S");
            graph.connectBi([0, 3, 0], [0, 3, 1], "S");
            graph.connectBi([0, 2, 1], [0, 3, 1], "E");
            graph.connectBi([0, 2, 1], [0, 2, 2], "S");
            graph.connectBi([0, 3, 1], [0, 3, 2], "S");
            graph.connectBi([0, 3, 1], [0, 4, 1], "E");
            graph.connectBi([0, 2, 2], [0, 3, 2], "E");
            graph.connectBi([0, 3, 2], [0, 4, 2], "E");

            return { graph: graph, start: [1, 0, 1] };
        }

        const SYM_FOG = "\u2591\u2591\u2591";
        const SYM_NONE = "   ";
        const SYM_ROOM = "[ ]";
        const SYM_ITEM = "[i]";
        const SYM_VILLAIN = blink(red("[\u263b]"), true);
        const SYM_PLAYER = blink(green("[\u25a0]"));
        const SYM_STAIRS = "[\u2261]";
        const SYM_H_CONN = "\u2500\u2500\u2500";
        const SYM_V_CONN = " \u2502 ";

        // Isometric minimap: one floor plate seen at a 2:1 angle, as in the
        // diagram-design skill's axonometric plan. Each room is a diamond
        // plate 17 characters wide and 5 lines tall; east steps right and
        // down, south steps left and down. Plates paint back to front, and
        // a door sits in the middle of the edge two rooms share.
        function renderMinimap(graph, current) {
            const floor = current[0];
            const currentKey = coordKey(current);
            const floorRooms = new Map();
            let colMin = Infinity;
            let colMax = -Infinity;
            let rowMin = Infinity;
            let rowMax = -Infinity;

            for (const room of graph.rooms.values()) {
                if (room.coord[0] !== floor) continue;
                floorRooms.set(`${room.coord[1]},${room.coord[2]}`, room);
                colMin = Math.min(colMin, room.coord[1]);
                colMax = Math.max(colMax, room.coord[1]);
                rowMin = Math.min(rowMin, room.coord[2]);
                rowMax = Math.max(rowMax, room.coord[2]);
            }

            if (floorRooms.size === 0) return "(no rooms on this floor)";

            const cols = colMax - colMin + 1;
            const rows = rowMax - rowMin + 1;
            const width = (cols + rows - 2) * 8 + 17;
            const height = 2 * (cols + rows) + 1;
            const canvas = Array.from({ length: height }, () => Array(width).fill(" "));
            const put = (x, y, text) => { if (x >= 0 && x < width && y >= 0 && y < height) canvas[y][x] = text; };
            const centerOf = (room) => [
                (room.coord[1] - colMin - (room.coord[2] - rowMin)) * 8 + (rows - 1) * 8 + 8,
                (room.coord[1] - colMin + (room.coord[2] - rowMin)) * 2 + 2,
            ];

            // Back to front: rooms farther north-west paint first, so nearer
            // plates draw over the edges behind them.
            const ordered = [...floorRooms.values()].sort((a, b) =>
                (a.coord[1] + a.coord[2]) - (b.coord[1] + b.coord[2]));

            for (const room of ordered) {
                const [cx, cy] = centerOf(room);
                const seen = graph.visited.has(coordKey(room.coord));
                const fill = seen ? " " : grey("░");

                put(cx, cy - 2, "╱");
                put(cx - 4, cy - 1, "╱"); put(cx + 4, cy - 1, "╲");
                put(cx - 8, cy, "╱"); put(cx + 8, cy, "╲");
                put(cx - 4, cy + 1, "╲"); put(cx + 4, cy + 1, "╱");
                put(cx, cy + 2, "╲");

                for (let x = cx - 3; x <= cx + 3; ++x) { put(x, cy - 1, fill); put(x, cy + 1, fill); }
                for (let x = cx - 7; x <= cx + 7; ++x) put(x, cy, fill);

                const edge = (x0, y0, x1, y1, ch) => { for (let i = 1; i < 4; ++i) put(x0 + Math.round((x1 - x0) * i / 4), y0 + Math.round((y1 - y0) * i / 4), ch); };
                edge(cx, cy - 2, cx + 4, cy - 1, "╲"); edge(cx + 4, cy - 1, cx + 8, cy, "╲");
                edge(cx + 8, cy, cx + 4, cy + 1, "╱"); edge(cx + 4, cy + 1, cx, cy + 2, "╱");
                edge(cx, cy + 2, cx - 4, cy + 1, "╲"); edge(cx - 4, cy + 1, cx - 8, cy, "╲");
                edge(cx - 8, cy, cx - 4, cy - 1, "╱"); edge(cx - 4, cy - 1, cx, cy - 2, "╱");

                if (!seen) continue;

                const key = coordKey(room.coord);
                const isStairs = room.label?.includes("Stairs");
                const paintChar = key === currentKey ? (ch) => blink(green(ch))
                    : room.villain ? (ch) => blink(red(ch), true)
                    : room.item ? (ch) => orange(ch)
                    : isStairs ? (ch) => cyan(ch)
                    : (ch) => ch;
                const symbol = key === currentKey ? "[■]" : room.villain ? "[☻]" : room.item ? "[i]" : isStairs ? "[≡]" : "[ ]";

                [...symbol].forEach((ch, i) => put(cx - 1 + i, cy, paintChar(ch)));
            }

            // Doors last, so neither plate paints over them.
            for (const room of floorRooms.values()) {
                const [cx, cy] = centerOf(room);

                if (room.neighbors.E) put(cx + 4, cy + 1, dim("╪"));
                if (room.neighbors.S) put(cx - 4, cy + 1, dim("╪"));
            }

            const lines = [`${dim("┌─ ")}${cyan(FLOOR_NAMES[floor])}${dim(` ${"─".repeat(20)}`)}`];
            for (const line of canvas) lines.push(`  ${line.join("").trimEnd()}`);
            lines.push("");
            lines.push(`  ${green(SYM_PLAYER)} You  ${orange(SYM_ITEM)} Item  ${red(SYM_VILLAIN)} Danger  ${cyan(SYM_STAIRS)} Stairs  ${grey(SYM_FOG)} Unknown`);
            lines.push(dim(`└${"─".repeat(35)}`));
            return lines.join("\n");
        }

        function renderHud(graph, current, inventory, drone, total) {
            const room = graph.roomAt(current);
            const collected = inventory.length;
            const remaining = Math.max(0, total - collected);
            const bar = green("\u2588".repeat(collected)) + dim("\u2591".repeat(remaining));
            const exits = DIRECTION_ORDER.filter(function (direction) {
                return Object.prototype.hasOwnProperty.call(room.neighbors, direction);
            });

            writeLine(dim("\u2550".repeat(50)));
            writeLine(
                "  " + purple("DRONE") + " #" + drone +
                "  \u2502  " + yellow(FLOOR_NAMES[current[0]]) +
                "  \u2502  Room " + dim("(" + current.join(", ") + ")")
            );
            writeLine(dim("\u2500".repeat(50)));

            if (room.item) {
                const article = "AEIOU".indexOf(room.item.charAt(0)) >= 0 ? "an" : "a";
                writeLine("  " + orange("\u25ba") + " You see " + article + " " + orange(room.item));
            }

            writeLine("  " + dim("Exits:") + " " + exits.map(function (direction) { return yellow(direction); }).join("  "));
            writeLine(
                "  " + dim("Items:") + " [" + bar + "] " + collected + "/" + total + "  " +
                (inventory.length ? orange(inventory.join(", ")) : dim("(empty)"))
            );
            writeLine(dim("\u2550".repeat(50)));
        }

        function intro(drone) {
            screen.title("SCP-2396");
            clearScreen();
            const steps = [
                ["Executing containment procedures for " + purple("SCP-2396"), 0.5],
                ["Initialization in progress...", 0.8],
                ["Connecting to drone #" + drone + "...", 1.0],
                [green("Connected."), 0.4],
                ["Connecting to live feed...", 0.8],
                [red("Error. Camera not responding."), 0.6],
                ["Switching to SSH on port 8080...", 0.8],
                [green("Connected."), 0.4],
                ["Prompting user...\n", 0.3],
            ];

            for (const step of steps) {
                scribe("> " + step[0]);
                sleep(step[1]);
            }

            writeLine("");
            scribe("# BLUF: " + purple("SCP-2396") + " (\"Ms. Sweetie\") has escaped containment.");
            scribe("# Collect her particulates before she regains full strength.\n");
            scribe("# Commands:");
            scribe("#   " + yellow("[N]orth / [S]outh / [E]ast / [W]est") + "  \u2014 move the drone");
            scribe("#   " + yellow("[U]p-stairs / [D]own-stairs") + "          \u2014 change floors");
            scribe("#   " + yellow("GET <item name>") + "                      \u2014 collect an item");
            scribe("#   " + yellow("[Q]uit") + "                               \u2014 abandon mission\n\n");
            readLine(dim("  [ Press ENTER to deploy drone ] "));
        }

        function main() {
            const drone = Math.floor(Math.random() * 10000);
            const built = buildMap();
            const graph = built.graph;
            let location = built.start;
            const totalItems = countItems(graph);
            const inventory = [];
            let destroyed = false;
            let scared = true;

            intro(drone);

            while (!destroyed && inventory.length < totalItems) {
                const room = graph.roomAt(location);
                graph.visit(location);

                clearScreen();
                writeLine(renderMinimap(graph, location));
                writeLine("");
                renderHud(graph, location, inventory, drone, totalItems);
                writeLine("");

                if (room.villain) {
                    scribe("> Experiencing connection issues", 0.01, "");
                    scribe("...", 0.8, "");
                    writeLine("");
                    scribe("> Attempting to reconnect", 0.01, "");
                    scribe("...", 0.8, "");
                    writeLine("");
                    scribe("> " + red("Connection lost") + ". Stopping program.");
                    scribe("# " + red("Ms. Sweetie caught the drone."));
                    destroyed = true;
                    break;
                }

                if (!scared && Math.random() < 0.15) {
                    scribe("> Experiencing connection issues", 0.01, "");
                    scribe("...", 0.8, "");
                    writeLine("");
                    scribe("> " + green("Reconnected.") + " Signal stable.");
                    scared = true;
                } else {
                    scared = false;
                }

                const raw = readLine("$ DRONE#" + drone + " > ");
                if (raw === null) {
                    writeLine("");
                    scribe("> " + red("Signal interrupted.") + " Aborting.");
                    break;
                }

                const command = raw.trim().toUpperCase();
                if (!command) continue;

                if (command.charAt(0) === "Q") {
                    scribe("> " + red("Abandoning mission.") + " Stopping program.");
                    scribe("# Ms. Sweetie grows tireless...");
                    break;
                } else if ("NEWSUD".indexOf(command.charAt(0)) >= 0) {
                    const direction = command.charAt(0);
                    const dest = graph.move(location, direction);
                    if (!dest) {
                        scribe("> " + red("Cannot move [" + direction + "] from here."));
                        sleep(0.6);
                        continue;
                    }
                    if (dest[0] !== location[0]) {
                        scribe("> Moving #" + drone + " to the " + green(FLOOR_NAMES[dest[0]]) + "...");
                    } else {
                        scribe("> Moving #" + drone + " " + direction + "...");
                    }
                    waitRandom();
                    location = dest;
                } else if (command.indexOf("GET ") === 0) {
                    const itemName = command.slice(4).trim();
                    if (!room.item) {
                        scribe("> " + red("No item here to collect."));
                        sleep(0.6);
                        continue;
                    }
                    if (itemName !== room.item.toUpperCase()) {
                        scribe("> " + red("Cannot find [" + itemName + "] here."));
                        sleep(0.6);
                        continue;
                    }
                    scribe("# Collecting " + orange(room.item), 0.01, "");
                    scribe("...", 0.8);
                    waitRandom();
                    graph.collectItem(location);
                    inventory.push(itemName);
                    scribe("> " + green("Collected.") + " (" + inventory.length + "/" + totalItems + ")");
                    sleep(0.6);
                } else {
                    scribe("> " + red("Unknown command [" + command + "].") + " Try again.");
                    sleep(0.6);
                }
            }

            sleep(0.5);
            if (inventory.length >= totalItems) {
                scribe("\n> " + green("Containment successful.") + " All particulates secured.");
                scribe("# Ms. Sweetie sleeps... for now.");
            }
            screen.reset();
            screen.cursor.show();
            sleep(3);
        }

        main();
