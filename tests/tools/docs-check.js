// docs-check.js
// Checks that the documents say only what the repository holds: every relative
// link and anchor resolves, every repository path in backquotes exists, every
// "FILE.md §N" names a heading of that file, every deviation (D12) and rule
// (R-GEN-3, R11) cited in the documents, baseline.js or the tests is defined in
// docs/CONTRACT.md or docs/PROOF.md, every name in PROOF.md's evidence table
// is a fixture, probe or tool, PROOF.md §5.11 lists exactly the deviations
// CONTRACT.md marks E, and every URL into this repository names a file and
// heading that exist.
//
// Usage: node tests/tools/docs-check.js

'use strict';

const fs   = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DOCS = ['README.md', 'AGENTS.md', 'docs/CONTRACT.md', 'docs/GRAMMAR.md', 'docs/PROOF.md', 'docs/STYLEGUIDE.md', 'docs/CONSOLE.md', 'docs/FETCH.md', 'docs/CRYPTO.md', 'docs/ENCODING.md', 'docs/DOMPARSER.md', 'docs/JSONL.md', 'docs/DEBUGGER.md', 'docs/COVERAGE.md', 'docs/LINT.md', 'tests/README.md', ...walk('proposals').filter((file) => file.endsWith('.md'))];

const problems = [];

/*
 * report
 * Records one problem at a file's line.
 */
function report(file, text, index, message) {
    const line = text.slice(0, index).split('\n').length;

    problems.push(`${file}:${line}: ${message}`);
}

/*
 * read
 * A file's text, or null when it does not exist.
 */
function read(file) {
    const full = path.join(ROOT, file);

    return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
}

/*
 * walk
 * Every file under a folder, as repository paths.
 */
function walk(folder) {
    const found = [];

    entries: for(const entry of fs.readdirSync(path.join(ROOT, folder), { withFileTypes: true })) {
        const relative = folder + '/' + entry.name;

        if(entry.isDirectory())
            found.push(...walk(relative));
        else
            found.push(relative);
    }

    return found;
}

/*
 * slug
 * A heading's anchor as GitHub writes it: lower case, punctuation dropped,
 * spaces as hyphens.
 */
function slug(heading) {
    return heading.trim().toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
}

/*
 * headings
 * A Markdown file's headings: their text and anchors, outside code fences.
 */
function headings(text) {
    const list = []
        , seen = {};

    let fenced = false;

    lines: for(const line of text.split('\n')) {
        if(/^\s*```/.test(line))
            fenced = !fenced;

        const match = !fenced && /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);

        if(!match)
            continue lines;

        let anchor = slug(match[2]);

        if(seen[anchor] !== undefined)
            anchor += '-' + (++seen[anchor]);
        else
            seen[anchor] = 0;

        list.push({ text: match[2], anchor });
    }

    return list;
}

/*
 * withoutCode
 * Text with fenced code blocks blanked out (lengths kept, so indexes still match).
 */
function withoutCode(text) {
    return text.replace(/^\s*```[\s\S]*?^\s*```/gm, (block, $$, $_) => block.replace(/[^\n]/g, ' '));
}

/*
 * expand
 * The identifiers a citation names: R-FOR-1 … 4 is R-FOR-1 to R-FOR-4.
 */
function expand(citation) {
    const range = /^(.*?)(\d+)\s*(?:…|\.\.\.)\s*(?:\1)?(\d+)$/.exec(citation);

    if(range === null)
        return [citation];

    const names = [];

    numbers: for(let number = +range[2]; number <= +range[3]; ++number)
        names.push(range[1] + number);

    return names;
}

const files    = new Set([...walk('docs'), ...walk('tests'), ...walk('proposals'), 'README.md', 'AGENTS.md', 'baseline.js'].filter((file) => !file.startsWith('tests/actual')));
const fixtures = new Set([...files].filter((file) => /^tests\/fixtures\/.*\.esx\.js$/.test(file)).map((file) => path.basename(file, '.esx.js')));
const scripts  = new Set([...files].filter((file) => /^tests\/(probes|tools|harness)\/[^/]+\.js$/.test(file)).map((file) => path.basename(file)));

// Defined identifiers: deviations are rows of CONTRACT.md's table, rules are bold in
// PROOF.md or CONTRACT.md.
const defined = new Set();

files: for(const file of ['docs/CONTRACT.md', 'docs/PROOF.md']) {
    const text = read(file) ?? '';

    matches: for(const match of text.matchAll(/^\|\s*(D\d+)\s*\|/gm))
        defined.add(match[1]);

    // A bold heading may define several: **R-SPREAD-1 / R-ARRAY-1 — …**, **R-PAT-1/2**.
    bolds: for(const bold of text.matchAll(/\*\*([^*\n]+?)\*\*/g))
        matches: for(const match of bold[1].split(/\s+—\s+/)[0].matchAll(/(R(?:-[A-Z]+)*-?\d+)((?:\s*(?:…|\.\.\.)\s*(?:R(?:-[A-Z]+)*-)?\d+)|(?:\/\d+)+)?/g)) {
            const base = match[1].replace(/\d+$/, '');

            expand(match[1] + (match[2] && !match[2].startsWith('/') ? match[2] : '')).forEach((name) => defined.add(name));

            extras: for(const extra of (match[2] ?? '').split('/').slice(1))
                defined.add(base + extra);
        }
}

const IDENTIFIER = /(?<![\w-])(D\d+|R-[A-Z]+(?:-[A-Z]+)*-\d+(?:\s*…\s*\d+)?|R\d+)(?![\w-])/g;

files: for(const file of DOCS) {
    const original = read(file);

    if(original === null) {
        problems.push(`${file}: missing`);

        continue files;
    }

    const text   = withoutCode(original)
        , prose  = text.replace(/`[^`\n]*`/g, (span, $$, $_) => ' '.repeat(span.length))
        , folder = path.posix.dirname(file);

    // Relative links and their anchors (not inside inline code: `f(...args)`).
    matches: for(const match of prose.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
        const target = match[1];

        if(/^[a-z]+:/i.test(target))
            continue matches;

        const [where, anchor] = target.split('#')
            , resolved = where === '' ? file : path.posix.normalize(folder + '/' + where);

        if(true
            && where !== ''
            && !files.has(resolved)
            && !fs.existsSync(path.join(ROOT, resolved))
        ) {
            report(file, text, match.index, `link to a missing file: ${target}`);

            continue matches;
        }

        if(true
            && anchor
            && resolved.endsWith('.md')
            && !headings(read(resolved) ?? '').some((heading) => heading.anchor === anchor)
        )
            report(file, text, match.index, `link to a missing heading: ${target}`);
    }

    // Repository paths in backquotes.
    matches: for(const match of text.matchAll(/`((?:docs|tests|backup)\/[\w./-]+|[\w-]+\.md)`/g)) {
        const name = match[1].replace(/\/$/, '');

        if(name.startsWith('backup/'))
            report(file, text, match.index, `names a file outside the published repository: ${name}`);
        else if(name.includes('/') ? !files.has(name) && !fs.existsSync(path.join(ROOT, name)) : ![...files].some((each) => path.basename(each) === name))
            report(file, text, match.index, `names a missing file: ${name}`);
    }

    // "FILE.md §N" names a heading numbered N in FILE.md.
    matches: for(const match of text.matchAll(/\b([A-Z]+\.md)`?\s+§\s?(\d+(?:\.\d+)*)/g)) {
        const target = [...files].find((each) => path.basename(each) === match[1]);

        if(target === undefined)
            continue matches;

        if(!headings(read(target)).some((heading) => heading.text.startsWith(match[2] + '.') || heading.text.startsWith(match[2] + ' ')))
            report(file, text, match.index, `${match[1]} has no section ${match[2]}`);
    }

    // Deviations and rules.
    matches: for(const match of text.matchAll(IDENTIFIER))
        names: for(const name of expand(match[1].replace(/\s/g, '')))
            if(!defined.has(name))
                report(file, text, match.index, `cites ${name}, which no document defines`);
} // :files

// The same identifiers in the code and tests. Unicode numbers its own definitions
// D1 … D138 (Unicode §3), and the normalization code cites them.
files: for(const file of [...files].filter((each) => each.endsWith('.js'))) {
    const text = read(file).replace(/^.*Unicode.*$|§\d+(?:\.\d+)*\s+D\d+/gm, (line, $$, $_) => ' '.repeat(line.length));

    matches: for(const match of text.matchAll(IDENTIFIER))
        names: for(const name of expand(match[1].replace(/\s/g, '')))
            if(!defined.has(name))
                report(file, text, match.index, `cites ${name}, which no document defines`);
}

// PROOF.md's evidence table: each name is a fixture, a probe, a tool or a harness file.
evidence_table: {
    const text  = read('docs/PROOF.md') ?? ''
        , start = text.search(/^\|\s*Rule/m);

    if(start >= 0)
        matches: for(const match of text.slice(start).matchAll(/^\|[^|\n]*\|([^|\n]*)\|/gm))
            pieces: for(const piece of match[1].split(/,|\band\b/)) {
                const name = piece.replace(/\(.*?\)/g, '').replace(/`/g, '').trim();

                if(false
                    || name === ''
                    || /^-+$/.test(name)
                    || /\s/.test(name)
                    || /^(Evidence|Fixtures?)$/i.test(name)
                )
                    continue pieces;

                if(true
                    && !fixtures.has(name)
                    && !scripts.has(name)
                    && !scripts.has(name + '.js')
                )
                    report('docs/PROOF.md', text, start + match.index, `evidence names neither a fixture nor a script: ${name}`);
            }
}

// The repository's own URLs, in the code's messages and in the documents: each
// names a file that exists and, after '#', one of its headings.
files: for(const file of new Set([...files, 'run.js', 'compile.js', ...walk('console')])) {
    const text = /\.(js|md)$/.test(file) ? read(file) : null;

    if(text === null)
        continue files;

    matches: for(const match of text.matchAll(/https:\/\/github\.com\/Ephellon\/baseline\/blob\/master\/([\w./-]+?)(?:#([\w-]+))?(?=[)\s"'`,;]|$)/g)) {
        const [, target, anchor] = match;

        if(!fs.existsSync(path.join(ROOT, target)))
            report(file, text, match.index, `a URL names a missing file: ${target}`);
        else if(true
            && anchor
            && target.endsWith('.md')
            && !headings(read(target)).some((heading) => heading.anchor === anchor)
        )
            report(file, text, match.index, `a URL names a missing heading: ${target}#${anchor}`);
    }
}

// PROOF.md §5.11 lists exactly the deviations CONTRACT.md marks E (baseline.eval).
eval_deviations: {
    const contract = read('docs/CONTRACT.md') ?? ''
        , proof    = read('docs/PROOF.md') ?? ''
        , start    = proof.search(/^### 5\.11 /m)
        , marked   = new Set()
        , listed   = new Set();

    matches: for(const match of contract.matchAll(/^\|\s*(D\d+)\s*\|([^|\n]*)\|/gm))
        if(/\bE\b/.test(match[2]))
            marked.add(match[1]);

    if(start >= 0) {
        const body    = proof.indexOf('\n', start) + 1
            , next    = proof.slice(body).search(/^#/m)
            , section = proof.slice(body, next < 0 ? undefined : body + next);

        matches: for(const match of section.matchAll(/\bD(\d+)(?:\s*[–-]\s*D(\d+))?/g))
            numbers: for(let number = +match[1]; number <= +(match[2] ?? match[1]); ++number)
                listed.add('D' + number);

        names: for(const name of marked)
            if(!listed.has(name))
                report('docs/PROOF.md', proof, start, `§5.11 leaves out ${name}, which CONTRACT.md marks E`);

        names: for(const name of listed)
            if(!marked.has(name))
                report('docs/PROOF.md', proof, start, `§5.11 lists ${name}, which CONTRACT.md does not mark E`);
    }
}

problems: for(const problem of problems)
    console.log(problem);

console.log(`${problems.length} problem(s) in ${DOCS.length} documents`);
process.exitCode = problems.length ? 1 : 0;
