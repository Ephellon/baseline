// domparser.esx.js
// A DOMParser for baseline: parses XML (including XHTML and SVG) and
// HTML text into a small, pure-JavaScript DOM, with no COM objects and
// no standard input. Importing it installs globalThis.DOMParser and
// globalThis.XMLSerializer when the host has none of its own.
//
//   import './domparser.esx.js';
//   const doc = new DOMParser().parseFromString('<p id="a">hi</p>', 'text/html');
//   doc.getElementById('a').textContent; // "hi"
//
//   const svg = new DOMParser().parseFromString(source, 'image/svg+xml');
//   new XMLSerializer().serializeToString(svg.documentElement);
//
// Supported: elements, attributes, text, CDATA sections, comments,
// processing instructions, doctypes, predefined and numeric entities
// (plus the common HTML named entities), namespace prefixes, document
// and element creation, traversal, child manipulation, cloning,
// textContent and innerHTML, and a CSS selector subset (tag, #id,
// .class, [attribute] and descendant/child combinators). Query results
// are snapshot arrays, not live collections. HTML tree construction is
// simplified: void elements, raw-text elements and the common implied
// end tags (p, li, table cells, and so on) are handled, but there is no
// foster parenting and no adoption-agency repair of misnested
// formatting elements. A well-formedness error in XML yields the usual
// parsererror document instead of a thrown error, as browsers do.
//
// Internal parser state (qualified names, namespace slots, and so on)
// lives in private class fields (#qname and kin) and Symbol-keyed
// slots, below, so it stays out of Object.keys,
// JSON and for-in and cannot collide with properties a user adds.
// NodeList and NamedNodeMap results are plain arrays carrying such
// slots, not Array subclasses: baseline declines those (CONTRACT D35).

const ELEMENT_NODE = 1;
const ATTRIBUTE_NODE = 2;
const TEXT_NODE = 3;
const CDATA_SECTION_NODE = 4;
const PROCESSING_INSTRUCTION_NODE = 7;
const COMMENT_NODE = 8;
const DOCUMENT_NODE = 9;
const DOCUMENT_TYPE_NODE = 10;
const DOCUMENT_FRAGMENT_NODE = 11;

const HTML_NS = 'http://www.w3.org/1999/xhtml';
const SVG_NS = 'http://www.w3.org/2000/svg';
const MATH_NS = 'http://www.w3.org/1998/Math/MathML';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const XMLNS_NS = 'http://www.w3.org/2000/xmlns/';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

// Slots for state that crosses classes (element to document, attribute
// list to element, and so on), where a private field cannot be named.
const SLOT_QNAME = Symbol('domparser.qname');
const SLOT_LOCAL_NAME = Symbol('domparser.localName');
const SLOT_PREFIX = Symbol('domparser.prefix');
const SLOT_HTML_ELEMENT = Symbol('domparser.htmlElement');
const SLOT_IS_HTML = Symbol('domparser.isHTML');
const SLOT_ELEMENT = Symbol('domparser.element');
const SLOT_PARSE_ERROR = Symbol('domparser.parseError');

const VOID_ELEMENTS = ['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'];
const HEAD_ELEMENTS = ['base', 'link', 'meta', 'noscript', 'script', 'style', 'template', 'title'];
const RAW_TEXT_ELEMENTS = ['iframe', 'noembed', 'noframes', 'noscript', 'plaintext', 'script', 'style', 'xmp'];
const RCDATA_ELEMENTS = ['textarea', 'title'];
const P_CLOSING_TAGS = ['address', 'article', 'aside', 'blockquote', 'center', 'details', 'dialog', 'dir', 'div', 'dl', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'main', 'menu', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'ul'];
const HEADING_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];

const NAMED_ENTITIES = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
    nbsp: '\u00A0', iexcl: '\u00A1', cent: '\u00A2', pound: '\u00A3', curren: '\u00A4', yen: '\u00A5', brvbar: '\u00A6', sect: '\u00A7', uml: '\u00A8', copy: '\u00A9', ordf: '\u00AA', laquo: '\u00AB', not: '\u00AC', shy: '\u00AD', reg: '\u00AE', macr: '\u00AF', deg: '\u00B0', plusmn: '\u00B1', sup2: '\u00B2', sup3: '\u00B3', acute: '\u00B4', micro: '\u00B5', para: '\u00B6', middot: '\u00B7', cedil: '\u00B8', sup1: '\u00B9', ordm: '\u00BA', raquo: '\u00BB', frac14: '\u00BC', frac12: '\u00BD', frac34: '\u00BE', iquest: '\u00BF',
    agrave: '\u00E0', aacute: '\u00E1', acirc: '\u00E2', atilde: '\u00E3', auml: '\u00E4', aring: '\u00E5', aelig: '\u00E6', ccedil: '\u00E7', egrave: '\u00E8', eacute: '\u00E9', ecirc: '\u00EA', euml: '\u00EB', igrave: '\u00EC', iacute: '\u00ED', icirc: '\u00EE', iuml: '\u00EF', eth: '\u00F0', ntilde: '\u00F1', ograve: '\u00F2', oacute: '\u00F3', ocirc: '\u00F4', otilde: '\u00F5', ouml: '\u00F6', times: '\u00D7', oslash: '\u00F8', ugrave: '\u00F9', uacute: '\u00FA', ucirc: '\u00FB', uuml: '\u00FC', yacute: '\u00FD', thorn: '\u00FE', szlig: '\u00DF', divide: '\u00F7', yuml: '\u00FF',
    Agrave: '\u00C0', Aacute: '\u00C1', Acirc: '\u00C2', Atilde: '\u00C3', Auml: '\u00C4', Aring: '\u00C5', AElig: '\u00C6', Ccedil: '\u00C7', Egrave: '\u00C8', Eacute: '\u00C9', Ecirc: '\u00CA', Euml: '\u00CB', Igrave: '\u00CC', Iacute: '\u00CD', Icirc: '\u00CE', Iuml: '\u00CF', ETH: '\u00D0', Ntilde: '\u00D1', Ograve: '\u00D2', Oacute: '\u00D3', Ocirc: '\u00D4', Otilde: '\u00D5', Ouml: '\u00D6', Oslash: '\u00D8', Ugrave: '\u00D9', Uacute: '\u00DA', Ucirc: '\u00DB', Uuml: '\u00DC', Yacute: '\u00DD', THORN: '\u00DE',
    fnof: '\u0192', alpha: '\u03B1', beta: '\u03B2', gamma: '\u03B3', delta: '\u03B4', epsilon: '\u03B5', zeta: '\u03B6', eta: '\u03B7', theta: '\u03B8', iota: '\u03B9', kappa: '\u03BA', lambda: '\u03BB', mu: '\u03BC', nu: '\u03BD', xi: '\u03BE', omicron: '\u03BF', pi: '\u03C0', rho: '\u03C1', sigmaf: '\u03C2', sigma: '\u03C3', tau: '\u03C4', upsilon: '\u03C5', phi: '\u03C6', chi: '\u03C7', psi: '\u03C8', omega: '\u03C9',
    Alpha: '\u0391', Beta: '\u0392', Gamma: '\u0393', Delta: '\u0394', Epsilon: '\u0395', Zeta: '\u0396', Eta: '\u0397', Theta: '\u0398', Iota: '\u0399', Kappa: '\u039A', Lambda: '\u039B', Mu: '\u039C', Nu: '\u039D', Xi: '\u039E', Omicron: '\u039F', Pi: '\u03A0', Rho: '\u03A1', Sigma: '\u03A3', Tau: '\u03A4', Upsilon: '\u03A5', Phi: '\u03A6', Chi: '\u03A7', Psi: '\u03A8', Omega: '\u03A9',
    ensp: '\u2002', emsp: '\u2003', thinsp: '\u2009', zwnj: '\u200C', zwj: '\u200D', lrm: '\u200E', rlm: '\u200F', ndash: '\u2013', mdash: '\u2014', lsquo: '\u2018', rsquo: '\u2019', sbquo: '\u201A', ldquo: '\u201C', rdquo: '\u201D', bdquo: '\u201E', dagger: '\u2020', Dagger: '\u2021', bull: '\u2022', hellip: '\u2026', permil: '\u2030', prime: '\u2032', Prime: '\u2033', lsaquo: '\u2039', rsaquo: '\u203A', oline: '\u203E', frasl: '\u2044', euro: '\u20AC',
    larr: '\u2190', uarr: '\u2191', rarr: '\u2192', darr: '\u2193', harr: '\u2194', minus: '\u2212', lowast: '\u2217', radic: '\u221A', infin: '\u221E', cap: '\u2229', cup: '\u222A', ne: '\u2260', equiv: '\u2261', le: '\u2264', ge: '\u2265', sub: '\u2282', sup: '\u2283', nsub: '\u2284', sube: '\u2286', supe: '\u2287', oplus: '\u2295', otimes: '\u2297', perp: '\u22A5', sdot: '\u22C5', trade: '\u2122', alefsym: '\u2135', spades: '\u2660', clubs: '\u2663', hearts: '\u2665', diams: '\u2666'
};

const SVG_TAG_CASE = {
    altglyph: 'altGlyph', altglyphdef: 'altGlyphDef', altglyphitem: 'altGlyphItem', animatecolor: 'animateColor', animatemotion: 'animateMotion', animatetransform: 'animateTransform', clippath: 'clipPath', feblend: 'feBlend', fecolormatrix: 'feColorMatrix', fecomponenttransfer: 'feComponentTransfer', fecomposite: 'feComposite', feconvolvematrix: 'feConvolveMatrix', fediffuselighting: 'feDiffuseLighting', fedisplacementmap: 'feDisplacementMap', fedistantlight: 'feDistantLight', fedropshadow: 'feDropShadow', feflood: 'feFlood', fefunca: 'feFuncA', fefuncb: 'feFuncB', fefuncg: 'feFuncG', fefuncr: 'feFuncR', fegaussianblur: 'feGaussianBlur', feimage: 'feImage', femerge: 'feMerge', femergenode: 'feMergeNode', femorphology: 'feMorphology', feoffset: 'feOffset', fepointlight: 'fePointLight', fespecularlighting: 'feSpecularLighting', fespotlight: 'feSpotLight', fetile: 'feTile', feturbulence: 'feTurbulence', foreignobject: 'foreignObject', glyphref: 'glyphRef', lineargradient: 'linearGradient', radialgradient: 'radialGradient', textpath: 'textPath'
};

const SVG_ATTR_CASE = {
    attributename: 'attributeName', attributetype: 'attributeType', basefrequency: 'baseFrequency', baseprofile: 'baseProfile', calcmode: 'calcMode', clippathunits: 'clipPathUnits', contentscripttype: 'contentScriptType', contentstyletype: 'contentStyleType', diffuseconstant: 'diffuseConstant', edgemode: 'edgeMode', externalresourcesrequired: 'externalResourcesRequired', filterunits: 'filterUnits', glyphref: 'glyphRef', gradienttransform: 'gradientTransform', gradientunits: 'gradientUnits', kernelmatrix: 'kernelMatrix', kernelunitlength: 'kernelUnitLength', keypoints: 'keyPoints', keysplines: 'keySplines', keytimes: 'keyTimes', lengthadjust: 'lengthAdjust', limitingconeangle: 'limitingConeAngle', markerheight: 'markerHeight', markerunits: 'markerUnits', markerwidth: 'markerWidth', maskcontentunits: 'maskContentUnits', maskunits: 'maskUnits', numoctaves: 'numOctaves', pathlength: 'pathLength', patterncontentunits: 'patternContentUnits', patterntransform: 'patternTransform', patternunits: 'patternUnits', pointsatx: 'pointsAtX', pointsaty: 'pointsAtY', pointsatz: 'pointsAtZ', preservealpha: 'preserveAlpha', preserveaspectratio: 'preserveAspectRatio', primitiveunits: 'primitiveUnits', refx: 'refX', refy: 'refY', repeatcount: 'repeatCount', repeatdur: 'repeatDur', requiredextensions: 'requiredExtensions', requiredfeatures: 'requiredFeatures', specularconstant: 'specularConstant', specularexponent: 'specularExponent', spreadmethod: 'spreadMethod', startoffset: 'startOffset', stddeviation: 'stdDeviation', stitchtiles: 'stitchTiles', surfacescale: 'surfaceScale', systemlanguage: 'systemLanguage', tablevalues: 'tableValues', targetx: 'targetX', targety: 'targetY', textlength: 'textLength', viewbox: 'viewBox', viewtarget: 'viewTarget', xchannelselector: 'xChannelSelector', ychannelselector: 'yChannelSelector', zoomandpan: 'zoomAndPan'
};

/**
 * Builds an error carrying a DOM exception name, as DOM methods throw.
 *
 * @param {string} name - the exception name, e.g. "SyntaxError"
 * @param {string} message - the message
 * @returns {Error} the error, with its name set
 */
function domError(name /*:string*/, message /*:string*/) /*:Error*/ {
    const error = new Error(message);

    error.name = name;

    return error;
}

/*
 * isNameStartCode
 * Whether a character code can start an XML name.
 */
function isNameStartCode(code /*:number*/) /*:boolean*/ {
    return (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 /* '_' */ || code === 58 /* ':' */ || code >= 128;
}

/*
 * isNameCode
 * Whether a character code can continue an XML name.
 */
function isNameCode(code /*:number*/) /*:boolean*/ {
    return isNameStartCode(code) || (code >= 48 /* '0' */ && code <= 57 /* '9' */) || code === 45 /* '-' */ || code === 46 /* '.' */;
}

/*
 * isWhitespaceCode
 * Whether a character code is XML whitespace.
 */
function isWhitespaceCode(code /*:number*/) /*:boolean*/ {
    return code === 32 /* ' ' */ || code === 9 || code === 10 || code === 13;
}

/*
 * skipWhitespace
 * The first index at or after a position that is not whitespace.
 */
function skipWhitespace(source /*:string*/, index /*:number*/) /*:number*/ {
    while(index < source.length && isWhitespaceCode(source.charCodeAt(index)))
        ++index;

    return index;
}

/*
 * scanName
 * Scans an XML name at a position; the end index and the name are returned.
 */
function scanName(source /*:string*/, index /*:number*/) /*:object*/ {
    const start = index;

    while(index < source.length && isNameCode(source.charCodeAt(index)))
        ++index;

    return { name: source.slice(start, index), end: index };
}

/*
 * parseQName
 * Splits a qualified name into its prefix and local name.
 */
function parseQName(name /*:string*/) /*:object*/ {
    const colon = name.indexOf(':');

    if(colon < 0)
        return { prefix: null, localName: name, qname: name };

    return { prefix: name.slice(0, colon), localName: name.slice(colon + 1), qname: name };
}

/*
 * validateQName
 * Throws an InvalidCharacterError unless a name is a valid qualified name.
 */
function validateQName(name /*:string*/) {
    const parsed = parseQName(name);
    const parts = parsed.prefix === null ? [parsed.localName] : [parsed.prefix, parsed.localName];
    let valid = name.length > 0;

    checking_parts: for(let partIndex = 0; valid && partIndex < parts.length; ++partIndex) {
        const part = parts[partIndex];

        if(part.length === 0 || part.indexOf(':') >= 0 || !isNameStartCode(part.charCodeAt(0)))
            valid = false;
        else {
            checking_characters: for(let index = 1; index < part.length; ++index) {
                if(!isNameCode(part.charCodeAt(index))) {
                    valid = false;

                    break checking_characters;
                }
            }
        }
    }

    if(!valid)
        throw domError('InvalidCharacterError', '"' + name + '" is not a valid qualified name.');
}

/*
 * normalizeLineEndings
 * Folds CRLF and CR to LF, as XML and HTML line-ending handling do.
 */
function normalizeLineEndings(text /*:string*/) /*:string*/ {
    return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

/*
 * codePointString
 * The string for a numeric character reference; replacement characters
 * where HTML uses them, an error where XML forbids the code point.
 */
function codePointString(code /*:number*/, xmlMode /*:boolean*/) /*:string*/ {
    const valid = code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 0xD7FF) || (code >= 0xE000 && code <= 0xFFFD) || (code >= 0x10000 && code <= 0x10FFFF);

    if(!valid) {
        if(xmlMode)
            throw domError('SyntaxError', 'Numeric character reference &#' + code + '; is not a valid XML character.');

        return '\uFFFD';
    }

    if(code < 0x10000)
        return String.fromCharCode(code);

    const shifted = code - 0x10000;

    return String.fromCharCode(0xD800 + (shifted >> 10), 0xDC00 + (shifted & 1023));
}

/*
 * decodeEntities
 * Resolves character references. XML mode requires the semicolon and a
 * known name; HTML mode is lenient, as browsers are.
 */
function decodeEntities(text /*:string*/, xmlMode /*:boolean*/) /*:string*/ {
    if(text.indexOf('&') < 0)
        return text;

    if(xmlMode) {
        ampersands: for(let index = text.indexOf('&'); index >= 0; index = text.indexOf('&', index + 1)) {
            if(!/^&(?:#(?:[xX][0-9A-Fa-f]+|[0-9]+)|[A-Za-z][A-Za-z0-9]*);/.test(text.slice(index)))
                throw domError('SyntaxError', 'Bare "&" is not well-formed XML; write &amp;.');
        } // :ampersands
    }

    return text.replace(/&(#(?:[xX][0-9A-Fa-f]+|[0-9]+)|[A-Za-z][A-Za-z0-9]*)(;?)/g, function($0, $1, $2, offset, whole) {
        if($1.charAt(0) === '#') {
            if(xmlMode && $2 !== ';')
                throw domError('SyntaxError', 'Numeric character reference requires a semicolon.');

            const digits = $1.slice(1);
            const code = digits.charAt(0) === 'x' || digits.charAt(0) === 'X' ? parseInt(digits.slice(1), 16) : parseInt(digits, 10);

            return codePointString(code, xmlMode);
        }

        const value = NAMED_ENTITIES[$1];

        if(value === void null) {
            if(xmlMode)
                throw domError('SyntaxError', 'Undefined entity &' + $1 + ';.');

            return $0;
        }

        if(xmlMode && $2 !== ';')
            throw domError('SyntaxError', 'Entity reference &' + $1 + ' requires a semicolon.');

        if(!xmlMode && $2 === ';') {
            const next = whole.charAt(offset + $0.length);

            if(next !== '' && /[A-Za-z0-9=]/.test(next))
                return $0;
        }

        return value;
    });
}

/*
 * escapeTextData
 * Escapes text content for serialization.
 */
function escapeTextData(text /*:string*/) /*:string*/ {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/*
 * escapeAttributeValue
 * Escapes an attribute value for serialization.
 */
function escapeAttributeValue(text /*:string*/) /*:string*/ {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/\t/g, '&#9;').replace(/\n/g, '&#10;').replace(/\r/g, '&#13;');
}

/*
 * nodeListOf
 * A snapshot array presented as a NodeList: indexed, iterable, with item().
 */
function nodeListOf(nodes /*:Array*/) /*:Array*/ {
    Object.defineProperty(nodes, 'item', {
        value: function(index) {
            const position = Number(index);

            return position >= 0 && position < nodes.length ? nodes[position] : null;
        }
    });

    return nodes;
}

/*
 * collectDescendants
 * Every descendant of a node, in document order.
 */
function collectDescendants(root /*:object*/, out /*:Array*/) /*:Array*/ {
    collecting: for(let index = 0; index < root.childNodes.length; ++index) {
        const child = root.childNodes[index];

        out.push(child);
        collectDescendants(child, out);
    } // :collecting

    return out;
}

/*
 * descendantElements
 * Every descendant element of a node, in document order.
 */
function descendantElements(root /*:object*/) /*:Array*/ {
    const nodes = collectDescendants(root, []);
    const elements = [];

    filtering: for(let index = 0; index < nodes.length; ++index) {
        if(nodes[index].nodeType === ELEMENT_NODE)
            elements.push(nodes[index]);
    } // :filtering

    return elements;
}

/*
 * descendantText
 * The concatenation of all text and CDATA data below a node.
 */
function descendantText(node /*:object*/) /*:string*/ {
    let text = '';

    collecting: for(let index = 0; index < node.childNodes.length; ++index) {
        const child = node.childNodes[index];

        if(child.nodeType === TEXT_NODE || child.nodeType === CDATA_SECTION_NODE)
            text += child.data;
        else
            text += descendantText(child);
    } // :collecting

    return text;
}

/*
 * directElementChildren
 * A node's element children, in order.
 */
function directElementChildren(node /*:object*/) /*:Array*/ {
    const elements = [];

    filtering: for(let index = 0; index < node.childNodes.length; ++index) {
        if(node.childNodes[index].nodeType === ELEMENT_NODE)
            elements.push(node.childNodes[index]);
    } // :filtering

    return elements;
}

/*
 * matchesTagName
 * Whether an element's tag matches a getElementsByTagName argument.
 */
function matchesTagName(element /*:object*/, name /*:string*/) /*:boolean*/ {
    const wanted = String(name);

    if(wanted === '*')
        return true;

    return element[SLOT_HTML_ELEMENT] ? element[SLOT_LOCAL_NAME] === wanted.toLowerCase() : element[SLOT_QNAME] === wanted;
}

/*
 * normalizeNamespace
 * A namespace argument as stored: null for the empty namespace.
 */
function normalizeNamespace(namespace /*:?string*/) /*:?string*/ {
    if(namespace === null || namespace === void null || namespace === '')
        return null;

    return String(namespace);
}

/*
 * matchesTagNameNS
 * Whether an element matches a getElementsByTagNameNS argument pair.
 */
function matchesTagNameNS(element /*:object*/, namespace /*:?string*/, name /*:string*/) /*:boolean*/ {
    if(namespace !== '*') {
        if(element.namespaceURI !== normalizeNamespace(namespace))
            return false;
    }

    return name === '*' || element[SLOT_LOCAL_NAME] === String(name);
}

/*
 * hasClass
 * Whether an element's class list contains every class in an argument.
 */
function hasClasses(element /*:object*/, names /*:string*/) /*:boolean*/ {
    const wanted = String(names).split(/\s+/).filter(function(name) { return name !== ''; });

    if(wanted.length === 0)
        return false;

    const present = (element.getAttribute('class') || '').split(/\s+/);

    checking: for(let index = 0; index < wanted.length; ++index) {
        if(present.indexOf(wanted[index]) < 0)
            return false;
    } // :checking

    return true;
}

/*
 * lookupPrefix
 * The namespace URI bound to a prefix by an element or its ancestors:
 * a string, null for a default namespace that was undeclared, or
 * undefined when the prefix has no binding at all.
 */
function lookupPrefix(element /*:object*/, prefix /*:string*/) /*:?string*/ {
    for(let current = element; current !== null && current.nodeType === ELEMENT_NODE; current = current.parentNode) {
        const declared = current.getAttribute(prefix === '' ? 'xmlns' : 'xmlns:' + prefix);

        if(declared !== null) {
            if(declared === '')
                return prefix === '' ? null : void null;

            return declared;
        }
    }

    if(prefix === 'xml')
        return XML_NS;

    if(prefix === 'xmlns')
        return XMLNS_NS;

    return void null;
}

/*
 * findAttributeByQName
 * The attribute with a qualified name, or null.
 */
function findAttributeByQName(attributes /*:Array*/, qname /*:string*/) /*:?object*/ {
    searching: for(let index = 0; index < attributes.length; ++index) {
        if(attributes[index][SLOT_QNAME] === qname)
            return attributes[index];
    } // :searching

    return null;
}

/*
 * findAttributeByNS
 * The attribute in a namespace with a local name, or null.
 */
function findAttributeByNS(attributes /*:Array*/, namespace /*:?string*/, localName /*:string*/) /*:?object*/ {
    const wanted = normalizeNamespace(namespace);

    searching: for(let index = 0; index < attributes.length; ++index) {
        const attribute = attributes[index];

        if(attribute.namespaceURI === wanted && attribute[SLOT_LOCAL_NAME] === localName)
            return attribute;
    } // :searching

    return null;
}

/*
 * renameAttribute
 * Re-tags an attribute with a new qualified name.
 */
function renameAttribute(attribute /*:object*/, qname /*:string*/) {
    attribute[SLOT_QNAME] = qname;
}

/*
 * makeAttributeList
 * The array behind element.attributes, with NamedNodeMap accessors.
 */
function makeAttributeList(attributes /*:Array*/) /*:Array*/ {
    const list = attributes || [];

    Object.defineProperty(list, SLOT_ELEMENT, { value: null, writable: true, configurable: true });
    Object.defineProperties(list, {
        item: {
            value: function(index) {
                const position = Number(index);

                return position >= 0 && position < list.length ? list[position] : null;
            }
        },
        getNamedItem: {
            value: function(name) {
                return findAttributeByQName(list, String(name));
            }
        },
        getNamedItemNS: {
            value: function(namespace, localName) {
                return findAttributeByNS(list, namespace, String(localName));
            }
        },
        setNamedItem: {
            value: function(attribute) {
                if(attribute.ownerElement !== null && attribute.ownerElement !== list[SLOT_ELEMENT])
                    throw domError('InuseAttributeError', 'The attribute is already in use by another element.');

                const existing = findAttributeByQName(list, attribute[SLOT_QNAME]);

                if(existing !== null) {
                    list[list.indexOf(existing)] = attribute;
                    existing.ownerElement = null;
                } else {
                    list.push(attribute);
                }

                attribute.ownerElement = list[SLOT_ELEMENT];

                return existing;
            }
        },
        removeNamedItem: {
            value: function(name) {
                const existing = findAttributeByQName(list, String(name));

                if(existing === null)
                    throw domError('NotFoundError', 'No attribute named "' + name + '".');

                list.splice(list.indexOf(existing), 1);
                existing.ownerElement = null;

                return existing;
            }
        },
        removeNamedItemNS: {
            value: function(namespace, localName) {
                const existing = findAttributeByNS(list, namespace, String(localName));

                if(existing === null)
                    throw domError('NotFoundError', 'No attribute with that namespace and local name.');

                list.splice(list.indexOf(existing), 1);
                existing.ownerElement = null;

                return existing;
            }
        }
    });

    return list;
}

class Node {
    constructor(nodeType /*:number*/, nodeName /*:string*/, ownerDocument /*:?object*/) {
        this.nodeType = nodeType;
        this.nodeName = nodeName;
        this.ownerDocument = ownerDocument || null;
        this.parentNode = null;
        this.childNodes = [];
        this.namespaceURI = null;
    }

    get firstChild() {
        return this.childNodes.length > 0 ? this.childNodes[0] : null;
    }

    get lastChild() {
        return this.childNodes.length > 0 ? this.childNodes[this.childNodes.length - 1] : null;
    }

    get previousSibling() {
        if(this.parentNode === null)
            return null;

        const siblings = this.parentNode.childNodes;
        const index = siblings.indexOf(this);

        return index > 0 ? siblings[index - 1] : null;
    }

    get nextSibling() {
        if(this.parentNode === null)
            return null;

        const siblings = this.parentNode.childNodes;
        const index = siblings.indexOf(this);

        return index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null;
    }

    get firstElementChild() {
        const elements = directElementChildren(this);

        return elements.length > 0 ? elements[0] : null;
    }

    get lastElementChild() {
        const elements = directElementChildren(this);

        return elements.length > 0 ? elements[elements.length - 1] : null;
    }

    get previousElementSibling() {
        let sibling = this.previousSibling;

        while(sibling !== null && sibling.nodeType !== ELEMENT_NODE)
            sibling = sibling.previousSibling;

        return sibling;
    }

    get nextElementSibling() {
        let sibling = this.nextSibling;

        while(sibling !== null && sibling.nodeType !== ELEMENT_NODE)
            sibling = sibling.nextSibling;

        return sibling;
    }

    get childElementCount() {
        return directElementChildren(this).length;
    }

    get localName() {
        return null;
    }

    get prefix() {
        return null;
    }

    get [Symbol.toStringTag]() {
        switch(this.nodeType) {
            case ELEMENT_NODE: { return 'Element'; }
            case ATTRIBUTE_NODE: { return 'Attr'; }
            case TEXT_NODE: { return 'Text'; }
            case CDATA_SECTION_NODE: { return 'CDATASection'; }
            case PROCESSING_INSTRUCTION_NODE: { return 'ProcessingInstruction'; }
            case COMMENT_NODE: { return 'Comment'; }
            case DOCUMENT_NODE: { return 'Document'; }
            case DOCUMENT_TYPE_NODE: { return 'DocumentType'; }
            case DOCUMENT_FRAGMENT_NODE: { return 'DocumentFragment'; }
            default: { return 'Node'; }
        }
    }

    get nodeValue() {
        if(this.nodeType === ATTRIBUTE_NODE)
            return this.value;

        if(this.nodeType === TEXT_NODE || this.nodeType === CDATA_SECTION_NODE || this.nodeType === COMMENT_NODE || this.nodeType === PROCESSING_INSTRUCTION_NODE)
            return this.data;

        return null;
    }

    set nodeValue(value) {
        const text = value === null || value === void null ? '' : String(value);

        if(this.nodeType === ATTRIBUTE_NODE)
            this.value = text;
        else if(this.nodeType === TEXT_NODE || this.nodeType === CDATA_SECTION_NODE || this.nodeType === COMMENT_NODE || this.nodeType === PROCESSING_INSTRUCTION_NODE)
            this.data = text;
    }

    get textContent() {
        if(this.nodeType === DOCUMENT_NODE || this.nodeType === DOCUMENT_TYPE_NODE)
            return null;

        if(this.nodeType === ATTRIBUTE_NODE)
            return this.value;

        if(this.nodeType === TEXT_NODE || this.nodeType === CDATA_SECTION_NODE || this.nodeType === COMMENT_NODE || this.nodeType === PROCESSING_INSTRUCTION_NODE)
            return this.data;

        return descendantText(this);
    }

    set textContent(value) {
        const text = value === null || value === void null ? '' : String(value);

        if(this.nodeType === DOCUMENT_NODE || this.nodeType === DOCUMENT_TYPE_NODE)
            return;

        if(this.nodeType === ATTRIBUTE_NODE) {
            this.value = text;

            return;
        }

        if(this.nodeType === TEXT_NODE || this.nodeType === CDATA_SECTION_NODE || this.nodeType === COMMENT_NODE || this.nodeType === PROCESSING_INSTRUCTION_NODE) {
            this.data = text;

            return;
        }

        while(this.firstChild !== null)
            this.removeChild(this.firstChild);

        if(text !== '' && this.ownerDocument !== null)
            this.appendChild(this.ownerDocument.createTextNode(text));
    }

    /*
     * appendChild
     * Attaches a node as the last child, moving a fragment's children.
     */
    appendChild(node) {
        if(this.nodeType === TEXT_NODE || this.nodeType === CDATA_SECTION_NODE || this.nodeType === COMMENT_NODE || this.nodeType === PROCESSING_INSTRUCTION_NODE || this.nodeType === ATTRIBUTE_NODE || this.nodeType === DOCUMENT_TYPE_NODE)
            throw domError('HierarchyRequestError', 'This node type cannot have children.');

        if(node === null || typeof node !== 'object' || typeof node.nodeType !== 'number')
            throw domError('TypeError', 'appendChild requires a node.');

        if(node.nodeType === DOCUMENT_NODE)
            throw domError('HierarchyRequestError', 'A document cannot be appended.');

        for(let ancestor = this; ancestor !== null; ancestor = ancestor.parentNode) {
            if(ancestor === node)
                throw domError('HierarchyRequestError', 'A node cannot be appended to itself or its descendant.');
        }

        if(node.nodeType === DOCUMENT_FRAGMENT_NODE) {
            moving: while(node.firstChild !== null)
                this.appendChild(node.firstChild);

            return node;
        }

        if(node.parentNode !== null)
            node.parentNode.removeChild(node);

        node.parentNode = this;
        this.childNodes.push(node);

        return node;
    }

    /*
     * insertBefore
     * Attaches a node before a reference child, or at the end when null.
     */
    insertBefore(newNode, referenceNode) {
        if(referenceNode === null || referenceNode === void null)
            return this.appendChild(newNode);

        if(referenceNode.parentNode !== this)
            throw domError('NotFoundError', 'The reference node is not a child of this node.');

        if(newNode === referenceNode)
            return newNode;

        if(newNode.nodeType === DOCUMENT_FRAGMENT_NODE) {
            if(this.nodeType === TEXT_NODE || this.nodeType === CDATA_SECTION_NODE || this.nodeType === COMMENT_NODE || this.nodeType === PROCESSING_INSTRUCTION_NODE || this.nodeType === ATTRIBUTE_NODE || this.nodeType === DOCUMENT_TYPE_NODE)
                throw domError('HierarchyRequestError', 'This node type cannot have children.');

            moving: while(newNode.firstChild !== null) {
                const child = newNode.firstChild;

                child.parentNode.removeChild(child);
                child.parentNode = this;
                this.childNodes.splice(this.childNodes.indexOf(referenceNode), 0, child);
            } // :moving

            return newNode;
        }

        const node = newNode;

        if(node.parentNode !== null)
            node.parentNode.removeChild(node);

        node.parentNode = this;
        this.childNodes.splice(this.childNodes.indexOf(referenceNode), 0, node);

        return node;
    }

    /*
     * removeChild
     * Detaches and returns a child node.
     */
    removeChild(child) {
        const index = this.childNodes.indexOf(child);

        if(index < 0)
            throw domError('NotFoundError', 'The node to remove is not a child of this node.');

        this.childNodes.splice(index, 1);
        child.parentNode = null;

        return child;
    }

    /*
     * replaceChild
     * Puts a new node in a child's place and returns the child.
     */
    replaceChild(newNode, oldChild) {
        if(oldChild.parentNode !== this)
            throw domError('NotFoundError', 'The node to replace is not a child of this node.');

        if(newNode === oldChild)
            return oldChild;

        this.insertBefore(newNode, oldChild);
        this.removeChild(oldChild);

        return oldChild;
    }

    /*
     * cloneNode
     * Copies the node, with its children when deep.
     */
    cloneNode(deep) {
        return cloneNodeImpl(this, !!deep);
    }

    /*
     * hasChildNodes
     * Whether the node has any children.
     */
    hasChildNodes() {
        return this.childNodes.length > 0;
    }

    /*
     * contains
     * Whether another node is this node or one of its descendants.
     */
    contains(other) {
        for(let current = other; current !== null && current !== void null; current = current.parentNode) {
            if(current === this)
                return true;
        }

        return false;
    }

    /*
     * getRootNode
     * The topmost ancestor, usually the document.
     */
    getRootNode() {
        let root = this;

        climbing: while(root.parentNode !== null)
            root = root.parentNode;

        return root;
    }
}

class CharacterData extends Node {
    constructor(nodeType, nodeName, ownerDocument, data) {
        super(nodeType, nodeName, ownerDocument);
        this.data = data === null || data === void null ? '' : String(data);
    }

    get length() {
        return this.data.length;
    }

    substringData(offset, count) {
        const start = Number(offset);
        const amount = Number(count);

        if(start < 0 || start > this.data.length)
            throw domError('IndexSizeError', 'The offset is out of bounds.');

        return this.data.slice(start, start + Math.max(0, Math.min(amount, this.data.length - start)));
    }

    appendData(data) {
        this.data += String(data);
    }

    insertData(offset, data) {
        const start = Number(offset);

        if(start < 0 || start > this.data.length)
            throw domError('IndexSizeError', 'The offset is out of bounds.');

        this.data = this.data.slice(0, start) + String(data) + this.data.slice(start);
    }

    deleteData(offset, count) {
        const start = Number(offset);
        const amount = Number(count);

        if(start < 0 || start > this.data.length)
            throw domError('IndexSizeError', 'The offset is out of bounds.');

        this.data = this.data.slice(0, start) + this.data.slice(start + Math.max(0, Math.min(amount, this.data.length - start)));
    }

    replaceData(offset, count, data) {
        const start = Number(offset);
        const amount = Number(count);

        if(start < 0 || start > this.data.length)
            throw domError('IndexSizeError', 'The offset is out of bounds.');

        this.data = this.data.slice(0, start) + String(data) + this.data.slice(start + Math.max(0, Math.min(amount, this.data.length - start)));
    }
}

class Text extends CharacterData {
    constructor(ownerDocument, data) {
        super(TEXT_NODE, '#text', ownerDocument, data);
    }

    splitText(offset) {
        const start = Number(offset);

        if(start < 0 || start > this.data.length)
            throw domError('IndexSizeError', 'The offset is out of bounds.');

        const rest = new Text(this.ownerDocument, this.data.slice(start));

        this.data = this.data.slice(0, start);

        if(this.parentNode !== null)
            this.parentNode.insertBefore(rest, this.nextSibling);

        return rest;
    }
}

class CDATASection extends Text {
    constructor(ownerDocument, data) {
        super(ownerDocument, data);
        this.nodeType = CDATA_SECTION_NODE;
        this.nodeName = '#cdata-section';
    }
}

class Comment extends CharacterData {
    constructor(ownerDocument, data) {
        super(COMMENT_NODE, '#comment', ownerDocument, data);
    }
}

class ProcessingInstruction extends CharacterData {
    #target;

    constructor(ownerDocument, target, data) {
        super(PROCESSING_INSTRUCTION_NODE, target, ownerDocument, data);
        this.#target = target;
    }

    get target() {
        return this.#target;
    }
}

class Attr extends Node {
    #qname;
    #localName;
    #prefix;

    constructor(ownerDocument, namespaceURI, qname, value) {
        super(ATTRIBUTE_NODE, qname, ownerDocument);
        this.namespaceURI = namespaceURI || null;
        this.#qname = qname;
        this.#prefix = parseQName(qname).prefix;
        this.#localName = parseQName(qname).localName;
        this.value = value === null || value === void null ? '' : String(value);
        this.ownerElement = null;
        this.specified = true;
    }

    get name() {
        return this.#qname;
    }

    get localName() {
        return this.#localName;
    }

    get prefix() {
        return this.#prefix;
    }

    get [SLOT_QNAME]() {
        return this.#qname;
    }

    set [SLOT_QNAME](qname) {
        const parsed = parseQName(qname);

        this.#qname = qname;
        this.#prefix = parsed.prefix;
        this.#localName = parsed.localName;
        this.nodeName = qname;
    }

    get [SLOT_LOCAL_NAME]() {
        return this.#localName;
    }

    get [SLOT_PREFIX]() {
        return this.#prefix;
    }
}

class Element extends Node {
    #qname;
    #localName;
    #prefix;
    #htmlElement;

    constructor(ownerDocument, namespaceURI, qname) {
        const parsed = parseQName(qname);

        super(ELEMENT_NODE, qname, ownerDocument);
        this.namespaceURI = namespaceURI || null;
        this.#qname = qname;
        this.#prefix = parsed.prefix;
        this.#localName = parsed.localName;
        this.#htmlElement = false;
        this.attributes = makeAttributeList([]);
        this.attributes[SLOT_ELEMENT] = this;
    }

    get tagName() {
        return this.#htmlElement ? this.#qname.toUpperCase() : this.#qname;
    }

    get localName() {
        return this.#localName;
    }

    get prefix() {
        return this.#prefix;
    }

    get [SLOT_QNAME]() {
        return this.#qname;
    }

    get [SLOT_LOCAL_NAME]() {
        return this.#localName;
    }

    get [SLOT_PREFIX]() {
        return this.#prefix;
    }

    get [SLOT_HTML_ELEMENT]() {
        return this.#htmlElement;
    }

    set [SLOT_HTML_ELEMENT](value) {
        this.#htmlElement = !!value;
    }

    get id() {
        return this.getAttribute('id') || '';
    }

    set id(value) {
        this.setAttribute('id', value);
    }

    get className() {
        return this.getAttribute('class') || '';
    }

    set className(value) {
        this.setAttribute('class', value);
    }

    get children() {
        return nodeListOf(directElementChildren(this));
    }

    get innerHTML() {
        const inherited = namespaceDeclarationsFor(this);
        let html = '';

        serializing: for(let index = 0; index < this.childNodes.length; ++index)
            html += serializeNode(this.childNodes[index], inherited);

        return html;
    }

    set innerHTML(value) {
        const text = value === null || value === void null ? '' : String(value);
        const nodes = this.ownerDocument !== null && this.ownerDocument[SLOT_IS_HTML] ? parseHTMLFragment(text) : parseXMLFragment(text, this);

        while(this.firstChild !== null)
            this.removeChild(this.firstChild);

        placing: for(let index = 0; index < nodes.length; ++index)
            this.appendChild(this.ownerDocument !== null ? this.ownerDocument.importNode(nodes[index], true) : nodes[index]);
    }

    get outerHTML() {
        return serializeNode(this, namespaceContextForParent(this));
    }

    /*
     * getAttribute
     * The value of an attribute by qualified name, or null.
     */
    getAttribute(name) {
        let wanted = String(name);

        if(this[SLOT_HTML_ELEMENT])
            wanted = wanted.toLowerCase();

        const attribute = findAttributeByQName(this.attributes, wanted);

        return attribute === null ? null : attribute.value;
    }

    /*
     * getAttributeNS
     * The value of an attribute by namespace and local name, or null.
     */
    getAttributeNS(namespace, localName) {
        if(namespace === '*') {
            searching: for(let index = 0; index < this.attributes.length; ++index) {
                if(this.attributes[index][SLOT_LOCAL_NAME] === String(localName))
                    return this.attributes[index].value;
            } // :searching

            return null;
        }

        const attribute = findAttributeByNS(this.attributes, namespace, String(localName));

        return attribute === null ? null : attribute.value;
    }

    /*
     * hasAttribute
     * Whether an attribute by qualified name is present.
     */
    hasAttribute(name) {
        let wanted = String(name);

        if(this[SLOT_HTML_ELEMENT])
            wanted = wanted.toLowerCase();

        return findAttributeByQName(this.attributes, wanted) !== null;
    }

    /*
     * hasAttributeNS
     * Whether an attribute by namespace and local name is present.
     */
    hasAttributeNS(namespace, localName) {
        if(namespace === '*')
            return this.getAttributeNS(namespace, localName) !== null;

        return findAttributeByNS(this.attributes, namespace, String(localName)) !== null;
    }

    /*
     * setAttribute
     * Sets an attribute by qualified name, creating it when absent.
     */
    setAttribute(name, value) {
        let wanted = String(name);

        validateQName(wanted);

        if(this[SLOT_HTML_ELEMENT])
            wanted = wanted.toLowerCase();

        const existing = findAttributeByQName(this.attributes, wanted);

        if(existing !== null) {
            existing.value = value === null || value === void null ? '' : String(value);

            return;
        }

        const parsed = parseQName(wanted);
        let namespace = null;

        if(parsed.prefix !== null) {
            if(parsed.prefix === 'xmlns') {
                namespace = XMLNS_NS;
            } else {
                const found = lookupPrefix(this, parsed.prefix);

                if(found === void null)
                    throw domError('NamespaceError', 'The prefix "' + parsed.prefix + '" is not bound to a namespace.');

                namespace = found;
            }
        }

        const attribute = new Attr(this.ownerDocument, namespace, wanted, value);

        attribute.ownerElement = this;
        this.attributes.push(attribute);
    }

    /*
     * setAttributeNS
     * Sets an attribute by namespace, qualified name and value.
     */
    setAttributeNS(namespace, qname, value) {
        const wanted = String(qname);
        const parsed = parseQName(wanted);
        const ns = normalizeNamespace(namespace);

        validateQName(wanted);

        if(parsed.prefix !== null && ns === null)
            throw domError('NamespaceError', 'A prefixed attribute requires a namespaceURI.');

        const existing = findAttributeByNS(this.attributes, ns, parsed.localName);

        if(existing !== null) {
            renameAttribute(existing, wanted);
            existing.namespaceURI = ns;
            existing.value = value === null || value === void null ? '' : String(value);

            return;
        }

        const attribute = new Attr(this.ownerDocument, ns, wanted, value);

        attribute.ownerElement = this;
        this.attributes.push(attribute);
    }

    /*
     * removeAttribute
     * Removes an attribute by qualified name.
     */
    removeAttribute(name) {
        let wanted = String(name);

        if(this[SLOT_HTML_ELEMENT])
            wanted = wanted.toLowerCase();

        const existing = findAttributeByQName(this.attributes, wanted);

        if(existing !== null) {
            this.attributes.splice(this.attributes.indexOf(existing), 1);
            existing.ownerElement = null;
        }
    }

    /*
     * removeAttributeNS
     * Removes an attribute by namespace and local name.
     */
    removeAttributeNS(namespace, localName) {
        const existing = namespace === '*' ? null : findAttributeByNS(this.attributes, namespace, String(localName));

        if(existing !== null) {
            this.attributes.splice(this.attributes.indexOf(existing), 1);
            existing.ownerElement = null;
        }
    }

    /*
     * getAttributeNames
     * The qualified names of all attributes, in order.
     */
    getAttributeNames() {
        const names = [];

        naming: for(let index = 0; index < this.attributes.length; ++index)
            names.push(this.attributes[index].name);

        return names;
    }

    /*
     * getElementsByTagName
     * Descendant elements with a matching tag.
     */
    getElementsByTagName(name) {
        const elements = descendantElements(this);
        const found = [];

        filtering: for(let index = 0; index < elements.length; ++index) {
            if(matchesTagName(elements[index], name))
                found.push(elements[index]);
        } // :filtering

        return nodeListOf(found);
    }

    /*
     * getElementsByTagNameNS
     * Descendant elements with a matching namespace and local name.
     */
    getElementsByTagNameNS(namespace, name) {
        const elements = descendantElements(this);
        const found = [];

        filtering: for(let index = 0; index < elements.length; ++index) {
            if(matchesTagNameNS(elements[index], namespace, name))
                found.push(elements[index]);
        } // :filtering

        return nodeListOf(found);
    }

    /*
     * getElementsByClassName
     * Descendant elements carrying every named class.
     */
    getElementsByClassName(names) {
        const elements = descendantElements(this);
        const found = [];

        filtering: for(let index = 0; index < elements.length; ++index) {
            if(hasClasses(elements[index], names))
                found.push(elements[index]);
        } // :filtering

        return nodeListOf(found);
    }

    /*
     * querySelector
     * The first descendant matching a selector, or null.
     */
    querySelector(selector) {
        const found = querySelectorAllImpl(this, selector);

        return found.length > 0 ? found[0] : null;
    }

    /*
     * querySelectorAll
     * Every descendant matching a selector.
     */
    querySelectorAll(selector) {
        return querySelectorAllImpl(this, selector);
    }

    /*
     * matches
     * Whether this element matches a selector.
     */
    matches(selector) {
        return matchesSelector(this, selector);
    }

    /*
     * closest
     * The nearest ancestor, including this element, matching a selector.
     */
    closest(selector) {
        for(let current = this; current !== null; current = current.parentNode) {
            if(current.nodeType === ELEMENT_NODE && matchesSelector(current, selector))
                return current;
        }

        return null;
    }
}

class DocumentFragment extends Node {
    constructor(ownerDocument) {
        super(DOCUMENT_FRAGMENT_NODE, '#document-fragment', ownerDocument);
    }

    /*
     * querySelector
     * The first descendant matching a selector, or null.
     */
    querySelector(selector) {
        const found = querySelectorAllImpl(this, selector);

        return found.length > 0 ? found[0] : null;
    }

    /*
     * querySelectorAll
     * Every descendant matching a selector.
     */
    querySelectorAll(selector) {
        return querySelectorAllImpl(this, selector);
    }

    /*
     * getElementById
     * The first descendant with the given id, scoped to the fragment.
     */
    getElementById(id) {
        return findById(this, id);
    }
}

class DocumentType extends Node {
    constructor(ownerDocument, name, publicId, systemId) {
        super(DOCUMENT_TYPE_NODE, name, ownerDocument);
        this.name = name;
        this.publicId = publicId || '';
        this.systemId = systemId || '';
    }
}

class Document extends Node {
    #isHTML;

    constructor(isHTML) {
        super(DOCUMENT_NODE, '#document', null);
        this.#isHTML = !!isHTML;
    }

    get [SLOT_IS_HTML]() {
        return this.#isHTML;
    }

    get documentElement() {
        const elements = directElementChildren(this);

        return elements.length > 0 ? elements[0] : null;
    }

    get doctype() {
        finding: for(let index = 0; index < this.childNodes.length; ++index) {
            if(this.childNodes[index].nodeType === DOCUMENT_TYPE_NODE)
                return this.childNodes[index];
        } // :finding

        return null;
    }

    get head() {
        if(!this[SLOT_IS_HTML])
            return null;

        const found = this.getElementsByTagName('head');

        return found.length > 0 ? found[0] : null;
    }

    get body() {
        if(!this[SLOT_IS_HTML])
            return null;

        const found = this.getElementsByTagName('body');

        return found.length > 0 ? found[0] : null;
    }

    /*
     * createElement
     * A new element in this document's default namespace.
     */
    createElement(tagName) {
        const wanted = String(tagName);

        validateQName(wanted);

        if(this[SLOT_IS_HTML]) {
            const element = new Element(this, HTML_NS, wanted.toLowerCase());

            element[SLOT_HTML_ELEMENT] = true;

            return element;
        }

        return new Element(this, null, wanted);
    }

    /*
     * createElementNS
     * A new element in the given namespace.
     */
    createElementNS(namespace, qname) {
        const wanted = String(qname);
        const parsed = parseQName(wanted);
        const ns = normalizeNamespace(namespace);

        validateQName(wanted);

        if(parsed.prefix !== null && ns === null)
            throw domError('NamespaceError', 'A prefixed element requires a namespaceURI.');

        if(wanted === 'xmlns' || parsed.prefix === 'xmlns')
            if(ns !== XMLNS_NS)
                throw domError('NamespaceError', 'The "xmlns" prefix is reserved for the xmlns namespace.');

        const element = new Element(this, ns, wanted);

        if(this[SLOT_IS_HTML] && ns === HTML_NS)
            element[SLOT_HTML_ELEMENT] = true;

        return element;
    }

    /*
     * createTextNode
     * A new text node.
     */
    createTextNode(data) {
        return new Text(this, data);
    }

    /*
     * createCDATASection
     * A new CDATA section; not supported in HTML documents.
     */
    createCDATASection(data) {
        if(this[SLOT_IS_HTML])
            throw domError('NotSupportedError', 'CDATA sections are not supported in HTML documents.');

        if(String(data).indexOf(']]>') >= 0)
            throw domError('InvalidCharacterError', 'CDATA data must not contain "]]>".');

        return new CDATASection(this, data);
    }

    /*
     * createComment
     * A new comment node.
     */
    createComment(data) {
        return new Comment(this, data);
    }

    /*
     * createDocumentFragment
     * A new document fragment.
     */
    createDocumentFragment() {
        return new DocumentFragment(this);
    }

    /*
     * createProcessingInstruction
     * A new processing instruction; not supported in HTML documents.
     */
    createProcessingInstruction(target, data) {
        const wanted = String(target);

        validateQName(wanted);

        if(this[SLOT_IS_HTML])
            throw domError('NotSupportedError', 'Processing instructions are not supported in HTML documents.');

        if(String(data).indexOf('?>') >= 0)
            throw domError('InvalidCharacterError', 'Processing instruction data must not contain "?>".');

        return new ProcessingInstruction(this, wanted, data);
    }

    /*
     * createDocumentType
     * A new doctype node.
     */
    createDocumentType(name, publicId, systemId) {
        return new DocumentType(this, String(name), publicId, systemId);
    }

    /*
     * createAttribute
     * A new attribute with no namespace.
     */
    createAttribute(name) {
        const wanted = String(name);

        validateQName(wanted);

        return new Attr(this, null, this[SLOT_IS_HTML] ? wanted.toLowerCase() : wanted, '');
    }

    /*
     * createAttributeNS
     * A new attribute in the given namespace.
     */
    createAttributeNS(namespace, qname) {
        const wanted = String(qname);

        validateQName(wanted);

        return new Attr(this, normalizeNamespace(namespace), wanted, '');
    }

    /*
     * importNode
     * Brings a node from another document into this one, as a copy.
     */
    importNode(node, deep) {
        if(node === null || typeof node !== 'object' || typeof node.nodeType !== 'number')
            throw domError('TypeError', 'importNode requires a node.');

        const copy = cloneNodeImpl(node, !!deep);

        setOwnerDocument(copy, this);

        return copy;
    }

    /*
     * getElementById
     * The first element with the given id, in document order.
     */
    getElementById(id) {
        return findById(this, id);
    }

    /*
     * getElementsByTagName
     * Every element with a matching tag, in document order.
     */
    getElementsByTagName(name) {
        const elements = descendantElements(this);
        const found = [];

        filtering: for(let index = 0; index < elements.length; ++index) {
            if(matchesTagName(elements[index], name))
                found.push(elements[index]);
        } // :filtering

        return nodeListOf(found);
    }

    /*
     * getElementsByTagNameNS
     * Every element with a matching namespace and local name.
     */
    getElementsByTagNameNS(namespace, name) {
        const elements = descendantElements(this);
        const found = [];

        filtering: for(let index = 0; index < elements.length; ++index) {
            if(matchesTagNameNS(elements[index], namespace, name))
                found.push(elements[index]);
        } // :filtering

        return nodeListOf(found);
    }

    /*
     * getElementsByClassName
     * Every element carrying every named class.
     */
    getElementsByClassName(names) {
        const elements = descendantElements(this);
        const found = [];

        filtering: for(let index = 0; index < elements.length; ++index) {
            if(hasClasses(elements[index], names))
                found.push(elements[index]);
        } // :filtering

        return nodeListOf(found);
    }

    /*
     * querySelector
     * The first element matching a selector, or null.
     */
    querySelector(selector) {
        const found = querySelectorAllImpl(this, selector);

        return found.length > 0 ? found[0] : null;
    }

    /*
     * querySelectorAll
     * Every element matching a selector.
     */
    querySelectorAll(selector) {
        return querySelectorAllImpl(this, selector);
    }
}

/*
 * findById
 * The first descendant element whose id attribute equals the argument.
 */
function findById(root /*:object*/, id /*:string*/) /*:?object*/ {
    const elements = descendantElements(root);
    const wanted = String(id);

    searching: for(let index = 0; index < elements.length; ++index) {
        if(elements[index].getAttribute('id') === wanted)
            return elements[index];
    } // :searching

    return null;
}

/*
 * setOwnerDocument
 * Repoints a cloned subtree at a new owner document.
 */
function setOwnerDocument(node /*:object*/, ownerDocument /*:object*/) {
    node.ownerDocument = ownerDocument;

    if(node.nodeType === ELEMENT_NODE) {
        setting: for(let index = 0; index < node.attributes.length; ++index)
            node.attributes[index].ownerDocument = ownerDocument;
    } // :setting

    descending: for(let index = 0; index < node.childNodes.length; ++index)
        setOwnerDocument(node.childNodes[index], ownerDocument);
}

/*
 * cloneNodeImpl
 * The copy behind cloneNode and importNode.
 */
function cloneNodeImpl(node /*:object*/, deep /*:boolean*/) /*:object*/ {
    let copy = null;

    if(node.nodeType === ELEMENT_NODE) {
        copy = new Element(node.ownerDocument, node.namespaceURI, node[SLOT_QNAME]);
        copy[SLOT_HTML_ELEMENT] = node[SLOT_HTML_ELEMENT];

        const clonedAttributes = [];

        copying_attributes: for(let index = 0; index < node.attributes.length; ++index) {
            const attribute = node.attributes[index];
            const cloned = new Attr(attribute.ownerDocument, attribute.namespaceURI, attribute[SLOT_QNAME], attribute.value);

            cloned.ownerElement = copy;
            clonedAttributes.push(cloned);
        } // :copying_attributes

        copy.attributes = makeAttributeList(clonedAttributes);
        copy.attributes[SLOT_ELEMENT] = copy;
    } else if(node.nodeType === TEXT_NODE) {
        copy = new Text(node.ownerDocument, node.data);
    } else if(node.nodeType === CDATA_SECTION_NODE) {
        copy = new CDATASection(node.ownerDocument, node.data);
    } else if(node.nodeType === COMMENT_NODE) {
        copy = new Comment(node.ownerDocument, node.data);
    } else if(node.nodeType === PROCESSING_INSTRUCTION_NODE) {
        copy = new ProcessingInstruction(node.ownerDocument, node.target, node.data);
    } else if(node.nodeType === ATTRIBUTE_NODE) {
        copy = new Attr(node.ownerDocument, node.namespaceURI, node[SLOT_QNAME], node.value);
    } else if(node.nodeType === DOCUMENT_TYPE_NODE) {
        copy = new DocumentType(node.ownerDocument, node.name, node.publicId, node.systemId);
    } else if(node.nodeType === DOCUMENT_FRAGMENT_NODE) {
        copy = new DocumentFragment(node.ownerDocument);
    } else if(node.nodeType === DOCUMENT_NODE) {
        copy = new Document(node[SLOT_IS_HTML]);
    } else {
        copy = new Node(node.nodeType, node.nodeName, node.ownerDocument);
    }

    if(deep) {
        copying_children: for(let index = 0; index < node.childNodes.length; ++index)
            copy.appendChild(cloneNodeImpl(node.childNodes[index], true));
    } // :copying_children

    return copy;
}

/*
 * namespaceDeclarationsFor
 * The prefix bindings declared on an element and its ancestors, with
 * the element itself last so its own declarations win.
 */
function namespaceDeclarationsFor(element /*:object*/) /*:object*/ {
    const chain = [];

    climbing: for(let current = element; current !== null && current.nodeType === ELEMENT_NODE; current = current.parentNode)
        chain.unshift(current);

    const declarations = {};

    applying: for(let index = 0; index < chain.length; ++index) {
        const attributes = chain[index].attributes;

        reading: for(let attrIndex = 0; attrIndex < attributes.length; ++attrIndex) {
            const attribute = attributes[attrIndex];

            if(attribute[SLOT_QNAME] === 'xmlns')
                declarations[''] = attribute.value;
            else if(attribute[SLOT_PREFIX] === 'xmlns')
                declarations[attribute[SLOT_LOCAL_NAME]] = attribute.value;
        } // :reading
    } // :applying

    return declarations;
}

/*
 * namespaceContextForParent
 * The prefix bindings in force above a node, not including its own.
 */
function namespaceContextForParent(node /*:object*/) /*:object*/ {
    if(node.parentNode !== null && node.parentNode.nodeType === ELEMENT_NODE)
        return namespaceDeclarationsFor(node.parentNode);

    return {};
}

/*
 * serializeNode
 * The XML serialization of a node under inherited namespace bindings.
 */
function serializeNode(node /*:object*/, inherited /*:object*/) /*:string*/ {
    if(node.nodeType === DOCUMENT_NODE) {
        let out = '';

        serializing: for(let index = 0; index < node.childNodes.length; ++index)
            out += serializeNode(node.childNodes[index], {});

        return out;
    }

    if(node.nodeType === DOCUMENT_FRAGMENT_NODE) {
        let out = '';

        serializing: for(let index = 0; index < node.childNodes.length; ++index)
            out += serializeNode(node.childNodes[index], inherited);

        return out;
    }

    if(node.nodeType === DOCUMENT_TYPE_NODE) {
        let out = '<!DOCTYPE ' + node.name;

        if(node.publicId !== '')
            out += ' PUBLIC "' + node.publicId.replace(/"/g, '&quot;') + '" "' + node.systemId.replace(/"/g, '&quot;') + '"';
        else if(node.systemId !== '')
            out += ' SYSTEM "' + node.systemId.replace(/"/g, '&quot;') + '"';

        return out + '>';
    }

    if(node.nodeType === COMMENT_NODE)
        return '<!--' + node.data + '-->';

    if(node.nodeType === PROCESSING_INSTRUCTION_NODE)
        return '<?' + node.target + (node.data !== '' ? ' ' + node.data : '') + '?>';

    if(node.nodeType === TEXT_NODE)
        return escapeTextData(node.data);

    if(node.nodeType === CDATA_SECTION_NODE)
        return '<![CDATA[' + node.data + ']]>';

    if(node.nodeType === ATTRIBUTE_NODE)
        return node[SLOT_QNAME] + '="' + escapeAttributeValue(node.value) + '"';

    if(node.nodeType === ELEMENT_NODE) {
        const declarations = Object.assign({}, inherited);
        let out = '<' + node[SLOT_QNAME];

        writing_attributes: for(let index = 0; index < node.attributes.length; ++index) {
            const attribute = node.attributes[index];

            out += ' ' + attribute[SLOT_QNAME] + '="' + escapeAttributeValue(attribute.value) + '"';

            if(attribute[SLOT_QNAME] === 'xmlns')
                declarations[''] = attribute.value;
            else if(attribute[SLOT_PREFIX] === 'xmlns')
                declarations[attribute[SLOT_LOCAL_NAME]] = attribute.value;
        } // :writing_attributes

        if(node[SLOT_PREFIX] !== null && node[SLOT_PREFIX] !== 'xml' && node.namespaceURI !== null && declarations[node[SLOT_PREFIX]] !== node.namespaceURI) {
            out += ' xmlns:' + node[SLOT_PREFIX] + '="' + escapeAttributeValue(node.namespaceURI) + '"';
            declarations[node[SLOT_PREFIX]] = node.namespaceURI;
        }

        if(node[SLOT_PREFIX] === null) {
            const inheritedDefault = declarations[''] === void null ? null : declarations[''];

            if(node.namespaceURI !== inheritedDefault) {
                if(node.namespaceURI !== null)
                    out += ' xmlns="' + escapeAttributeValue(node.namespaceURI) + '"';
                else if(inheritedDefault !== null)
                    out += ' xmlns=""';

                declarations[''] = node.namespaceURI === null ? '' : node.namespaceURI;
            }
        }

        declaring_attributes: for(let index = 0; index < node.attributes.length; ++index) {
            const attribute = node.attributes[index];

            if(attribute[SLOT_PREFIX] !== null && attribute[SLOT_PREFIX] !== 'xmlns' && attribute[SLOT_PREFIX] !== 'xml' && attribute.namespaceURI !== null && declarations[attribute[SLOT_PREFIX]] !== attribute.namespaceURI) {
                out += ' xmlns:' + attribute[SLOT_PREFIX] + '="' + escapeAttributeValue(attribute.namespaceURI) + '"';
                declarations[attribute[SLOT_PREFIX]] = attribute.namespaceURI;
            }
        } // :declaring_attributes

        if(node[SLOT_HTML_ELEMENT] && node.ownerDocument !== null && node.ownerDocument[SLOT_IS_HTML] && VOID_ELEMENTS.indexOf(node[SLOT_LOCAL_NAME]) >= 0)
            return out + '>';

        out += '>';

        serializing_children: for(let index = 0; index < node.childNodes.length; ++index)
            out += serializeNode(node.childNodes[index], declarations);

        return out + '</' + node[SLOT_QNAME] + '>';
    }

    return '';
}

export class XMLSerializer {
    /*
     * serializeToString
     * The XML serialization of a node.
     */
    serializeToString(node /*:object*/) /*:string*/ {
        if(node === null || typeof node !== 'object' || typeof node.nodeType !== 'number')
            throw domError('TypeError', 'XMLSerializer.serializeToString requires a node.');

        return serializeNode(node, {});
    }
}

/*
 * splitSelectorGroups
 * A selector list cut at top-level commas.
 */
function splitSelectorGroups(selector /*:string*/) /*:Array*/ {
    const groups = [];
    let depthBracket = 0;
    let depthParen = 0;
    let quote = '';
    let start = 0;

    scanning: for(let index = 0; index < selector.length; ++index) {
        const ch = selector.charAt(index);

        if(quote !== '') {
            if(ch === quote)
                quote = '';
        } else if(ch === '"' || ch === "'") {
            quote = ch;
        } else if(ch === '[') {
            ++depthBracket;
        } else if(ch === ']') {
            --depthBracket;
        } else if(ch === '(') {
            ++depthParen;
        } else if(ch === ')') {
            --depthParen;
        } else if(ch === ',' && depthBracket === 0 && depthParen === 0) {
            groups.push(selector.slice(start, index));
            start = index + 1;
        }
    } // :scanning

    groups.push(selector.slice(start));

    return groups;
}

/*
 * parseCompoundSelector
 * One compound selector: an optional tag with #id, .class and
 * [attribute] conditions. Pseudo-classes are not supported.
 */
function parseCompoundSelector(text /*:string*/) /*:object*/ {
    const selector = { namespace: null, tag: null, id: null, classes: [], attributes: [] };
    let index = 0;

    const namespaceMatch = /^(?:([A-Za-z_][A-Za-z0-9_-]*)|\*)\|/.exec(text);

    if(namespaceMatch !== null) {
        selector.namespace = namespaceMatch[1] === void null ? '*' : namespaceMatch[1];
        index = namespaceMatch[0].length;
    }

    if(text.charAt(index) === '*') {
        selector.tag = '*';
        ++index;
    } else {
        const tagMatch = /^[A-Za-z_][-A-Za-z0-9_]*/.exec(text.slice(index));

        if(tagMatch !== null) {
            selector.tag = tagMatch[0];
            index += tagMatch[0].length;
        }
    }

    reading: while(index < text.length) {
        const ch = text.charAt(index);

        if(ch === '#' || ch === '.') {
            const nameMatch = /^[-A-Za-z0-9_]+/.exec(text.slice(index + 1));

            if(nameMatch === null)
                throw domError('SyntaxError', 'Unsupported selector "' + text + '".');

            if(ch === '#')
                selector.id = nameMatch[0];
            else
                selector.classes.push(nameMatch[0]);

            index += 1 + nameMatch[0].length;
        } else if(ch === '[') {
            let quote = '';
            let end = index + 1;

            finding_end: for(; end < text.length; ++end) {
                const inner = text.charAt(end);

                if(quote !== '') {
                    if(inner === quote)
                        quote = '';
                } else if(inner === '"' || inner === "'") {
                    quote = inner;
                } else if(inner === ']') {
                    break finding_end;
                }
            } // :finding_end

            if(end >= text.length)
                throw domError('SyntaxError', 'Unsupported selector "' + text + '".');

            const body = text.slice(index + 1, end).trim();
            const attrMatch = /^((?:[A-Za-z_][A-Za-z0-9_-]*|\*)\|)?([A-Za-z_][-A-Za-z0-9_:.]*)\s*(?:([~|^$*!]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+)))?$/.exec(body);

            if(attrMatch === null)
                throw domError('SyntaxError', 'Unsupported attribute selector "[' + body + ']".');

            selector.attributes.push({
                name: attrMatch[2],
                operator: attrMatch[3] === void null ? null : attrMatch[3],
                value: attrMatch[4] !== void null ? attrMatch[4] : attrMatch[5] !== void null ? attrMatch[5] : attrMatch[6] === void null ? null : attrMatch[6]
            });
            index = end + 1;
        } else {
            throw domError('SyntaxError', 'Unsupported selector "' + text + '".');
        }
    } // :reading

    if(selector.tag === null && selector.id === null && selector.classes.length === 0 && selector.attributes.length === 0 && selector.namespace === null)
        throw domError('SyntaxError', 'Empty selector.');

    return selector;
}

/*
 * parseSelectorGroup
 * One selector group: compounds joined by descendant and child
 * combinators. Sibling combinators are not supported.
 */
function parseSelectorGroup(group /*:string*/) /*:object*/ {
    const compounds = [];
    const combinators = [];
    let combinator = null;
    let index = 0;

    reading: while(index < group.length) {
        index = skipWhitespace(group, index);

        if(index >= group.length)
            break;

        if(group.charAt(index) === '>') {
            if(compounds.length === 0 || combinator !== null)
                throw domError('SyntaxError', 'Unsupported selector "' + group + '".');

            combinator = '>';
            ++index;

            continue reading;
        }

        if(group.charAt(index) === '+' || group.charAt(index) === '~')
            throw domError('SyntaxError', 'Sibling combinators are not supported in "' + group + '".');

        let depthBracket = 0;
        let depthParen = 0;
        let quote = '';
        const start = index;

        scanning: for(; index < group.length; ++index) {
            const ch = group.charAt(index);

            if(quote !== '') {
                if(ch === quote)
                    quote = '';
            } else if(ch === '"' || ch === "'") {
                quote = ch;
            } else if(ch === '[') {
                ++depthBracket;
            } else if(ch === ']') {
                --depthBracket;
            } else if(ch === '(') {
                ++depthParen;
            } else if(ch === ')') {
                --depthParen;
            } else if(depthBracket === 0 && depthParen === 0 && (isWhitespaceCode(group.charCodeAt(index)) || ch === '>' || ch === '+' || ch === '~')) {
                break scanning;
            }
        } // :scanning

        compounds.push(parseCompoundSelector(group.slice(start, index).trim()));
        combinators.push(combinator);
        combinator = null;
    } // :reading

    if(combinator !== null || compounds.length === 0)
        throw domError('SyntaxError', 'Unsupported selector "' + group + '".');

    return { compounds: compounds, combinators: combinators };
}

/*
 * parseSelector
 * A full selector as parsed groups.
 */
function parseSelector(selector /*:string*/) /*:Array*/ {
    if(typeof selector !== 'string')
        throw domError('TypeError', 'A selector must be a string.');

    const groups = splitSelectorGroups(selector);
    const parsed = [];

    parsing: for(let index = 0; index < groups.length; ++index) {
        if(groups[index].trim() !== '')
            parsed.push(parseSelectorGroup(groups[index].trim()));
    } // :parsing

    if(parsed.length === 0)
        throw domError('SyntaxError', 'The selector is empty.');

    return parsed;
}

/*
 * matchesCompound
 * Whether an element satisfies one compound selector.
 */
function matchesCompound(element /*:object*/, selector /*:object*/) /*:boolean*/ {
    if(selector.namespace !== null && selector.namespace !== '*') {
        const bound = lookupPrefix(element, selector.namespace);

        if(selector.namespace.indexOf(':') >= 0 || selector.namespace.indexOf('/') >= 0) {
            if(element.namespaceURI !== selector.namespace)
                return false;
        } else if(bound !== element.namespaceURI) {
            return false;
        }
    }

    if(selector.tag !== null && selector.tag !== '*') {
        if(!matchesTagName(element, selector.tag))
            return false;
    }

    if(selector.id !== null && element.getAttribute('id') !== selector.id)
        return false;

    checking_classes: for(let index = 0; index < selector.classes.length; ++index) {
        if(!hasClasses(element, selector.classes[index]))
            return false;
    } // :checking_classes

    checking_attributes: for(let index = 0; index < selector.attributes.length; ++index) {
        const condition = selector.attributes[index];
        const actual = element.getAttribute(condition.name);

        if(condition.operator === null) {
            if(actual === null)
                return false;
        } else if(actual === null) {
            return false;
        } else if(condition.operator === '=') {
            if(actual !== condition.value)
                return false;
        } else if(condition.operator === '!=') {
            if(actual === condition.value)
                return false;
        } else if(condition.operator === '~=') {
            if(actual.split(/\s+/).indexOf(condition.value) < 0)
                return false;
        } else if(condition.operator === '|=') {
            if(actual !== condition.value && actual.slice(0, condition.value.length + 1) !== condition.value + '-')
                return false;
        } else if(condition.operator === '^=') {
            if(condition.value === '' || actual.slice(0, condition.value.length) !== condition.value)
                return false;
        } else if(condition.operator === '$=') {
            if(condition.value === '' || actual.slice(actual.length - condition.value.length) !== condition.value)
                return false;
        } else if(condition.operator === '*=') {
            if(condition.value === '' || actual.indexOf(condition.value) < 0)
                return false;
        }
    } // :checking_attributes

    return true;
}

/*
 * matchSelectorSequence
 * Whether an element matches a parsed group, working right to left.
 */
function matchSelectorSequence(element /*:object*/, parsed /*:object*/, position /*:number*/) /*:boolean*/ {
    if(!matchesCompound(element, parsed.compounds[position]))
        return false;

    if(position === 0)
        return true;

    if(parsed.combinators[position] === '>') {
        const parent = element.parentNode;

        return parent !== null && parent.nodeType === ELEMENT_NODE && matchSelectorSequence(parent, parsed, position - 1);
    }

    for(let ancestor = element.parentNode; ancestor !== null; ancestor = ancestor.parentNode) {
        if(ancestor.nodeType === ELEMENT_NODE && matchSelectorSequence(ancestor, parsed, position - 1))
            return true;
    }

    return false;
}

/*
 * matchesSelector
 * Whether an element matches any group of a selector.
 */
function matchesSelector(element /*:object*/, selector /*:string*/) /*:boolean*/ {
    const groups = parseSelector(selector);

    matching: for(let index = 0; index < groups.length; ++index) {
        if(matchSelectorSequence(element, groups[index], groups[index].compounds.length - 1))
            return true;
    } // :matching

    return false;
}

/*
 * querySelectorAllImpl
 * Every descendant element matching a selector, in document order.
 */
function querySelectorAllImpl(context /*:object*/, selector /*:string*/) /*:Array*/ {
    const groups = parseSelector(selector);
    const candidates = descendantElements(context);
    const found = [];

    testing: for(let index = 0; index < candidates.length; ++index) {
        const candidate = candidates[index];
        let matched = false;

        checking: for(let groupIndex = 0; !matched && groupIndex < groups.length; ++groupIndex)
            matched = matchSelectorSequence(candidate, groups[groupIndex], groups[groupIndex].compounds.length - 1);

        if(matched)
            found.push(candidate);
    } // :testing

    return nodeListOf(found);
}

/*
 * parseQuotedValue
 * A quoted literal at a position, as used in a doctype.
 */
function parseQuotedValue(source /*:string*/, index /*:number*/) /*:object*/ {
    const quote = source.charAt(index);
    const start = index + 1;
    let end = start;

    scanning: for(; end < source.length; ++end) {
        if(source.charAt(end) === quote)
            break scanning;
    } // :scanning

    return { value: source.slice(start, end), end: end < source.length ? end + 1 : end };
}

/*
 * parseDoctype
 * Parses a doctype declaration starting at "<!DOCTYPE".
 */
function parseDoctype(source /*:string*/, start /*:number*/, ownerDocument /*:object*/) /*:object*/ {
    let index = skipWhitespace(source, start + 9);
    const nameInfo = scanName(source, index);
    let publicId = '';
    let systemId = '';

    index = skipWhitespace(source, nameInfo.end);

    if(source.slice(index, index + 6) === 'PUBLIC') {
        index = skipWhitespace(source, index + 6);

        const publicInfo = parseQuotedValue(source, index);

        publicId = publicInfo.value;
        index = skipWhitespace(source, publicInfo.end);

        const systemInfo = parseQuotedValue(source, index);

        systemId = systemInfo.value;
        index = systemInfo.end;
    } else if(source.slice(index, index + 6) === 'SYSTEM') {
        index = skipWhitespace(source, index + 6);

        const systemInfo = parseQuotedValue(source, index);

        systemId = systemInfo.value;
        index = systemInfo.end;
    }

    let quote = '';
    let depth = 0;

    scanning: for(; index < source.length; ++index) {
        const ch = source.charAt(index);

        if(quote !== '') {
            if(ch === quote)
                quote = '';
        } else if(ch === '"' || ch === "'") {
            quote = ch;
        } else if(ch === '[') {
            ++depth;
        } else if(ch === ']') {
            --depth;
        } else if(ch === '>' && depth === 0) {
            ++index;

            break scanning;
        }
    } // :scanning

    return { node: new DocumentType(ownerDocument, nameInfo.name, publicId, systemId), end: index };
}

/*
 * makeParserErrorDocument
 * The document returned for malformed XML, as browsers return it.
 */
function makeParserErrorDocument(message /*:string*/) /*:object*/ {
    const document = new Document(false);
    const root = new Element(document, null, 'parsererror');

    document.appendChild(root);
    root.appendChild(new Text(document, message));

    return document;
}

/*
 * parseXMLDocument
 * A strict XML parse. Throws a marked SyntaxError on any
 * well-formedness or namespace binding violation.
 */
function parseXMLDocument(source /*:string*/) /*:object*/ {
    const document = new Document(false);
    const stack = [];
    const scopes = [{ '': '', xml: XML_NS, xmlns: XMLNS_NS }];
    let rootSeen = false;
    let index = source.charCodeAt(0) === 0xFEFF ? 1 : 0;

    function fail(message) {
        const error = domError('SyntaxError', message);

        error[SLOT_PARSE_ERROR] = true;

        throw error;
    }

    function lookupScope(prefix) {
        for(let depth = scopes.length - 1; depth >= 0; --depth) {
            if(Object.prototype.hasOwnProperty.call(scopes[depth], prefix))
                return scopes[depth][prefix];
        }

        return void null;
    }

    function appendNode(node) {
        if(stack.length > 0) {
            stack[stack.length - 1].appendChild(node);
        } else {
            if(node.nodeType === ELEMENT_NODE) {
                if(rootSeen)
                    fail('The document has more than one root element.');

                rootSeen = true;
            }

            document.appendChild(node);
        }
    }

    function appendText(raw) {
        const text = decodeEntities(normalizeLineEndings(raw), true);

        if(stack.length === 0) {
            if(text.trim() !== '')
                fail('Text outside the root element.');

            return;
        }

        if(text !== '')
            stack[stack.length - 1].appendChild(new Text(document, text));
    }

    scanning: while(index < source.length) {
        if(source.charAt(index) !== '<') {
            const next = source.indexOf('<', index);
            const end = next < 0 ? source.length : next;

            appendText(source.slice(index, end));
            index = end;

            continue scanning;
        }

        if(source.slice(index, index + 4) === '<!--') {
            const end = source.indexOf('-->', index + 4);

            if(end < 0)
                fail('Unterminated comment.');

            const data = normalizeLineEndings(source.slice(index + 4, end));

            if(data.indexOf('--') >= 0 || data.charAt(data.length - 1) === '-')
                fail('A comment must not contain "--".');

            appendNode(new Comment(document, data));
            index = end + 3;

            continue scanning;
        }

        if(source.slice(index, index + 9) === '<![CDATA[') {
            if(stack.length === 0)
                fail('A CDATA section outside the root element.');

            const end = source.indexOf(']]>', index + 9);

            if(end < 0)
                fail('Unterminated CDATA section.');

            stack[stack.length - 1].appendChild(new CDATASection(document, normalizeLineEndings(source.slice(index + 9, end))));
            index = end + 3;

            continue scanning;
        }

        if(source.slice(index, index + 9) === '<!DOCTYPE') {
            if(stack.length > 0)
                fail('A doctype inside the root element.');

            const info = parseDoctype(source, index, document);

            appendNode(info.node);
            index = info.end;

            continue scanning;
        }

        if(source.charAt(index + 1) === '!') {
            fail('Unsupported markup declaration.');
        }

        if(source.charAt(index + 1) === '?') {
            const targetInfo = scanName(source, index + 2);

            if(targetInfo.name === '')
                fail('A processing instruction needs a target.');

            if(targetInfo.name.toLowerCase() === 'xml' && index !== 0 && !(index === 1 && source.charCodeAt(0) === 0xFEFF))
                fail('The XML declaration is only allowed at the start.');

            const end = source.indexOf('?>', targetInfo.end);

            if(end < 0)
                fail('Unterminated processing instruction.');

            let data = normalizeLineEndings(source.slice(targetInfo.end, end));

            if(data.charAt(0) !== '' && isWhitespaceCode(data.charCodeAt(0)))
                data = data.slice(skipWhitespace(data, 0));

            appendNode(new ProcessingInstruction(document, targetInfo.name, data));
            index = end + 2;

            continue scanning;
        }

        if(source.charAt(index + 1) === '/') {
            const nameInfo = scanName(source, index + 2);
            let end = skipWhitespace(source, nameInfo.end);

            if(nameInfo.name === '' || source.charAt(end) !== '>')
                fail('Malformed end tag.');

            ++end;

            if(stack.length === 0)
                fail('Unexpected end tag </' + nameInfo.name + '>.');

            const open = stack[stack.length - 1];

            if(open[SLOT_QNAME] !== nameInfo.name)
                fail('End tag </' + nameInfo.name + '> does not match <' + open[SLOT_QNAME] + '>.');

            stack.pop();
            scopes.pop();
            index = end;

            continue scanning;
        }

        const nameInfo = scanName(source, index + 1);

        if(nameInfo.name === '')
            fail('A "<" must start a tag, comment, CDATA section or processing instruction.');

        try {
            validateQName(nameInfo.name);
        } catch(error) {
            fail(error.message);
        }

        const parsedName = parseQName(nameInfo.name);
        const rawAttributes = [];
        let position = nameInfo.end;
        let selfClosing = false;

        reading_attributes: while(true) {
            position = skipWhitespace(source, position);

            if(position >= source.length)
                fail('Unterminated start tag <' + nameInfo.name + '>.');

            if(source.slice(position, position + 2) === '/>') {
                selfClosing = true;
                position += 2;

                break reading_attributes;
            }

            if(source.charAt(position) === '>') {
                ++position;

                break reading_attributes;
            }

            const attrInfo = scanName(source, position);

            if(attrInfo.name === '')
                fail('Malformed attribute in <' + nameInfo.name + '>.');

            try {
                validateQName(attrInfo.name);
            } catch(error) {
                fail(error.message);
            }

            position = skipWhitespace(source, attrInfo.end);

            if(source.charAt(position) !== '=')
                fail('Attribute "' + attrInfo.name + '" has no value.');

            position = skipWhitespace(source, position + 1);

            const quote = source.charAt(position);

            if(quote !== '"' && quote !== "'")
                fail('Attribute "' + attrInfo.name + '" value must be quoted.');

            const valueEnd = source.indexOf(quote, position + 1);

            if(valueEnd < 0)
                fail('Unterminated attribute value.');

            const rawValue = source.slice(position + 1, valueEnd);

            if(rawValue.indexOf('<') >= 0)
                fail('An attribute value must not contain "<".');

            const normalized = normalizeLineEndings(rawValue).replace(/[\t\n]/g, ' ');
            const parsedAttr = parseQName(attrInfo.name);

            if(findAttributeByQName(rawAttributes.map(function(item) { return { [SLOT_QNAME]: item.qname }; }), attrInfo.name) !== null)
                fail('Duplicate attribute "' + attrInfo.name + '".');

            rawAttributes.push({ qname: attrInfo.name, prefix: parsedAttr.prefix, localName: parsedAttr.localName, value: decodeEntities(normalized, true) });
            position = valueEnd + 1;
        } // :reading_attributes

        const declarations = {};

        collecting_declarations: for(let attrIndex = 0; attrIndex < rawAttributes.length; ++attrIndex) {
            const raw = rawAttributes[attrIndex];

            if(raw.qname === 'xmlns')
                declarations[''] = raw.value;
            else if(raw.prefix === 'xmlns')
                declarations[raw.localName] = raw.value;
        } // :collecting_declarations

        scopes.push(declarations);

        let elementNamespace = null;

        if(parsedName.prefix !== null) {
            if(parsedName.prefix === 'xmlns')
                fail('The "xmlns" prefix cannot be an element name.');

            const found = lookupScope(parsedName.prefix);

            if(found === void null)
                fail('The prefix "' + parsedName.prefix + '" is not bound to a namespace.');

            elementNamespace = found === '' ? null : found;
        } else {
            const foundDefault = lookupScope('');

            elementNamespace = foundDefault === '' || foundDefault === void null ? null : foundDefault;
        }

        const element = new Element(document, elementNamespace, nameInfo.name);

        building_attributes: for(let attrIndex = 0; attrIndex < rawAttributes.length; ++attrIndex) {
            const raw = rawAttributes[attrIndex];
            let attributeNamespace = null;

            if(raw.prefix !== null) {
                if(raw.prefix === 'xmlns') {
                    attributeNamespace = XMLNS_NS;
                } else {
                    const found = lookupScope(raw.prefix);

                    if(found === void null)
                        fail('The prefix "' + raw.prefix + '" is not bound to a namespace.');

                    attributeNamespace = found === '' ? null : found;
                }
            }

            const attribute = new Attr(document, attributeNamespace, raw.qname, raw.value);

            attribute.ownerElement = element;
            element.attributes.push(attribute);
        } // :building_attributes

        appendNode(element);

        if(selfClosing)
            scopes.pop();
        else
            stack.push(element);

        index = position;
    } // :scanning

    if(stack.length > 0)
        fail('Unclosed element <' + stack[stack.length - 1][SLOT_QNAME] + '>.');

    if(!rootSeen)
        fail('The document has no root element.');

    return document;
}

/*
 * parseXMLFragment
 * Parses a fragment in an element's namespace context, for innerHTML.
 */
function parseXMLFragment(text /*:string*/, contextElement /*:object*/) /*:Array*/ {
    const declarations = namespaceDeclarationsFor(contextElement);
    let open = '<fragment';

    declaring: for(const prefix in declarations) {
        if(Object.prototype.hasOwnProperty.call(declarations, prefix))
            open += ' ' + (prefix === '' ? 'xmlns' : 'xmlns:' + prefix) + '="' + escapeAttributeValue(declarations[prefix]) + '"';
    } // :declaring

    open += '>';

    const document = parseXMLDocument(open + text + '</fragment>');
    const nodes = [];

    copying: for(let index = 0; index < document.documentElement.childNodes.length; ++index)
        nodes.push(document.documentElement.childNodes[index]);

    return nodes;
}

/*
 * startsWithAt
 * Whether text at a position begins with a word.
 */
function startsWithAt(source /*:string*/, index /*:number*/, word /*:string*/) /*:boolean*/ {
    return source.slice(index, index + word.length) === word;
}

/*
 * parseHTMLStartTag
 * Scans a start tag: its raw name, attributes as written, and whether
 * it closed. The tag is not interpreted here.
 */
function parseHTMLStartTag(source /*:string*/, start /*:number*/) /*:object*/ {
    let index = start + 1;
    const nameStart = index;

    scanning_name: while(index < source.length) {
        const code = source.charCodeAt(index);

        if(isWhitespaceCode(code) || source.charAt(index) === '/' || source.charAt(index) === '>')
            break scanning_name;

        ++index;
    } // :scanning_name

    const rawName = source.slice(nameStart, index);
    const attributes = [];
    let selfClosing = false;
    let closed = false;

    reading_attributes: while(index < source.length) {
        index = skipWhitespace(source, index);

        if(index >= source.length)
            break;

        if(source.charAt(index) === '>') {
            ++index;
            closed = true;

            break reading_attributes;
        }

        if(source.charAt(index) === '/') {
            if(source.charAt(index + 1) === '>') {
                selfClosing = true;
                index += 2;
                closed = true;

                break reading_attributes;
            }

            ++index;

            continue reading_attributes;
        }

        const attrStart = index;

        scanning_attr_name: while(index < source.length) {
            const code = source.charCodeAt(index);
            const ch = source.charAt(index);

            if(isWhitespaceCode(code) || ch === '=' || ch === '/' || ch === '>')
                break scanning_attr_name;

            ++index;
        } // :scanning_attr_name

        const rawAttrName = source.slice(attrStart, index);

        if(rawAttrName === '') {
            ++index;

            continue reading_attributes;
        }

        index = skipWhitespace(source, index);

        let value = '';

        if(source.charAt(index) === '=') {
            index = skipWhitespace(source, index + 1);

            const quote = source.charAt(index);

            if(quote === '"' || quote === "'") {
                const valueEnd = source.indexOf(quote, index + 1);

                if(valueEnd < 0) {
                    value = source.slice(index + 1);
                    index = source.length;
                } else {
                    value = source.slice(index + 1, valueEnd);
                    index = valueEnd + 1;
                }
            } else {
                const valueStart = index;

                scanning_value: while(index < source.length) {
                    const code = source.charCodeAt(index);

                    if(isWhitespaceCode(code) || source.charAt(index) === '>')
                        break scanning_value;

                    ++index;
                } // :scanning_value

                value = source.slice(valueStart, index);
            }
        }

        attributes.push({ rawName: rawAttrName, name: rawAttrName.toLowerCase(), value: decodeEntities(value, false) });
    } // :reading_attributes

    return { rawName: rawName, lowerName: rawName.toLowerCase(), attributes: attributes, selfClosing: selfClosing, closed: closed, end: index };
}

/*
 * isHTMLIntegrationPoint
 * Whether foreign content at this element resumes HTML parsing.
 */
function isHTMLIntegrationPoint(element /*:object*/) /*:boolean*/ {
    if(element.nodeType !== ELEMENT_NODE || element[SLOT_HTML_ELEMENT])
        return false;

    if(element.namespaceURI === SVG_NS)
        return element[SLOT_LOCAL_NAME] === 'foreignObject' || element[SLOT_LOCAL_NAME] === 'desc' || element[SLOT_LOCAL_NAME] === 'title';

    if(element.namespaceURI === MATH_NS) {
        if(element[SLOT_LOCAL_NAME] === 'mi' || element[SLOT_LOCAL_NAME] === 'mo' || element[SLOT_LOCAL_NAME] === 'mn' || element[SLOT_LOCAL_NAME] === 'ms' || element[SLOT_LOCAL_NAME] === 'mtext')
            return true;

        return element[SLOT_LOCAL_NAME] === 'annotation-xml' && (element.getAttribute('encoding') || '').toLowerCase() === 'text/html';
    }

    return false;
}

/*
 * parseHTMLDocument
 * A lenient HTML parse into html, head and body, in the spirit of
 * the HTML tree-construction rules without their full machinery.
 */
function parseHTMLDocument(sourceInput /*:string*/) /*:object*/ {
    let source = normalizeLineEndings(String(sourceInput));

    if(source.charCodeAt(0) === 0xFEFF)
        source = source.slice(1);

    const lowerSource = source.toLowerCase();
    const document = new Document(true);
    const htmlElement = document.createElement('html');
    const headElement = document.createElement('head');
    const bodyElement = document.createElement('body');

    document.appendChild(htmlElement);
    htmlElement.appendChild(headElement);
    htmlElement.appendChild(bodyElement);

    let stack = [htmlElement];
    let bodyStarted = false;
    let index = 0;

    function current() {
        return stack[stack.length - 1];
    }

    function startBody() {
        stack = [htmlElement, bodyElement];
        bodyStarted = true;
    }

    function appendTextTo(parent, text) {
        const last = parent.childNodes[parent.childNodes.length - 1];

        if(last !== void null && last.nodeType === TEXT_NODE)
            last.data += text;
        else
            parent.appendChild(new Text(document, text));
    }

    function insertText(text) {
        if(text === '')
            return;

        if(!bodyStarted) {
            if(/^\s*$/.test(text))
                return;

            startBody();
        }

        appendTextTo(current(), text);
    }

    function insertComment(data) {
        const parent = !bodyStarted && current() === htmlElement ? headElement : current();

        parent.appendChild(new Comment(document, data));
    }

    function mergeAttributes(element, rawAttributes) {
        merging: for(let attrIndex = 0; attrIndex < rawAttributes.length; ++attrIndex) {
            if(!element.hasAttribute(rawAttributes[attrIndex].name))
                element.setAttribute(rawAttributes[attrIndex].name, rawAttributes[attrIndex].value);
        } // :merging
    }

    function closeOpenElement(names, boundaries) {
        closing: for(let position = stack.length - 1; position >= 1; --position) {
            const element = stack[position];

            if(names.indexOf(element[SLOT_LOCAL_NAME]) >= 0) {
                stack.length = position;

                return;
            }

            if(boundaries.indexOf(element[SLOT_LOCAL_NAME]) >= 0)
                return;
        } // :closing
    }

    function applyImpliedCloses(tag) {
        if(tag === 'li') {
            closeOpenElement(['li'], ['ul', 'ol', 'menu', 'body', 'html']);
            closeOpenElement(['p'], ['body', 'html', 'button', 'td', 'th', 'caption']);

            return;
        }

        if(tag === 'dd' || tag === 'dt') {
            closeOpenElement(['dd', 'dt'], ['dl', 'body', 'html']);

            return;
        }

        if(tag === 'option') {
            closeOpenElement(['option'], ['select', 'body', 'html']);

            return;
        }

        if(tag === 'optgroup') {
            closeOpenElement(['option'], ['optgroup', 'select', 'body', 'html']);
            closeOpenElement(['optgroup'], ['select', 'body', 'html']);

            return;
        }

        if(tag === 'tr') {
            closeOpenElement(['td', 'th'], ['tr', 'table', 'body', 'html']);
            closeOpenElement(['tr'], ['table', 'thead', 'tbody', 'tfoot', 'body', 'html']);

            return;
        }

        if(tag === 'td' || tag === 'th') {
            closeOpenElement(['td', 'th'], ['tr', 'table', 'body', 'html']);

            return;
        }

        if(tag === 'thead' || tag === 'tbody' || tag === 'tfoot') {
            closeOpenElement(['td', 'th'], ['tr', 'table', 'body', 'html']);
            closeOpenElement(['tr'], ['table', 'thead', 'tbody', 'tfoot', 'body', 'html']);
            closeOpenElement(['thead', 'tbody', 'tfoot'], ['table', 'body', 'html']);

            return;
        }

        if(tag === 'a')
            closeOpenElement(['a'], ['body', 'html']);
        else if(tag === 'button')
            closeOpenElement(['button'], ['body', 'html', 'td', 'th']);

        if(P_CLOSING_TAGS.indexOf(tag) >= 0)
            closeOpenElement(['p'], ['body', 'html', 'button', 'td', 'th', 'caption', 'select']);

        if(HEADING_TAGS.indexOf(tag) >= 0 && HEADING_TAGS.indexOf(current()[SLOT_LOCAL_NAME]) >= 0)
            stack.pop();
    }

    function makeElement(info, namespace, qname) {
        const element = new Element(document, namespace, qname);

        element[SLOT_HTML_ELEMENT] = namespace === HTML_NS;

        const seen = [];

        adding_attributes: for(let attrIndex = 0; attrIndex < info.attributes.length; ++attrIndex) {
            const raw = info.attributes[attrIndex];
            let attrName = raw.name;

            if(namespace === SVG_NS)
                attrName = SVG_ATTR_CASE[raw.name] || raw.rawName;
            else if(namespace !== HTML_NS)
                attrName = raw.rawName;

            if(seen.indexOf(attrName) >= 0)
                continue adding_attributes;

            seen.push(attrName);

            const parsedAttr = parseQName(attrName);
            let attrNamespace = null;

            if(parsedAttr.prefix !== null) {
                if(parsedAttr.prefix === 'xmlns')
                    attrNamespace = XMLNS_NS;
                else if(parsedAttr.prefix === 'xml')
                    attrNamespace = XML_NS;
                else if(parsedAttr.prefix === 'xlink')
                    attrNamespace = XLINK_NS;
                else
                    attrNamespace = lookupPrefix(current(), parsedAttr.prefix) || null;
            }

            const attribute = new Attr(document, attrNamespace, attrName, raw.value);

            attribute.ownerElement = element;
            element.attributes.push(attribute);
        } // :adding_attributes

        return element;
    }

    function insertElement(info) {
        const tag = info.lowerName;

        if(tag === 'html') {
            mergeAttributes(htmlElement, info.attributes);

            return null;
        }

        if(tag === 'head') {
            mergeAttributes(headElement, info.attributes);

            if(!bodyStarted)
                stack = [htmlElement, headElement];

            return null;
        }

        if(tag === 'body') {
            mergeAttributes(bodyElement, info.attributes);
            startBody();

            return null;
        }

        const parent = current();
        const foreign = (parent.namespaceURI === SVG_NS || parent.namespaceURI === MATH_NS) && !isHTMLIntegrationPoint(parent);
        const inHeadSlot = !bodyStarted && HEAD_ELEMENTS.indexOf(tag) >= 0;

        if(!bodyStarted && !inHeadSlot)
            startBody();

        if(!foreign)
            applyImpliedCloses(tag);

        let insertParent = current();

        if(!bodyStarted)
            insertParent = insertParent === htmlElement ? headElement : insertParent;

        let namespace = foreign ? insertParent.namespaceURI : HTML_NS;

        if(!foreign && tag === 'svg')
            namespace = SVG_NS;

        if(!foreign && tag === 'math')
            namespace = MATH_NS;

        let qname = tag;

        if(namespace === SVG_NS)
            qname = SVG_TAG_CASE[tag] || info.rawName;
        else if(namespace !== HTML_NS)
            qname = info.rawName;

        const element = makeElement(info, namespace, qname);

        insertParent.appendChild(element);

        const isVoid = namespace === HTML_NS && VOID_ELEMENTS.indexOf(tag) >= 0;

        if(!isVoid && !(foreign && info.selfClosing))
            stack.push(element);

        return element;
    }

    function handleEndTag(tag) {
        if(tag === 'br') {
            insertElement({ rawName: 'br', lowerName: 'br', attributes: [], selfClosing: false });

            return;
        }

        if(tag === 'body' || tag === 'html')
            return;

        if(tag === 'head') {
            if(!bodyStarted)
                stack = [htmlElement];

            return;
        }

        if(tag === 'p') {
            let hasParagraph = false;

            searching: for(let position = stack.length - 1; position >= 1; --position) {
                if(stack[position][SLOT_LOCAL_NAME] === 'p' && stack[position][SLOT_HTML_ELEMENT]) {
                    hasParagraph = true;

                    break searching;
                }

                if(stack[position] === bodyElement)
                    break searching;
            } // :searching

            if(!hasParagraph) {
                if(!bodyStarted)
                    startBody();

                current().appendChild(makeElement({ attributes: [] }, HTML_NS, 'p'));

                return;
            }
        }

        closing: for(let position = stack.length - 1; position >= 1; --position) {
            if(stack[position][SLOT_QNAME].toLowerCase() === tag) {
                stack.length = position;

                return;
            }
        } // :closing
    }

    function findRawTextEnd(tag, from) {
        const needle = '</' + tag;
        let position = from;

        finding: while(true) {
            const found = lowerSource.indexOf(needle, position);

            if(found < 0)
                return -1;

            const after = found + needle.length;
            const code = after < lowerSource.length ? lowerSource.charCodeAt(after) : -1;

            if(after >= lowerSource.length || code === 32 /* ' ' */ || code === 9 || code === 10 || code === 12 || code === 13 || code === 47 /* '/' */ || code === 62 /* '>' */)
                return found;

            position = found + 2;
        } // :finding
    }

    scanning: while(index < source.length) {
        if(source.charAt(index) !== '<') {
            const next = source.indexOf('<', index);
            const end = next < 0 ? source.length : next;

            insertText(decodeEntities(source.slice(index, end), false));
            index = end;

            continue scanning;
        }

        if(source.slice(index, index + 4) === '<!--') {
            const end = source.indexOf('-->', index + 4);

            if(end < 0) {
                insertComment(source.slice(index + 4));
                index = source.length;
            } else {
                insertComment(source.slice(index + 4, end));
                index = end + 3;
            }

            continue scanning;
        }

        if(source.slice(index, index + 9).toLowerCase() === '<!doctype') {
            const info = parseDoctype(source, index, document);

            if(document.doctype === null) {
                info.node.parentNode = document;
                document.childNodes.unshift(info.node);
            }

            index = info.end;

            continue scanning;
        }

        if(source.charAt(index + 1) === '!' || source.charAt(index + 1) === '?') {
            const end = source.indexOf('>', index + 2);

            if(end < 0) {
                insertComment(source.slice(index + 2));
                index = source.length;
            } else {
                insertComment(source.slice(index + 2, end));
                index = end + 1;
            }

            continue scanning;
        }

        if(source.charAt(index + 1) === '/') {
            const code = source.charCodeAt(index + 2);

            if(!isNameStartCode(code)) {
                const end = source.indexOf('>', index + 2);

                if(end < 0) {
                    insertComment(source.slice(index + 2));
                    index = source.length;
                } else {
                    insertComment(source.slice(index + 2, end));
                    index = end + 1;
                }

                continue scanning;
            }

            let position = index + 2;

            scanning_name: while(position < source.length) {
                const nameCode = source.charCodeAt(position);

                if(isWhitespaceCode(nameCode) || source.charAt(position) === '/' || source.charAt(position) === '>')
                    break scanning_name;

                ++position;
            } // :scanning_name

            const tag = source.slice(index + 2, position).toLowerCase();
            const end = source.indexOf('>', position);

            if(end < 0) {
                index = source.length;

                break scanning;
            }

            handleEndTag(tag);
            index = end + 1;

            continue scanning;
        }

        if(!isNameStartCode(source.charCodeAt(index + 1))) {
            insertText('<');
            ++index;

            continue scanning;
        }

        const info = parseHTMLStartTag(source, index);

        if(!info.closed) {
            index = source.length;

            break scanning;
        }

        index = info.end;

        const element = insertElement(info);
        const tag = info.lowerName;

        if(element !== null && (RAW_TEXT_ELEMENTS.indexOf(tag) >= 0 || RCDATA_ELEMENTS.indexOf(tag) >= 0) && element.namespaceURI === HTML_NS) {
            if(tag === 'plaintext') {
                appendTextTo(element, source.slice(index));
                index = source.length;

                break scanning;
            }

            const contentEnd = findRawTextEnd(tag, index);
            const end = contentEnd < 0 ? source.length : contentEnd;
            let raw = source.slice(index, end);

            if(tag === 'textarea') {
                if(raw.slice(0, 2) === '\r\n')
                    raw = raw.slice(2);
                else if(raw.charAt(0) === '\n')
                    raw = raw.slice(1);
            }

            appendTextTo(element, RCDATA_ELEMENTS.indexOf(tag) >= 0 ? decodeEntities(raw, false) : raw);
            index = end;
        }
    } // :scanning

    return document;
}

/*
 * parseHTMLFragment
 * Parses markup as body content, for innerHTML on HTML elements.
 */
function parseHTMLFragment(text /*:string*/) /*:Array*/ {
    const document = parseHTMLDocument(text);
    const nodes = [];

    copying: for(let index = 0; index < document.body.childNodes.length; ++index)
        nodes.push(document.body.childNodes[index]);

    return nodes;
}

export class DOMParser {
    /*
     * parseFromString
     * Parses a string into a document. The MIME type selects the
     * parser: the XML types parse strictly and yield a parsererror
     * document when malformed; anything else parses as HTML.
     */
    parseFromString(source, mimeType) {
        const text = source === null || source === void null ? '' : String(source);
        let type = mimeType === null || mimeType === void null ? '' : String(mimeType).toLowerCase();

        type = type.split(';')[0].trim();

        const xmlTypes = ['application/xml', 'text/xml', 'application/xhtml+xml', 'image/svg+xml'];

        if(xmlTypes.indexOf(type) >= 0) {
            try {
                return parseXMLDocument(text);
            } catch(error) {
                if(error !== null && typeof error === 'object' && error[SLOT_PARSE_ERROR] === true)
                    return makeParserErrorDocument(error.message);

                throw error;
            }
        }

        return parseHTMLDocument(text);
    }
}

if(globalThis.DOMParser == null)
    globalThis.DOMParser = DOMParser;

if(globalThis.XMLSerializer == null)
    globalThis.XMLSerializer = XMLSerializer;
