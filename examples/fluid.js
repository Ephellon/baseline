// fluid.js: water in the console, drawn with Braille dots. It does a lot of
// arithmetic, so compile it and run the compiled copy:
//
//   xscript //C //R examples\fluid.js [scene.txt] [seconds]
//
// (or `cscript //nologo compile.js examples\fluid.js`, then `cscript //nologo
// run.js examples\dist\fluid.js`). A scene is a text file: `#` is a wall, any
// other character is water, and a space is empty. Without one, a block of water
// falls in a tank. It runs for 60 seconds, or as many as you give; Ctrl+C stops
// it sooner. Make the window at least 80 by 25.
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

// The picture: 79 columns and 25 rows of characters, and the time a frame takes
// at the least, in milliseconds.
const COLUMNS  = 79
    , ROWS     = 25
    , FRAME_MS = 12;

// Each character cell shows the particles near its four corners: 1 is the top
// left, 2 the top right, 4 the bottom left and 8 the bottom right, and the glyph
// for a cell is the one at the sum of its corners. A Braille cell has dots in
// those places.
const GLYPHS = Array.from(" ⠁⠈⠉⠄⠇⠌⠏⠠⠡⠸⠹⠤⠧⠼⠿");

// The scene when none is given: water held up on the left of a tank, about to
// fall, with a step on the floor. A bigger scene runs more slowly: each
// particle costs time every turn.
const SCENE = `
#                                               #
#                                               #
#~~~~~~~~~~~~                                   #
#~~~~~~~~~~~~                                   #
#~~~~~~~~~~~~                                   #
#~~~~~~~~~~~~                                   #
#~~~~~~~~~~~~                                   #
#~~~~~~~~~~~~                                   #
#~~~~~~~~~~~~                 ##                #
#~~~~~~~~~~~~                 ##                #
#~~~~~~~~~~~~                 ##                #
#################################################`;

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
 * The particles as text: each one marks the corners it sits between, of the
 * four cells around it, and each cell shows the glyph for its corners.
 */
const corners = [];

const picture = () => {
    const width = COLUMNS + 1;
    let out = '';

    for(let cell = 0; cell < width * ROWS; ++cell)
        corners[cell] = 0;

    for(let index = 0; index < x.length; ++index) {
        const column = x[index] | 0
            , row    = (y[index] / 2) | 0;

        if(column >= 0 && column < COLUMNS && row >= 0 && row < ROWS - 2) {
            const cell = row * width + column;

            corners[cell] |= 8;
            corners[cell + 1] |= 4;
            corners[cell + width] |= 2;
            corners[cell + width + 1] |= 1;
        }
    }

    for(let row = 0; row < ROWS; ++row) {
        for(let column = 0; column < COLUMNS; ++column)
            out += GLYPHS[corners[row * width + column]];

        out += '\n';
    }

    return out;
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

addScene(scene);

// Clear the window once, then draw each frame over the last, from the top.
out.Write(ESC + '[2J');

const started = Date.now();
let frames = 0;

frames: while(Date.now() - started < seconds * 1000) {
    const begun = Date.now();

    out.Write(ESC + '[H' + picture());
    step();
    ++frames;

    if(Date.now() - begun < FRAME_MS)
        WScript.Sleep(FRAME_MS - (Date.now() - begun));
} // :frames

out.WriteLine(x.length + " particles, " + frames + " frames, " + Math.round(frames * 1000 / (Date.now() - started)) + " a second");
