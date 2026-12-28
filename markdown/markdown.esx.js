// markdown.esx.js
// Renders Markdown for the console: headings, paragraphs, lists, blockquotes,
// fenced code, tables and inline emphasis, links and code spans, drawn with
// box-drawing characters and SGR colors when the sink says the window shows
// them, and as plain wrapped text otherwise. It needs the console folder (for
// its escape sequences) and the highlight folder (for its colors) beside it.
//
// It follows the console module's shape: a document is printed through a
// sink, { write(text), clear(), colors, width }, so where output goes is the
// host's choice: hostSink() writes to cscript's standard output, bufferSink()
// keeps documents in memory. Importing this module installs a markdown
// namespace on the global object when the host has none.
//
//   import { render } from '../markdown/markdown.esx.js';
//   WScript.Echo(render(source, { width: 96 }));
//
//   import '../markdown/markdown.esx.js';   // installs globalThis.markdown
//   markdown.print(source);
//
// Supported Markdown: ATX and setext headings, paragraphs (with hard
// breaks), bullet, ordered and task lists, blockquotes, fenced and indented
// code, thematic breaks, GFM pipe tables, inline and reference links,
// images (shown as [image: alt (src)]), autolinks, code spans, bold, italic,
// strikethrough, backslash escapes, HTML entities, and tags (dropped, their
// text kept). Widths count visible characters: escape sequences are free,
// box-drawing characters count one, and wide characters such as emoji count
// one too, so a table holding them may come out a column narrow. Printed
// text fits the console window: hostSink() asks `mode con` how wide it is
// (screenWidth), a width option overrides that, and render() and a window
// that cannot be asked use 96 columns. Fenced code is syntax-highlighted for
// the fifteen languages in syntax/ (see syntax/index.esx.js).

import { ESC, paint, visibleLength } from '../console/ansi.esx.js';
import { highlightCode, LANGUAGES } from './syntax/index.esx.js';

// The heading styles, by level: white, cyan, yellow, blue, magenta, green,
// all bold.
const HEADING_STYLES = { 1: '1;97', 2: '1;36', 3: '1;33', 4: '1;34', 5: '1;35', 6: '1;32' };

const FENCE_START = /^\s{0,3}(`{3,}|~{3,})(.*)$/;
const FENCE_END = /^\s{0,3}(`{3,}|~{3,})\s*$/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*$/;
const THEMATIC_BREAK = /^\s{0,3}((-\s*){3,}|(\*\s*){3,}|(_\s*){3,})$/;
const BLOCKQUOTE = /^\s{0,3}>\s?/;
const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const REFERENCE = /^\s{0,3}\[([^\]]+)\]:\s*(?:<([^>]+)>|(\S+))/;

// Placeholders stand in for text an inline pass must not reinterpret (code
// spans, escapes, images, autolinks) until the last pass restores them.
const STORE_OPEN = '\uE000';
const STORE_CLOSE = '\uE001';
const PIPE_PLACEHOLDER = '\uE002';

/*
 * styled
 * Applies an SGR style when the context shows colors.
 */
function styled(ctx /*:object*/, text /*:string*/, parameters /*:string*/) /*:string*/ {
    return ctx.colors && parameters ? paint(text, parameters) : text;
}

/*
 * normalizeLabel
 * A reference label as it is looked up: trimmed, lower case, and runs of
 * whitespace collapsed to one space.
 */
function normalizeLabel(label /*:string*/) /*:string*/ {
    return label.trim().toLowerCase().replace(/\s+/g, ' ');
}

/*
 * skipFrontMatter
 * Drops a YAML front matter block (a first line of --- up to the next ---
 * or ...) when the document has one, and returns the remaining lines.
 */
function skipFrontMatter(lines /*:Array*/) /*:Array*/ {
    if(lines.length === 0 || lines[0].trim() !== '---')
        return lines;

    closing: for(let index = 1; index < lines.length; ++index) {
        const trimmed = lines[index].trim();

        if(trimmed === '---' || trimmed === '...')
            return lines.slice(index + 1);
    } // :closing

    return lines;
}

/*
 * collectReferences
 * Takes the link reference definitions out of the lines (outside fenced
 * code) and returns them as a null-prototype map from normalized label to
 * destination, with the definition lines blanked.
 */
function collectReferences(lines /*:Array*/) /*:object*/ {
    const refs = Object.create(null);
    const kept = [];
    let fence = null;

    scanning: for(const line of lines) {
        const start = FENCE_START.exec(line);

        if(fence !== null) {
            kept.push(line);

            const end = FENCE_END.exec(line);

            if(end && end[1].charAt(0) === fence)
                fence = null;

            continue scanning;
        }

        if(start) {
            fence = start[1].charAt(0);
            kept.push(line);

            continue scanning;
        }

        const definition = REFERENCE.exec(line);

        if(definition) {
            refs[normalizeLabel(definition[1])] = definition[2] !== void null ? definition[2] : definition[3];
            kept.push('');

            continue scanning;
        }

        kept.push(line);
    } // :scanning

    return { refs, lines: kept };
}

/*
 * decodeEntities
 * Replaces the named and numeric character references a document uses
 * (&lt;, &amp;, &#169;, &#xA9;, ...) with the characters they name. An
 * out-of-range number becomes U+FFFD.
 */
function decodeEntities(text /*:string*/) /*:string*/ {
    return text.replace(/&(#x[0-9A-Fa-f]+|#\d+|lt|gt|amp|quot|apos|nbsp);/g, function($0, $1, $$, $_) {
        switch($1) {
            case 'lt': {
                return '<'
            }
            case 'gt': {
                return '>'
            }
            case 'amp': {
                return '&'
            }
            case 'quot': {
                return '"'
            }
            case 'apos': {
                return "'"
            }
            case 'nbsp': {
                return ' '
            }
            default: {
                const code = $1.charAt(1) === 'x' || $1.charAt(1) === 'X'
                    ? parseInt($1.slice(2), 16)
                    : parseInt($1.slice(1), 10);

                return code >= 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : '\uFFFD';
            }
        } // :switch $1
    });
}

/*
 * breakWord
 * Splits one word longer than width into pieces of at most width visible
 * characters, copying escape sequences whole (they take no space). The
 * last piece is returned short, for the caller to keep filling.
 */
function breakWord(word /*:string*/, width /*:number*/) /*:Array*/ {
    const pieces = [];
    let current = ''
        , currentWidth = 0
        , index = 0;

    splitting: while(index < word.length) {
        const sequence = /^\x1B(?:\[[0-?]*[ -\/]*[@-~]|\][^\x07\x1B]*(?:\x07|\x1B\\)?|[ -\/]*[0-~])/.exec(word.slice(index));

        if(sequence) {
            current += sequence[0];
            index += sequence[0].length;

            continue splitting;
        }

        if(currentWidth >= width) {
            pieces.push(current);
            current = '';
            currentWidth = 0;
        }

        const character = String.fromCodePoint(word.codePointAt(index));

        current += character;
        currentWidth += 1;
        index += character.length;
    } // :splitting

    if(current !== '' || pieces.length === 0)
        pieces.push(current);

    return pieces;
}

/*
 * wrapLine
 * Wraps one line of (possibly styled) text to the given widths: the first
 * line gets firstWidth columns, later lines restWidth. Words longer than a
 * line are broken by breakWord.
 */
function wrapLine(text /*:string*/, firstWidth /*:number*/, restWidth /*:number*/) /*:Array*/ {
    if(restWidth === void null)
        restWidth = firstWidth;

    const lines = [];
    let current = ''
        , limit = Math.max(1, firstWidth);

    wording: for(const word of text.split(' ')) {
        if(word === '')
            continue wording;

        const wordWidth = visibleLength(word);

        if(current !== '' && visibleLength(current) + 1 + wordWidth <= limit) {
            current += ' ' + word;

            continue wording;
        }

        if(current !== '') {
            lines.push(current);
            current = '';
            limit = Math.max(1, restWidth);
        }

        if(wordWidth <= limit) {
            current = word;

            continue wording;
        }

        const pieces = breakWord(word, limit);

        pieces: for(const piece of pieces.slice(0, -1))
            lines.push(piece);

        current = pieces[pieces.length - 1];
        limit = Math.max(1, restWidth);
    } // :wording

    if(current !== '' || lines.length === 0)
        lines.push(current);

    return carryStyles(lines);
}

/*
 * carryStyles
 * Makes each wrapped line stand alone: a style still open at a line's end is
 * reset there and set again at the start of the next, so a link or code span
 * broken across lines keeps its color on both, and nothing printed after a
 * line (a table's border, the next line's prefix) takes it.
 */
function carryStyles(lines /*:Array*/) /*:Array*/ {
    let open = '';

    return lines.map(function(line) {
        const text = open + line;

        line.replace(/\x1B\[([0-9;:]*)m/g, function($0, $1, $$, $_) {
            open = /^0*$/.test($1) ? '' : open + $0;

            return $0;
        });

        return open === '' ? text : text + ESC + '[0m';
    });
}

/*
 * wrappedLines
 * Wraps text to a total width and prefixes the lines: the first with
 * firstPrefix, the rest with restPrefix (a list item's hanging indent).
 */
function wrappedLines(text /*:string*/, width /*:number*/, firstPrefix /*:string*/, restPrefix /*:string*/) /*:Array*/ {
    const first = Math.max(1, width - visibleLength(firstPrefix))
        , rest = Math.max(1, width - visibleLength(restPrefix));

    return wrapLine(text, first, rest).map(function(line, index) {
        return (index === 0 ? firstPrefix : restPrefix) + line;
    });
}

/*
 * renderLink
 * A link's text in the link style (underlined cyan), with its destination
 * after it in dim parentheses when the destination adds information and is
 * not a bare fragment. The text's own Markdown is left for the emphasis
 * pass, which styles inside the color and keeps the color after each reset.
 */
function renderLink(ctx /*:object*/, text /*:string*/, destination /*:string*/) /*:string*/ {
    const shown = destination && destination !== text && destination.charAt(0) !== '#'
        ? ' ' + styled(ctx, '(' + destination + ')', '2')
        : '';

    return styled(ctx, text, '4;36') + shown;
}

/*
 * inline
 * Renders one piece of inline Markdown. Code spans, escapes, images and
 * autolinks are stashed first so nothing inside them is reinterpreted;
 * links are rendered next (their text is left for the emphasis pass); then
 * HTML comments and tags are dropped, emphasis is applied, entities are
 * decoded, and the stash is restored.
 */
function inline(ctx /*:object*/, text /*:string*/) /*:string*/ {
    const store = [];
    const stash = function(value /*:string*/) /*:string*/ {
        store.push(value);

        return STORE_OPEN + (store.length - 1) + STORE_CLOSE;
    };

    // Backslash escapes of punctuation are literal characters.
    text = text.replace(/\\([\\`*{}\[\]()#+\-.!_>~|])/g, function($0, $1, $$, $_) {
        return stash($1);
    });

    // Code spans: their content is literal, styled as code.
    text = text.replace(/(`+)([\s\S]*?)\1/g, function($0, $1, $2, $$, $_) {
        let code = $2.replace(/\n/g, ' ');

        if(true
            && code.length > 1
            && code.charAt(0) === ' '
            && code.charAt(code.length - 1) === ' '
            && code.trim() !== ''
        )
            code = code.slice(1, -1);

        return stash(styled(ctx, code, '36'));
    });

    // Images have no picture in a terminal: [image: alt (source)].
    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+[^)]*)?\)/g, function($0, $1, $2, $$, $_) {
        return stash(styled(ctx, '[image: ' + $1 + ($1 ? ' ' : '') + '(' + $2 + ')]', '2'));
    });
    text = text.replace(/!\[([^\]]*)\]\[([^\]]*)\]/g, function($0, $1, $2, $$, $_) {
        const destination = ctx.refs[normalizeLabel($2 || $1)];

        return destination === void null
            ? $0
            : stash(styled(ctx, '[image: ' + $1 + ($1 ? ' ' : '') + '(' + destination + ')]', '2'));
    });

    // Links: inline, then full and collapsed references, then autolinks,
    // then shortcut references (only when a definition matches). A link
    // rendered already holds escape sequences (ESC [ 4;36m), whose [ the
    // later passes must not take for a link's own.
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+[^)]*)?\)/g, function($0, $1, $2, $$, $_) {
        return renderLink(ctx, $1, $2);
    });
    text = text.replace(/(?<!\x1B)\[([^\]]+)\]\[([^\]]*)\]/g, function($0, $1, $2, $$, $_) {
        const destination = ctx.refs[normalizeLabel($2 || $1)];

        return destination === void null ? $0 : renderLink(ctx, $1, destination);
    });
    text = text.replace(/<((?:[A-Za-z][A-Za-z0-9+.-]*):\/\/[^>\s]+)>/g, function($0, $1, $$, $_) {
        return stash(styled(ctx, $1, '4;36'));
    });
    text = text.replace(/<([\w.+-]+@[\w-]+(?:\.[\w-]+)+)>/g, function($0, $1, $$, $_) {
        return stash(styled(ctx, $1, '4;36'));
    });
    text = text.replace(/(?<!\x1B)\[([^\]]+)\]/g, function($0, $1, $$, $_) {
        const destination = ctx.refs[normalizeLabel($1)];

        return destination === void null ? $0 : renderLink(ctx, $1, destination);
    });

    // HTML comments and tags go; their text stays. This runs before
    // entities are decoded, so &lt;n&gt; is not mistaken for a tag.
    text = text.replace(/<!--[\s\S]*?-->/g, '');
    text = text.replace(/<\/?[A-Za-z][^>\n]*>/g, '');

    // Emphasis, applied until nothing changes: triple first (bold italic),
    // then bold, strikethrough and italic. Underscore emphasis needs a
    // non-word character before it, so snake_case words are left alone.
    let previous = null;
    let rounds = 0;

    emphasizing: while(text !== previous && rounds++ < 10) {
        previous = text;
        text = text.replace(/\*\*\*([^*]+)\*\*\*/g, function($0, $1, $$, $_) { return styled(ctx, $1, '1;3'); });
        text = text.replace(/___([^_]+)___/g, function($0, $1, $$, $_) { return styled(ctx, $1, '1;3'); });
        text = text.replace(/\*\*([^*]+)\*\*/g, function($0, $1, $$, $_) { return styled(ctx, $1, '1'); });
        text = text.replace(/__([^_]+)__/g, function($0, $1, $$, $_) { return styled(ctx, $1, '1'); });
        text = text.replace(/~~([^~]+)~~/g, function($0, $1, $$, $_) { return styled(ctx, $1, '9'); });
        text = text.replace(/\*([^*\s][^*]*?)\*/g, function($0, $1, $$, $_) { return styled(ctx, $1, '3'); });
        text = text.replace(/(^|[^A-Za-z0-9_])_([^_]+?)_([^A-Za-z0-9_]|$)/g, function($0, $1, $2, $3, $$, $_) {
            return $1 + styled(ctx, $2, '3') + $3;
        });
    } // :emphasizing

    text = decodeEntities(text);

    // A stashed value can itself hold placeholders -- an escaped \| or \\
    // inside a code span, say -- and one replace does not rescan its own
    // replacements, so restore until none are left. Without this the
    // private-use placeholders leak into the output as diamond glyphs.
    let restored = null;
    let restores = 0;

    restoring: while(text !== restored && restores++ < 20) {
        restored = text;
        text = text.replace(/\uE000(\d+)\uE001/g, function($0, $1, $$, $_) {
            const value = store[Number($1)];

            return value === void null ? $0 : value;
        });
    } // :restoring

    return text;
}

/*
 * splitTableRow
 * One table row as its cells: outer pipes dropped, \| kept as a pipe in
 * its cell, each cell trimmed.
 */
function splitTableRow(line /*:string*/) /*:Array*/ {
    let text = line.trim().replace(/\\\|/g, PIPE_PLACEHOLDER);

    if(text.charAt(0) === '|')
        text = text.slice(1);

    if(text.charAt(text.length - 1) === '|')
        text = text.slice(0, -1);

    return text.split('|').map(function(cell) {
        return cell.trim().replace(/\uE002/g, '\\|');
    });
}

/*
 * tableAlignments
 * Whether a line is a table's separator row (--- per column, with optional
 * alignment colons), and if so, the alignment of each column: 'left',
 * 'right' or 'center'. Returns null when it is not.
 */
function tableAlignments(line /*:string*/) /*:Array*/ {
    const cells = splitTableRow(line);
    const alignments = [];

    checking: for(const cell of cells) {
        if(!/^:?-+:?$/.test(cell))
            return null;

        alignments.push(cell.charAt(0) === ':' && cell.charAt(cell.length - 1) === ':' ? 'center' : cell.charAt(cell.length - 1) === ':' ? 'right' : 'left');
    } // :checking

    return alignments;
}

/*
 * isTableStart
 * Whether the lines at index are a table's first two rows.
 */
function isTableStart(lines /*:Array*/, index /*:number*/) /*:boolean*/ {
    if(index + 1 >= lines.length || lines[index].trim().indexOf('|') < 0)
        return false;

    const alignments = tableAlignments(lines[index + 1]);

    return alignments !== null && alignments.length === splitTableRow(lines[index]).length;
}

/*
 * padCell
 * Pads one wrapped table cell line to its column width, on the side the
 * column's alignment says, counting visible characters only.
 */
function padCell(text /*:string*/, width /*:number*/, alignment /*:string*/) /*:string*/ {
    const missing = width - visibleLength(text);

    if(missing <= 0)
        return text;

    if(alignment === 'right')
        return ' '.repeat(missing) + text;

    if(alignment === 'center') {
        const left = Math.floor(missing / 2);

        return ' '.repeat(left) + text + ' '.repeat(missing - left);
    }

    return text + ' '.repeat(missing);
}

/*
 * renderTable
 * A pipe table as a box-drawn table (as the console module draws its
 * tables): a bordered header, then the rows, with no rules between rows.
 * Column widths start at the widest cell and shrink widest-first until the
 * table fits the context width; cells then wrap onto extra lines.
 */
function renderTable(ctx /*:object*/, header /*:Array*/, rows /*:Array*/, alignments /*:Array*/) /*:Array*/ {
    const columns = header.length;
    const renderedHeader = header.map(function(cell) { return inline(ctx, cell); });
    const renderedRows = rows.map(function(row) {
        const cells = [];

        row: for(let index = 0; index < columns; ++index)
            cells.push(inline(ctx, row[index] === void null ? '' : row[index]));

        return cells;
    });

    const widths = renderedHeader.map(function(cell, column) {
        let width = Math.max(3, visibleLength(cell));

        rows: for(const row of renderedRows)
            width = Math.max(width, visibleLength(row[column]));

        return width;
    });

    const totalWidth = function() {
        return widths.reduce(function(sum, width) { return sum + width + 2; }, 0) + columns + 1;
    };

    shrinking: while(totalWidth() > ctx.width) {
        let widest = -1;

        widths: for(let column = 0; column < columns; ++column) {
            if(widths[column] > 3 && (widest < 0 || widths[column] > widths[widest]))
                widest = column;
        }

        if(widest < 0)
            break shrinking;

        widths[widest] -= 1;
    } // :shrinking

    const bar = styled(ctx, '│', '2');
    const rule = function(left /*:string*/, middle /*:string*/, right /*:string*/) /*:string*/ {
        return styled(ctx, left + widths.map(function(width) { return '─'.repeat(width + 2); }).join(middle) + right, '2');
    };
    /*
     * rowLines
     * A table row's lines: each cell wrapped to its column's width, padded and
     * aligned, the header's in bold.
     */
    const rowLines = function(cells /*:Array*/, isHeader /*:boolean*/) /*:Array*/ {
        const wrapped = cells.map(function(cell, column) {
            return wrapLine(cell, widths[column], widths[column]);
        });
        const height = Math.max.apply(null, wrapped.map(function(cell) { return cell.length; }));
        const lines = [];

        cell: for(let line = 0; line < height; ++line) {
            const parts = wrapped.map(function(cell, column) {
                const padded = padCell(cell[line] === void null ? '' : cell[line], widths[column], alignments[column]);

                return ' ' + (isHeader ? styled(ctx, padded, '1') : padded) + ' ';
            });

            lines.push(bar + parts.join(bar) + bar);
        }

        return lines;
    };

    const lines = [rule('┌', '┬', '┐')].concat(rowLines(renderedHeader, true));
    lines.push(rule('├', '┼', '┤'));

    rows: for(const row of renderedRows)
        lines.push.apply(lines, rowLines(row, false));

    lines.push(rule('└', '┴', '┘'));

    return lines;
}

/*
 * startsBlock
 * Whether the line at index starts a block of its own (so a paragraph or a
 * lazy list continuation ends before it).
 */
function startsBlock(lines /*:Array*/, index /*:number*/) /*:boolean*/ {
    const line = lines[index];

    return FENCE_START.test(line)
        || HEADING.test(line)
        || THEMATIC_BREAK.test(line)
        || BLOCKQUOTE.test(line)
        || LIST_ITEM.test(line)
        || isTableStart(lines, index);
}

/*
 * renderBlocks
 * Renders source lines block by block into printed lines: headings,
 * paragraphs, lists, blockquotes (rendered recursively, with a bar down
 * the side), fenced and indented code, thematic breaks and tables, with a
 * blank line between blocks.
 */
function renderBlocks(lines /*:Array*/, ctx /*:object*/) /*:Array*/ {
    const out = [];
    const ensureBlank = function() {
        if(out.length > 0 && out[out.length - 1] !== '')
            out.push('');
    };
    /*
     * pushFence
     * Adds a fenced code block: its language, then the code, highlighted where the
     * language is known, in a drawn box.
     */
    const pushFence = function(codeLines /*:Array*/, language /*:string*/) {
        ensureBlank();

        if(language)
            out.push(styled(ctx, ` ${language}`, '2'));

        const key = String(language ?? '').trim().toLowerCase().split(/\s+/)[0];
        const supported = language !== '' && LANGUAGES[key] !== void null;
        const highlighted = codeLines.length === 0 ? [] : ctx.colors && ctx.highlight ? highlightCode(codeLines.join('\n'), language, true).split('\n') : codeLines;

        // A drawn box around the code: a header and footer rule whose
        // dashes cover the longest code line (plus its leading space),
        // rounded up to a multiple of eight, but never wider than the page,
        // corners included: a longer line runs past the rules rather than
        // the rules past the window. No side bars, so the code between the
        // rules copies out with only that space to strip.
        const longest = highlighted.reduce((max, code) => Math.max(max, visibleLength(code)), 0);
        const dashes = '─'.repeat(Math.max(1, Math.min(Math.max(8, Math.ceil((longest + 1) / 8) * 8), ctx.width - 2)));

        out.push(styled(ctx, `┌${dashes}┐`, '2'));

        codes: for(const code of highlighted)
            out.push(code === '' ? '' : ` ${supported ? code : styled(ctx, code, '90')}`);

        out.push(styled(ctx, `└${dashes}┘`, '2'));
    };
    const pushHeading = function(level /*:number*/, text /*:string*/) {
        ensureBlank();

        lines: for(const line of wrapLine(inline(ctx, text), ctx.width, ctx.width))
            out.push(styled(ctx, line, HEADING_STYLES[level]));
    };

    let index = 0;

    blocks: while(index < lines.length) {
        const line = lines[index];

        if(/^\s*$/.test(line)) {
            ++index;

            continue blocks;
        }

        // Fenced code.
        const fence = FENCE_START.exec(line);

        if(fence) {
            const character = fence[1].charAt(0);
            const codeLines = [];

            ++index;

            gathering: while(index < lines.length) {
                const end = FENCE_END.exec(lines[index]);

                if(end && end[1].charAt(0) === character) {
                    ++index;

                    break gathering;
                }

                codeLines.push(lines[index]);
                ++index;
            } // :gathering

            pushFence(codeLines, fence[2].trim());

            continue blocks;
        }

        // A heading.
        const heading = HEADING.exec(line);

        if(heading) {
            pushHeading(heading[1].length, heading[2].replace(/\s+#+$/, ''));
            ++index;

            continue blocks;
        }

        // A thematic break.
        if(THEMATIC_BREAK.test(line)) {
            ensureBlank();
            out.push(styled(ctx, '─'.repeat(ctx.width), '2'));
            ++index;

            continue blocks;
        }

        // A blockquote: its lines are rendered as their own document,
        // two columns narrower, with a dim bar down the side.
        if(BLOCKQUOTE.test(line)) {
            const inner = [];

            quoting: while(index < lines.length) {
                if(BLOCKQUOTE.test(lines[index])) {
                    inner.push(lines[index].replace(BLOCKQUOTE, ''));
                    ++index;

                    continue quoting;
                }

                if(true
                    && lines[index].trim() !== ''
                    && !startsBlock(lines, index)
                    && inner.length > 0
                ) {
                    inner.push(lines[index]);
                    ++index;

                    continue quoting;
                }

                break quoting;
            } // :quoting

            const innerCtx = Object.assign({}, ctx, { width: Math.max(10, ctx.width - 2) });
            const bar = styled(ctx, '│', '2');

            ensureBlank();

            rendereds: for(const rendered of renderBlocks(inner, innerCtx))
                out.push(rendered === '' ? bar : bar + ' ' + rendered);

            continue blocks;
        }

        // A table.
        if(isTableStart(lines, index)) {
            const alignments = tableAlignments(lines[index + 1]);
            const header = splitTableRow(line);
            const rows = [];

            index += 2;

            tabling: while(true
                && index < lines.length
                && lines[index].trim() !== ''
                && lines[index].trim().indexOf('|') >= 0
            ) {
                rows.push(splitTableRow(lines[index]));
                ++index;
            } // :tabling

            ensureBlank();
            out.push.apply(out, renderTable(ctx, header, rows, alignments));

            continue blocks;
        }

        // Indented code (only where a block can start, as here).
        if(/^(?: {4}|\t)/.test(line)) {
            const codeLines = [];

            indented: while(index < lines.length) {
                if(/^(?: {4}|\t)/.test(lines[index])) {
                    codeLines.push(lines[index].replace(/^(?: {4}|\t)/, ''));
                    ++index;

                    continue indented;
                }

                if(/^\s*$/.test(lines[index])) {
                    codeLines.push('');
                    ++index;

                    continue indented;
                }

                break indented;
            } // :indented

            while(codeLines.length > 0 && codeLines[codeLines.length - 1] === '')
                codeLines.pop();

            pushFence(codeLines, '');

            continue blocks;
        }

        // A list: items and their (possibly lazy) continuations, until a
        // blank line that no further item follows.
        if(LIST_ITEM.test(line)) {
            const items = [];
            let current = null;

            listing: while(index < lines.length) {
                const itemLine = lines[index];

                if(/^\s*$/.test(itemLine)) {
                    let ahead = index + 1;

                    while(ahead < lines.length && /^\s*$/.test(lines[ahead]))
                        ++ahead;

                    if(ahead < lines.length && LIST_ITEM.test(lines[ahead])) {
                        index = ahead;

                        continue listing;
                    }

                    break listing;
                }

                const item = LIST_ITEM.exec(itemLine);

                // A bullet after a numbered item, or the other way round, at
                // the list's own depth starts a new list.
                if(true
                    && item
                    && items.length > 0
                    && item[1].replace(/\t/g, '  ').length <= items[0].indent
                    && /^\d/.test(item[2]) !== /^\d/.test(items[0].marker)
                )
                    break listing;

                if(item) {
                    current = {
                        indent: item[1].replace(/\t/g, '  ').length
                        , marker: item[2]
                        , text: item[3]
                    };
                    items.push(current);
                } else if(current !== null && !startsBlock(lines, index)) {
                    current.text += ' ' + itemLine.trim()
                } else {
                    break listing
                }

                ++index;
            } // :blocks | listing

            ensureBlank();

            entries: for(const entry of items) {
                let text = entry.text.trim();
                const checkbox = /^\[([ xX])\]\s+/.exec(text);

                if(checkbox) {
                    text = (checkbox[1] === ' ' ? '☐ ' : '☑ ') + text.slice(checkbox[0].length)
                }

                const core = /^\d/.test(entry.marker) ? entry.marker + ' ' : '• ';
                const indent = ' '.repeat(entry.indent);
                const firstPrefix = indent + core;
                const restPrefix = ' '.repeat(visibleLength(firstPrefix));

                out.push.apply(out, wrappedLines(inline(ctx, text), ctx.width, firstPrefix, restPrefix));
            }

            continue blocks;
        }

        // A paragraph, or a setext heading (a paragraph underlined with
        // === or ---). A hard break (a trailing backslash or two spaces)
        // joins with a newline instead of a space.
        const parts = [];
        let setext = 0;

        paragraph: while(index < lines.length) {
            const row = lines[index];

            if(/^\s*$/.test(row))
                break paragraph;

            if(parts.length > 0) {
                if(/^=+\s*$/.test(row)) {
                    setext = 1;
                    ++index;

                    break paragraph;
                }

                if(/^-+\s*$/.test(row)) {
                    setext = 2;
                    ++index;

                    break paragraph;
                }

                if(startsBlock(lines, index))
                    break paragraph;
            }

            const trimmed = row.trim();

            parts.push({
                text: trimmed.replace(/\\$/, '')
                , hard: /\\$/.test(trimmed) || / {2}$/.test(row)
            });
            ++index;
        } // :paragraph

        if(setext) {
            pushHeading(setext, parts.map(function(part) { return part.text; }).join(' '));

            continue blocks;
        }

        let assembled = '';
        let hardBefore = false;

        joining: for(let partIndex = 0; partIndex < parts.length; ++partIndex) {
            if(partIndex > 0)
                assembled += hardBefore ? '\n' : ' ';

            assembled += parts[partIndex].text;
            hardBefore = parts[partIndex].hard;
        } // :joining

        ensureBlank();

        segments: for(const segment of inline(ctx, assembled).split('\n'))
            out.push.apply(out, wrapLine(segment, ctx.width, ctx.width));
    } // :blocks

    return out;
}

/*
 * renderWith
 * Renders a Markdown document with the given options: front matter
 * dropped, reference definitions collected, then the blocks rendered.
 * Trailing blank lines go.
 */
function renderWith(source /*:string*/, options /*:object*/) /*:string*/ {
    const ctx = {
        width: Math.max(10, options.width || 96)
        , colors: options.colors !== false
        , highlight: options.highlight !== false
        , refs: Object.create(null)
    };
    const collected = collectReferences(skipFrontMatter(String(source === null || source === void null ? '' : source).replace(/\r\n?/g, '\n').split('\n')));

    ctx.refs = collected.refs;

    const lines = renderBlocks(collected.lines, ctx);

    while(lines.length > 0 && lines[lines.length - 1] === '')
        lines.pop();

    return lines.join('\n');
}

/*
 * normalizeOptions
 * One call's options over a caller's defaults: the width, whether to
 * show colors, and whether to syntax-highlight fenced code, each taken
 * from the call when given there.
 */
function normalizeOptions(overrides /*:?object*/, width /*:number*/, colors /*:boolean*/, highlight /*:boolean*/) /*:object*/ {
    const options = { width, colors, highlight };

    if(overrides) {
        if(overrides.width !== void null)
            options.width = overrides.width;

        if(overrides.colors !== void null)
            options.colors = overrides.colors;

        if(overrides.highlight !== void null)
            options.highlight = overrides.highlight;
    }

    return options;
}

/**
 * Renders Markdown source to styled terminal text (no final newline).
 *
 * @param {*} source         - the Markdown text
 * @param {object} [options] - { width: columns, colors: show SGR styles, highlight: syntax-highlight fenced code (default on) }
 * @returns {string} the rendered text
 * @example
 * render("# Title\n\nSome **bold** text.\n", { width: 96 })
 */
export function render(source /*:any*/, options /*:?object*/) /*:string*/ {
    return renderWith(source, normalizeOptions(options, 96, true, true));
}

/*
 * attempt
 * Runs a read that may throw and returns its result, or the fallback when it throws.
 */
function attempt(read /*:function*/, fallback /*:any*/) /*:any*/ {
    try {
        return read();
    } catch(error) {
        return fallback;
    }
}

/*
 * colorsWanted
 * Whether the window shows SGR colors, as far as a script can tell: NO_COLOR
 * set turns them off and FORCE_COLOR set turns them on (the conventions of
 * no-color.org and of Node); otherwise they are on in Windows Terminal
 * (WT_SESSION), ConEmu (ConEmuANSI=ON), a terminal that names itself (TERM),
 * or a console with the registry's VirtualTerminalLevel set. A plain console
 * without it would show the escape sequences as text.
 */
function colorsWanted() /*:boolean*/ {
    return attempt(() => {
        const shell = new ActiveXObject("WScript.Shell")
            , variable = (name) => {
                const value = shell.ExpandEnvironmentStrings('%' + name + '%');

                return value === '%' + name + '%' ? null : value;
            };

        if(variable('NO_COLOR') != null)
            return false;

        if(false
            || variable('FORCE_COLOR') != null
            || variable('WT_SESSION') != null
            || variable('ConEmuANSI') === 'ON'
            || variable('TERM') != null
        )
            return true;

        return attempt(() => shell.RegRead('HKCU\\Console\\VirtualTerminalLevel') == 1, false);
    }, false);
}

/*
 * asciiText
 * Text with each character outside ASCII as a \u{…} escape (an emoji is
 * "\u{1F600}"), which any stream takes.
 */
function asciiText(text /*:string*/) /*:string*/ {
    return text.replace(/[^\x00-\x7E]/gu, (character, $$, $_) => '\\u{' + character.codePointAt(0).toString(16).toUpperCase() + '}');
}

/**
 * A sink that keeps the last documents in memory, up to limit (100 by
 * default). Its documents are the rendered texts, oldest first.
 *
 * @param {number} [limit] - how many documents to keep
 * @returns {object} a sink with a texts array
 */
export function bufferSink(limit /*:number*/ = 100) /*:object*/ {
    const texts = [];

    return {
        colors: false
        , texts
        , write(text) {
            texts.push(text);

            if(texts.length > limit)
                texts.shift();
        }
        , clear() {
            texts.length = 0;
        }
    };
}

/*
 * screenWidth
 * The console window's width in columns, as `mode con` reports it, or null
 * when it cannot be asked. The report is cmd's, in the system's language: the
 * columns are found by name in English, and otherwise as the second number it
 * lists, which comes after the lines.
 */
function screenWidth() /*:?number*/ {
    return attempt(() => {
        const report  = new ActiveXObject("WScript.Shell").Exec('cmd /c mode con').StdOut.ReadAll()
            , named   = /\bColumns:\s*(\d+)/i.exec(report)
            , listed  = report.match(/:[ \t]*\d+/g)
            , columns = named ? Number(named[1]) : listed && listed.length > 1 ? Number(listed[1].replace(/\D/g, '')) : NaN;

        return columns > 0 ? columns : null;
    }, null);
}

/**
 * The sink for Windows Script Host: documents go to standard output, styled
 * when the window shows colors (colorsWanted), and as wide as the window, less
 * one column (screenWidth; a line that fills it exactly wraps before its line
 * break in the old console host, leaving a blank line). The width is measured
 * at the first document printed without a width of its own. Under wscript.exe,
 * which has no standard streams, it is a bufferSink.
 *
 * @returns {object} the host sink
 */
export function hostSink() /*:object*/ {
    const streams = attempt(() => {
        const out = WScript.StdOut;

        // Under wscript.exe the stream exists but any use of it throws.
        out.Write('');

        return { out };
    }, null);

    if(streams === null)
        return bufferSink();

    let width;

    return {
        colors: colorsWanted()
        , get width() {
            if(width === void null) {
                const columns = screenWidth();

                width = columns === null ? null : Math.max(10, columns - 1);
            }

            return width;
        }
        , write(text) {
            // Output redirected to a file takes only its code page's
            // characters: any other makes WriteLine throw "Invalid
            // procedure call or argument". Such a document is written
            // again with escapes, rather than lost.
            try {
                streams.out.WriteLine(text);
            } catch(error) {
                streams.out.WriteLine(asciiText(text));
            }
        }
        , clear() {
            try {
                streams.out.Write(ESC + '[2J' + ESC + '[3J' + ESC + '[H');
            } catch(error) {
                /* INTENTIONALLY LEFT BLANK */
            }
        }
    };
}

/**
 * Makes a markdown namespace that renders through a sink (see the module
 * header). render(source, options) returns the styled text without
 * printing it; print(source, options) renders and writes it through the
 * sink, returning the text; clear() clears through the sink when it can.
 * A call's options ({ width, colors, highlight }) override the namespace's width
 * (the sink's when it has one, as hostSink does, and 96 otherwise), the sink's
 * colors, and whether fenced code is syntax-highlighted.
 *
 * @param {object} sink      - { write(text), clear(), colors, width }
 * @param {object} [options] - { width: default columns, highlight: syntax-highlight fenced code (default on) }
 * @returns {object} the markdown namespace
 */
export function createMarkdown(sink /*:object*/, options /*:?object*/) /*:object*/ {
    const settings = Object.assign({ width: null, highlight: true }, options);

    const namespace = {
        render(source /*:any*/, overrides /*:?object*/) /*:string*/ {
            const width = overrides != null && overrides.width !== void null ? overrides.width : settings.width ?? sink.width ?? 96;

            return renderWith(source, normalizeOptions(overrides, width, sink.colors === true, settings.highlight !== false));
        }
        , print(source /*:any*/, overrides /*:?object*/) /*:string*/ {
            const text = namespace.render(source, overrides);

            sink.write(text);

            return text;
        }
        , clear() {
            if(typeof sink.clear === 'function')
                sink.clear();
        }
    };

    Object.defineProperty(namespace, Symbol.toStringTag, { value: 'markdown', configurable: true });

    return namespace;
}

// The markdown namespace is installed only where the host has none, so
// Node and browsers keep their own. A host replacing an older one assigns
// createMarkdown(…) itself.
if(globalThis.markdown == null)
    globalThis.markdown = createMarkdown(hostSink());
