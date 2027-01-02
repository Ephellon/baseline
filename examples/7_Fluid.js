// 7_Fluid.js: water in the console, drawn with Braille dots. It also shows the
// difference between baseline's two ways of running a file. Run it as it is,
//
//   xscript examples\7_Fluid.js [scene.txt] [seconds]
//
// and baseline interprets it, reading and running each step itself: a frame
// every several seconds. Compile it first, and run the compiled copy,
//
//   xscript //C //R examples\7_Fluid.js [scene.txt] [seconds]
//
// and the same code runs as JScript itself, a hundred times faster or more:
// the water flows. (Without xscript: `cscript //nologo run.js examples\7_Fluid.js`,
// or `cscript //nologo compile.js examples\7_Fluid.js` and then `cscript //nologo
// run.js examples\dist\7_Fluid.js`.) The line under the picture says which way
// it runs, and how fast.
//
// A scene is a text file: `#` is a wall, any other character is water, and a
// space is empty. Without one, a block of water falls in a tank. It runs for 60
// seconds, or as many as you give; Ctrl+C stops it sooner. Make the window at
// least 80 by 26.
//
// After Yusuke Endoh's fluid simulator, a winner of the International Obfuscated
// C Code Contest in 2012 (https://github.com/ioccc-src/winner/tree/master/2012/endoh1),
// and like it, under the Creative Commons Attribution-ShareAlike 4.0 license
// (https://creativecommons.org/licenses/by-sa/4.0/). This is the same method,
// written out to be read.
//
// The method is smoothed-particle hydrodynamics: the water is a crowd of
// particles. Each turn, every particle adds up how crowded it is near it (its
// density), is pushed away from crowds and toward the speed of its neighbors (its
// pressure and viscosity), falls (gravity), and moves.

// The program only does arithmetic on numbers, so baseline's assists, the checks
// that let operators take objects and BigInts, can go: compiled, the arithmetic
// then runs at JScript's own speed.
"ban assists";

// How strongly gravity pulls, crowds push apart, and neighbors drag each other
// along: the original's values. Try others.
const GRAVITY   = 1
    , PRESSURE  = 4
    , VISCOSITY = 8;

// Particles closer than this act on each other.
const REACH = 2;

// The picture: 80 columns and 25 rows of characters, and the time a frame takes
// at the least, in milliseconds.
const COLUMNS  = 80
    , ROWS     = 25
    , FRAME_MS = 12;

// The picture is drawn from points, one in the middle of each character cell's
// place, and each cell shows which of the four points at its corners are lit:
// 1 the top left, 2 the top right, 4 the bottom left and 8 the bottom right; the
// glyph for a cell is the one at their sum. A wall lights the point nearest it;
// water lights every point within WATER_REACH of it, so water that has spread
// out, its particles a little more than a cell apart, still looks whole.
const WATER_REACH = 1.4;

// The glyphs are Braille with eight dots, two columns of four, so a full cell
// (⣿) has every dot and cells next to each other join up. One corner is the two
// dots in its quarter, and two on a side are that half; two across from each
// other fill the cell, as the water between them would, and three fill all but
// the dot farthest into the empty corner.
const GLYPHS = Array.from(" ⠃⠘⠛⡄⡇⣿⡿⢠⣿⢸⢿⣤⣷⣾⣿");

// The colors: the walls keep the window's own (grey, as a rule), and the water is
// bright blue. A point a wall lights is the wall's, even with water on it, and a
// cell with any water's point is the water's color; so a wall shows in grey on
// its other side, in the cells that share its points.
const WALL_COLOR  = '\x1b[39m'
    , WATER_COLOR = '\x1b[94m';

// The scene when none is given: water held up on the left of a tank, about to
// fall, with a step on the floor. A bigger scene runs more slowly: each
// particle costs time every turn.
const SCENE = [
    @"#            __  ___ _                      _ _           ___  __             #",
    @"#           / /#|  _| |                   #| (_)         |_  |#\ \            #",
    @"#          | | #| | | |__   __ _ ___  ___ #| |_ _ __   ___ | |# | |           #",
    @"#         / /  #| | | '_ \ / _' / __|/ _ \#| | | '_ \ / _ \| |#  \ \          #",
    @"#         \ \  #| | | |_) | (_| \__ \  __/#| | | | | |  __/| |#  / /          #",
    @"#          | | #| |_|_.__/ \__,_|___/\___|#|_|_|_| |_|\___|| |# | |           #",
    @"#           \_\#|___|                                    |___|#/_/            #",
    @"#                                                                             #",
    @"###############################################################################",
].join('\n');

// The particles, one entry each in these lists: where they are (x across, in
// columns; y down, in half rows, so a character cell is two particles tall),
// how fast they move, the force on them, their density, and whether they are
// wall (1), which never moves.
const x = [], y = [], vx = [], vy = [], fx = [], fy = [], density = [], wall = [];

// Finding neighbors: the field is cut into squares REACH wide, and each square
// lists its particles (head is a square's first, next the one after each, and
// square the one each particle is in), so a particle looks only at the squares
// around its own. Particles that fall far out of the field are left out.
const GRID_LEFT = -20, GRID_TOP = -40, GRID_COLUMNS = 60, GRID_ROWS = 70;
const head = [], next = [], square = [];

// The pairs of particles within REACH of each other, found once a turn: the
// first and second of each, how far apart (dx, dy), and their weight, which is
// -1 for two in the same place and 0 at REACH. Two walls nearby make no pair:
// they only add to each other's density, which findPairs does at once.
const pairFirst = [], pairSecond = [], pairDX = [], pairDY = [], pairWeight = [];
let pairs = 0;

// Each pair is found once: a particle pairs with those after it in its own
// square's list, and with every particle in the four squares to its right and
// below (right, below left, below, below right); the other four neighbors find
// it in turn.
const AHEAD_COLUMN = [1, -1, 0, 1]
    , AHEAD_ROW    = [0, 1, 1, 1];

// The functions below are arrow functions, made after the lists they use. That
// matters for speed: compiled, a function declaration is made where its scope
// starts, so it might run before a const or let is set, and each of its reads
// of one is checked; a function made after them needs no check.

/*
 * addScene
 * Makes the particles of a scene: two for each character that is not a space,
 * one above the other.
 */
const addScene = (text) => {
    const lines = text.split(/\r?\n/);

    rows: for(let row = 0; row < lines.length; ++row) {
        columns: for(let column = 0; column < lines[row].length; ++column) {
            const char = lines[row].charAt(column);

            if(char <= ' ')
                continue columns;

            halves: for(let half = 0; half < 2; ++half) {
                x.push(column);
                y.push(row * 2 + half);
                vx.push(0);
                vy.push(0);
                fx.push(0);
                fy.push(0);
                density.push(0);
                wall.push(char === '#' ? 1 : 0);
            } // :halves
        } // :columns
    } // :rows
};

// A note on speed, for the three functions below: compiled, each read or write
// of a list's entry checks for a getter or setter there, which costs about as
// much as the arithmetic. So each entry is read once into a name, and the work
// is done on the names.

/*
 * buildGrid
 * Puts each particle in the list of its square, and starts its density: a
 * particle counts itself (its weight with itself is -1, squared), and a wall
 * nine more, so the water keeps off it.
 */
const buildGrid = () => {
    const count = x.length;

    for(let cell = 0; cell < GRID_COLUMNS * GRID_ROWS; ++cell)
        head[cell] = -1;

    particles: for(let index = 0; index < count; ++index) {
        const left   = x[index]
            , top    = y[index]
            , column = ((left - GRID_LEFT) / REACH) | 0
            , row    = ((top - GRID_TOP) / REACH) | 0;

        density[index] = 1 + 9 * wall[index];
        next[index] = -1;
        square[index] = -1;

        if(left < GRID_LEFT || top < GRID_TOP || column >= GRID_COLUMNS || row >= GRID_ROWS)
            continue particles;

        const cell = row * GRID_COLUMNS + column;

        square[index] = cell;
        next[index] = head[cell];
        head[cell] = index;
    } // :particles
};

/*
 * findPairs
 * The pairs of the turn, from each particle's own square and the four ahead,
 * and the densities: each neighbor adds its weight squared.
 */
const findPairs = () => {
    const count = x.length;
    let found = 0;

    particles: for(let first = 0; first < count; ++first) {
        const cell = square[first];

        if(cell < 0)
            continue particles;

        const column = cell % GRID_COLUMNS
            , row    = (cell / GRID_COLUMNS) | 0
            , x1     = x[first]
            , y1     = y[first]
            , wall1  = wall[first];
        let crowd = 0;

        // Side -1 is the particle's own square, from the one after it.
        sides: for(let side = -1; side < 4; ++side) {
            let second = next[first];

            if(side >= 0) {
                const c = column + AHEAD_COLUMN[side]
                    , r = row + AHEAD_ROW[side];

                if(c < 0 || c >= GRID_COLUMNS || r >= GRID_ROWS)
                    continue sides;

                second = head[r * GRID_COLUMNS + c];
            }

            others: for(; second >= 0; second = next[second]) {
                const dx = x1 - x[second]
                    , dy = y1 - y[second]
                    , squared = dx * dx + dy * dy;

                if(squared > REACH * REACH)
                    continue others;

                const weight = Math.sqrt(squared) / REACH - 1;

                crowd += weight * weight;
                density[second] += weight * weight;

                if(wall1 && wall[second])
                    continue others;

                pairFirst[found]  = first;
                pairSecond[found] = second;
                pairDX[found]     = dx;
                pairDY[found]     = dy;
                pairWeight[found] = weight;
                ++found;
            } // :others
        } // :sides

        density[first] += crowd;
    } // :particles

    pairs = found;
};

/*
 * step
 * One turn: the densities, then the forces, then each particle moves.
 */
const step = () => {
    const count = x.length;

    buildGrid();
    findPairs();

    // Forces: gravity, then from each neighbor, pressure (apart, when the two
    // together are denser than 3) and viscosity (toward its speed). What one of
    // a pair feels, the other feels the other way, over its own density.
    for(let index = 0; index < count; ++index) {
        fx[index] = 0;
        fy[index] = GRAVITY;
    }

    for(let pair = 0; pair < pairs; ++pair) {
        const first  = pairFirst[pair]
            , second = pairSecond[pair]
            , weight = pairWeight[pair]
            , rho1   = density[first]
            , rho2   = density[second]
            , push   = (3 - rho1 - rho2) * PRESSURE
            , ax     = weight * (pairDX[pair] * push + (vx[first] - vx[second]) * VISCOSITY)
            , ay     = weight * (pairDY[pair] * push + (vy[first] - vy[second]) * VISCOSITY);

        fx[first] += ax / rho1;
        fy[first] += ay / rho1;
        fx[second] -= ax / rho2;
        fy[second] -= ay / rho2;
    }

    // Moving: the force changes the speed, the speed the place. Walls stay.
    moving: for(let index = 0; index < count; ++index) {
        if(wall[index])
            continue moving;

        const speedX = vx[index] + fx[index] / 10
            , speedY = vy[index] + fy[index] / 10;

        vx[index] = speedX;
        vy[index] = speedY;
        x[index] += speedX;
        y[index] += speedY;
    } // :moving
};

/*
 * picture
 * The particles as text. The point at (column, row) stands for the place of
 * the cell up and left of it, centered at (column - 0.5, row * 2 - 1) in the
 * particles' units; a wall lights the point of the place it is in, and water
 * every point within WATER_REACH. Each cell then shows the glyph for its four
 * corner points, in the water's color if any is the water's; the color is
 * written only where it changes.
 */

// Each point: 0 dark, 1 lit by a wall, 3 lit by water (2 is the water's bit).
const lit = [];

// The points the walls light. Walls never move, so these are found once, and
// lit after the water, over it.
const wallPoints = [];

/*
 * findWallPoints
 * The points of the walls: each lights the point of the place it is in.
 */
const findWallPoints = () => {
    const width = COLUMNS + 1;

    particles: for(let index = 0; index < x.length; ++index) {
        const column = x[index] | 0
            , row    = (y[index] / 2) | 0
            , point  = (row + 1) * width + column + 1;

        if(!wall[index] || column < 0 || column >= COLUMNS || row < 0 || row >= ROWS - 1)
            continue particles;

        // A wall's two halves light the same point.
        if(wallPoints[wallPoints.length - 1] !== point)
            wallPoints.push(point);
    } // :particles
};

const picture = () => {
    const width = COLUMNS + 1;
    let out = '';

    for(let point = 0; point < width * (ROWS + 1); ++point)
        lit[point] = 0;

    particles: for(let index = 0; index < x.length; ++index) {
        const left = x[index]
            , top  = y[index];

        if(wall[index])
            continue particles;

        // The points near enough: the columns and rows around it (| 0 drops the
        // fraction, which may take one more than needed), then the distance.
        let fromColumn = (left - WATER_REACH + 0.5) | 0
            , toColumn = (left + WATER_REACH + 0.5) | 0
            , fromRow  = ((top - WATER_REACH + 1) / 2) | 0
            , toRow    = ((top + WATER_REACH + 1) / 2) | 0;

        if(fromColumn < 0)
            fromColumn = 0;

        if(toColumn > COLUMNS)
            toColumn = COLUMNS;

        if(fromRow < 0)
            fromRow = 0;

        if(toRow > ROWS - 1)
            toRow = ROWS - 1;

        for(let row = fromRow; row <= toRow; ++row) {
            const dy = row * 2 - 1 - top;

            for(let column = fromColumn; column <= toColumn; ++column) {
                const dx = column - 0.5 - left;

                if(dx * dx + dy * dy <= WATER_REACH * WATER_REACH)
                    lit[row * width + column] = 3;
            }
        }
    } // :particles

    for(let wallPoint = 0; wallPoint < wallPoints.length; ++wallPoint)
        lit[wallPoints[wallPoint]] = 1;

    // A wall one point thin, with water on both sides of it, shares its points
    // only with cells that have water too, and would go blue; so the water's
    // point on its left (or above it) is drawn as the wall's.
    for(let wallPoint = 0; wallPoint < wallPoints.length; ++wallPoint) {
        const point = wallPoints[wallPoint];

        if(lit[point - 1] === 3 && lit[point + 1] === 3)
            lit[point - 1] = 1;

        if(lit[point - width] === 3 && lit[point + width] === 3)
            lit[point - width] = 1;
    }

    // The color so far: none, at first, since the last frame's may be either.
    let color = '';

    for(let row = 0; row < ROWS; ++row) {
        for(let column = 0; column < COLUMNS; ++column) {
            const point   = row * width + column
                , a       = lit[point]
                , b       = lit[point + 1]
                , c       = lit[point + width]
                , d       = lit[point + width + 1]
                , corners = (a & 1) | (b & 1) << 1 | (c & 1) << 2 | (d & 1) << 3;

            if(corners !== 0) {
                const hue = (a | b | c | d) & 2 ? WATER_COLOR : WALL_COLOR;

                if(hue !== color) {
                    out += hue;
                    color = hue;
                }
            }

            out += GLYPHS[corners];
        }

        out += '\n';
    }

    // ESC [0m: the status line, and whatever follows, in the window's colors.
    return out + '\x1b[0m';
};

/*
 * readText
 * A text file's contents, as UTF-8.
 */
const readText = (path) => {
    const stream = new ActiveXObject("ADODB.Stream");

    stream.Type = 2;
    stream.Charset = "utf-8";
    stream.Open();
    stream.LoadFromFile(path);

    const text = stream.ReadText();

    stream.Close();

    return text;
};

// run.js puts this file's path first; its own arguments follow.
const args    = [...WScript.Arguments].slice(1)
    , scene   = args.length > 0 && !/^\d+$/.test(args[0]) ? readText(args[0]) : SCENE.slice(1)
    , seconds = Number(args.find((arg) => /^\d+$/.test(arg)) ?? 60)
    , out     = WScript.StdOut
    , ESC     = '\x1b';

// Which way this file runs: baseline.debug.functionInfo describes a function
// the interpreter made, and has nothing to say of a compiled one.
const interpreted = baseline.debug.functionInfo(readText) !== null
    , MODE        = interpreted ? "Interpreted" : "Compiled";

/*
 * status
 * The line under the picture: which way the file runs, and how many frames a
 * second so far; interpreted, how to run it compiled.
 */
const status = (frames, elapsed) => {
    const rate = frames * 1000 / Math.max(elapsed, 1);

    if(frames === 0)
        return MODE + ": working out the first turn";

    return MODE + ": " + (rate < 10 ? rate.toFixed(1) : Math.round(rate)) + " frames a second, " + x.length + " particles" + (interpreted ? ". Compiled: xscript //C //R" : "");
};

addScene(scene);
findWallPoints();

// Clear the window once, then draw each frame over the last, from the top,
// with the status under it (ESC [K clears the rest of its line).
out.Write(ESC + '[2J');

const started = Date.now();
let frames = 0;

frames: while(Date.now() - started < seconds * 1000) {
    const begun = Date.now();

    out.Write(ESC + '[H' + picture() + status(frames, begun - started) + ESC + '[K');
    step();
    ++frames;

    if(Date.now() - begun < FRAME_MS)
        WScript.Sleep(FRAME_MS - (Date.now() - begun));
} // :frames

out.WriteLine('');
out.WriteLine(MODE + ": " + frames + " frames in " + Math.round((Date.now() - started) / 1000) + " seconds");
