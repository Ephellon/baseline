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
// textContent and innerHTML, and CSS selectors (tag, #id, .class,
// [attribute], the four combinators and most pseudo-classes). Query results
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
const PARSERERROR_NS = 'http://www.mozilla.org/newlayout/xml/parsererror.xml';

// Slots for state that crosses classes (element to document, attribute
// list to element, and so on), where a private field cannot be named.
const SLOT_QNAME = Symbol('domparser.qname');
const SLOT_LOCAL_NAME = Symbol('domparser.localName');
const SLOT_PREFIX = Symbol('domparser.prefix');
const SLOT_HTML_ELEMENT = Symbol('domparser.htmlElement');
const SLOT_IS_HTML = Symbol('domparser.isHTML');
const SLOT_ELEMENT = Symbol('domparser.element');
const SLOT_PARSE_ERROR = Symbol('domparser.parseError');
const SLOT_XML_DECLARATION = Symbol('domparser.xmlDeclaration');
const SLOT_ADOPTED = Symbol('domparser.adopted');
const SLOT_UNSUPPORTED = Symbol('domparser.unsupported');

const VOID_ELEMENTS = ['area', 'base', 'basefont', 'bgsound', 'br', 'col', 'embed', 'frame', 'hr', 'img', 'input', 'keygen', 'link', 'meta', 'param', 'source', 'track', 'wbr'];
const HEAD_ELEMENTS = ['base', 'link', 'meta', 'noscript', 'script', 'style', 'template', 'title'];
// noscript is raw text only where scripts run, never in a parsed document.
const RAW_TEXT_ELEMENTS = ['iframe', 'noembed', 'noframes', 'plaintext', 'script', 'style', 'xmp'];
const RCDATA_ELEMENTS = ['textarea', 'title'];
const RAW_TEXT_PARENTS = ['iframe', 'noembed', 'noframes', 'plaintext', 'script', 'style', 'xmp'];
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

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const SVG_TAG_CASE = {
    altglyph: 'altGlyph', altglyphdef: 'altGlyphDef', altglyphitem: 'altGlyphItem', animatecolor: 'animateColor', animatemotion: 'animateMotion', animatetransform: 'animateTransform', clippath: 'clipPath', feblend: 'feBlend', fecolormatrix: 'feColorMatrix', fecomponenttransfer: 'feComponentTransfer', fecomposite: 'feComposite', feconvolvematrix: 'feConvolveMatrix', fediffuselighting: 'feDiffuseLighting', fedisplacementmap: 'feDisplacementMap', fedistantlight: 'feDistantLight', fedropshadow: 'feDropShadow', feflood: 'feFlood', fefunca: 'feFuncA', fefuncb: 'feFuncB', fefuncg: 'feFuncG', fefuncr: 'feFuncR', fegaussianblur: 'feGaussianBlur', feimage: 'feImage', femerge: 'feMerge', femergenode: 'feMergeNode', femorphology: 'feMorphology', feoffset: 'feOffset', fepointlight: 'fePointLight', fespecularlighting: 'feSpecularLighting', fespotlight: 'feSpotLight', fetile: 'feTile', feturbulence: 'feTurbulence', foreignobject: 'foreignObject', glyphref: 'glyphRef', lineargradient: 'linearGradient', radialgradient: 'radialGradient', textpath: 'textPath'
};

// The attributes of an SVG or MathML element that the HTML parser puts in
// a namespace (HTML §13.2.6.1, "adjust foreign attributes").
const FOREIGN_ATTRIBUTES = {
    'xlink:actuate': XLINK_NS, 'xlink:arcrole': XLINK_NS, 'xlink:href': XLINK_NS, 'xlink:role': XLINK_NS, 'xlink:show': XLINK_NS, 'xlink:title': XLINK_NS, 'xlink:type': XLINK_NS,
    'xml:lang': XML_NS, 'xml:space': XML_NS, 'xmlns': XMLNS_NS, 'xmlns:xlink': XMLNS_NS
};

const SVG_ATTR_CASE = {
    attributename: 'attributeName', attributetype: 'attributeType', basefrequency: 'baseFrequency', baseprofile: 'baseProfile', calcmode: 'calcMode', clippathunits: 'clipPathUnits', contentscripttype: 'contentScriptType', contentstyletype: 'contentStyleType', diffuseconstant: 'diffuseConstant', edgemode: 'edgeMode', externalresourcesrequired: 'externalResourcesRequired', filterunits: 'filterUnits', glyphref: 'glyphRef', gradienttransform: 'gradientTransform', gradientunits: 'gradientUnits', kernelmatrix: 'kernelMatrix', kernelunitlength: 'kernelUnitLength', keypoints: 'keyPoints', keysplines: 'keySplines', keytimes: 'keyTimes', lengthadjust: 'lengthAdjust', limitingconeangle: 'limitingConeAngle', markerheight: 'markerHeight', markerunits: 'markerUnits', markerwidth: 'markerWidth', maskcontentunits: 'maskContentUnits', maskunits: 'maskUnits', numoctaves: 'numOctaves', pathlength: 'pathLength', patterncontentunits: 'patternContentUnits', patterntransform: 'patternTransform', patternunits: 'patternUnits', pointsatx: 'pointsAtX', pointsaty: 'pointsAtY', pointsatz: 'pointsAtZ', preservealpha: 'preserveAlpha', preserveaspectratio: 'preserveAspectRatio', primitiveunits: 'primitiveUnits', refx: 'refX', refy: 'refY', repeatcount: 'repeatCount', repeatdur: 'repeatDur', requiredextensions: 'requiredExtensions', requiredfeatures: 'requiredFeatures', specularconstant: 'specularConstant', specularexponent: 'specularExponent', spreadmethod: 'spreadMethod', startoffset: 'startOffset', stddeviation: 'stdDeviation', stitchtiles: 'stitchTiles', surfacescale: 'surfaceScale', systemlanguage: 'systemLanguage', tablevalues: 'tableValues', targetx: 'targetX', targety: 'targetY', textlength: 'textLength', viewbox: 'viewBox', viewtarget: 'viewTarget', xchannelselector: 'xChannelSelector', ychannelselector: 'yChannelSelector', zoomandpan: 'zoomAndPan'
};

/**
 * Builds an error carrying a DOM exception name, as DOM methods throw.
 *
 * @param {string} message - the message
 * @param {string} name    - the exception name, e.g. "SyntaxError"
 * @returns {Error} the error, with its name set
 */
function domError(message /*:string*/, name /*:string*/) /*:Error*/ {
    const error = new Error(message);

    error.name = name;

    return error;
}

/**
 * Builds the SyntaxError of malformed XML, marked so that DOMParser gives a
 * parsererror document for it instead of throwing it.
 *
 * @param {string} message - the message
 * @returns {Error} the error
 */
function xmlError(message /*:string*/) /*:Error*/ {
    const error = domError(message, 'SyntaxError');

    error[SLOT_PARSE_ERROR] = true;

    return error;
}

/*
 * isNameStartCode
 * Whether a character code can start an XML name.
 */
function isNameStartCode(code /*:number*/) /*:boolean*/ {
    return (code >= 65 /* 'A' */ && code <= 90 /* 'Z' */) || (code >= 97 /* 'a' */ && code <= 122 /* 'z' */) || code === 95 /* '_' */ || code === 58 /* ':' */ || code >= 128;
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
    return code === 32 /* ' ' */ || code === 9 /* <TAB> */ || code === 10 /* <LF> */ || code === 13 /* <CR> */;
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

        if(false
            || part.length === 0
            || part.indexOf(':') >= 0
            || !isNameStartCode(part.charCodeAt(0))
        ) {
            valid = false
        } else {
            checking_characters: for(let index = 1; index < part.length; ++index) {
                if(!isNameCode(part.charCodeAt(index))) {
                    valid = false;

                    break checking_characters;
                }
            }
        }
    }

    if(!valid)
        throw domError("'" + name + "' is not a valid qualified name.", 'InvalidCharacterError');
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
    const valid = false
        || code === 9 /* <TAB> */
        || code === 10 /* <LF> */
        || code === 13 /* <CR> */
        || (code >= 32 /* <SP> */ && code <= 0xD7FF /* the last before the surrogates */)
        || (code >= 0xE000 /* the first after them */ && code <= 0xFFFD /* <REPLACEMENT CHARACTER> */)
        || (code >= 0x10000 && code <= 0x10FFFF);

    if(!valid) {
        if(xmlMode)
            throw xmlError('Numeric character reference &#' + code + '; is not a valid XML character.');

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
                throw xmlError("Bare '&' is not well-formed XML; write &amp;.");
        } // :ampersands
    }

    return text.replace(/&(#(?:[xX][0-9A-Fa-f]+|[0-9]+)|[A-Za-z][A-Za-z0-9]*)(;?)/g, function($0, $1, $2, offset, whole) {
        if($1.charAt(0) === '#') {
            if(xmlMode && $2 !== ';')
                throw xmlError("Numeric character reference requires a semicolon.");

            const digits = $1.slice(1);
            const code = digits.charAt(0) === 'x' || digits.charAt(0) === 'X' ? parseInt(digits.slice(1), 16) : parseInt(digits, 10);

            return codePointString(code, xmlMode);
        }

        // XML predefines five entities; HTML knows the table's.
        const table = xmlMode ? XML_ENTITIES : NAMED_ENTITIES;
        const value = Object.prototype.hasOwnProperty.call(table, $1) ? table[$1] : void null;

        if(value === void null) {
            if(xmlMode)
                throw xmlError('Undefined entity &' + $1 + ';.');

            return $0;
        }

        if(xmlMode && $2 !== ';')
            throw xmlError('Entity reference &' + $1 + ' requires a semicolon.');

        // A reference without its semicolon, followed by a letter, a digit or "=",
        // stays as it is, as HTML keeps it in an attribute's value.
        if(!xmlMode && $2 !== ';') {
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
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\t/g, '&#9;').replace(/\n/g, '&#10;').replace(/\r/g, '&#13;');
}

/*
 * escapeHTML
 * Escapes text or an attribute's value the way HTML serialization does
 * (HTML Standard §13.3, "escaping a string").
 */
function escapeHTML(text /*:string*/, attributeMode /*:boolean*/) /*:string*/ {
    const escaped = text.replace(/&/g, '&amp;').replace(/\u00A0/g, '&nbsp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    return attributeMode ? escaped.replace(/"/g, '&quot;') : escaped;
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
    if(false
        || namespace === null
        || namespace === void null
        || namespace === ''
    )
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
    climbing: for(let current = element; current !== null && current.nodeType === ELEMENT_NODE; current = current.parentNode) {
        const declared = current.getAttribute(prefix === '' ? 'xmlns' : 'xmlns:' + prefix);

        if(declared !== null) {
            if(declared === '')
                return prefix === '' ? null : void null;

            return declared;
        }
    } // :climbing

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
                    throw domError("The attribute is already in use by another element.", 'InUseAttributeError');

                const existing = findAttributeByQName(list, attribute[SLOT_QNAME]);

                if(existing !== null) {
                    list[list.indexOf(existing)] = attribute;
                    existing.ownerElement = null;
                } else {
                    list.push(attribute)
                }

                attribute.ownerElement = list[SLOT_ELEMENT];

                return existing;
            }
        },
        removeNamedItem: {
            value: function(name) {
                const existing = findAttributeByQName(list, String(name));

                if(existing === null)
                    throw domError("No attribute named '" + name + "'.", 'NotFoundError');

                list.splice(list.indexOf(existing), 1);
                existing.ownerElement = null;

                return existing;
            }
        },
        removeNamedItemNS: {
            value: function(namespace, localName) {
                const existing = findAttributeByNS(list, namespace, String(localName));

                if(existing === null)
                    throw domError("No attribute with that namespace and local name.", 'NotFoundError');

                list.splice(list.indexOf(existing), 1);
                existing.ownerElement = null;

                return existing;
            }
        }
    });

    return list;
}

class Node {
    /*
     * constructor
     * A node of a type, with its name and the document it belongs to.
     */
    constructor(nodeType /*:number*/, nodeName /*:string*/, ownerDocument /*:?object*/) {
        this.nodeType = nodeType;

        // An element's nodeName is its tagName, which depends on its document.
        if(nodeType !== ELEMENT_NODE)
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

    /*
     * Symbol.toStringTag
     * The node's interface, the name Object.prototype.toString shows.
     */
    get [Symbol.toStringTag]() {
        switch(this.nodeType) {
            case ELEMENT_NODE: { return 'Element' }
            case ATTRIBUTE_NODE: { return 'Attr' }
            case TEXT_NODE: { return 'Text' }
            case CDATA_SECTION_NODE: { return 'CDATASection' }
            case PROCESSING_INSTRUCTION_NODE: { return 'ProcessingInstruction' }
            case COMMENT_NODE: { return 'Comment' }
            case DOCUMENT_NODE: { return 'Document' }
            case DOCUMENT_TYPE_NODE: { return 'DocumentType' }
            case DOCUMENT_FRAGMENT_NODE: { return 'DocumentFragment' }
            default: { return 'Node' }
        } // :switch this.nodeType
    }

    /*
     * nodeValue
     * An attribute's value or a character node's data; null for any
     * other node.
     */
    get nodeValue() {
        if(this.nodeType === ATTRIBUTE_NODE)
            return this.value;

        if(false
            || this.nodeType === TEXT_NODE
            || this.nodeType === CDATA_SECTION_NODE
            || this.nodeType === COMMENT_NODE
            || this.nodeType === PROCESSING_INSTRUCTION_NODE
        )
            return this.data;

        return null;
    }

    /*
     * nodeValue
     * Sets an attribute's value or a character node's data; any other
     * node ignores it.
     */
    set nodeValue(value) {
        const text = value === null || value === void null ? '' : String(value);

        if(this.nodeType === ATTRIBUTE_NODE)
            this.value = text;
        else if(false
            || this.nodeType === TEXT_NODE
            || this.nodeType === CDATA_SECTION_NODE
            || this.nodeType === COMMENT_NODE
            || this.nodeType === PROCESSING_INSTRUCTION_NODE
        )
            this.data = text;
    }

    /*
     * textContent
     * The text of a node and of everything under it; null for a
     * document or a doctype.
     */
    get textContent() {
        if(this.nodeType === DOCUMENT_NODE || this.nodeType === DOCUMENT_TYPE_NODE)
            return null;

        if(this.nodeType === ATTRIBUTE_NODE)
            return this.value;

        if(false
            || this.nodeType === TEXT_NODE
            || this.nodeType === CDATA_SECTION_NODE
            || this.nodeType === COMMENT_NODE
            || this.nodeType === PROCESSING_INSTRUCTION_NODE
        )
            return this.data;

        return descendantText(this);
    }

    /*
     * textContent
     * Puts one text node of the value in place of what is under a
     * node, or sets an attribute's value or a character node's data.
     */
    set textContent(value) {
        const text = value === null || value === void null ? '' : String(value);

        if(this.nodeType === DOCUMENT_NODE || this.nodeType === DOCUMENT_TYPE_NODE)
            return;

        if(this.nodeType === ATTRIBUTE_NODE) {
            this.value = text;

            return;
        }

        if(false
            || this.nodeType === TEXT_NODE
            || this.nodeType === CDATA_SECTION_NODE
            || this.nodeType === COMMENT_NODE
            || this.nodeType === PROCESSING_INSTRUCTION_NODE
        ) {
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
        return insertNode(this, node, null);
    }

    /*
     * insertBefore
     * Attaches a node before a reference child, or at the end when null.
     */
    insertBefore(newNode, referenceNode) {
        return insertNode(this, newNode, referenceNode === void null ? null : referenceNode);
    }

    /*
     * removeChild
     * Detaches and returns a child node.
     */
    removeChild(child) {
        const index = this.childNodes.indexOf(child);

        if(index < 0)
            throw domError("The node to remove is not a child of this node.", 'NotFoundError');

        this.childNodes.splice(index, 1);
        child.parentNode = null;

        return child;
    }

    /*
     * replaceChild
     * Puts a new node in a child's place and returns the child.
     */
    replaceChild(newNode, oldChild) {
        checkInsertion(this, newNode, oldChild, true);

        if(newNode === oldChild)
            return oldChild;

        let reference = oldChild.nextSibling;

        if(reference === newNode)
            reference = newNode.nextSibling;

        this.removeChild(oldChild);
        insertNode(this, newNode, reference);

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
        climbing: for(let current = other; current !== null && current !== void null; current = current.parentNode) {
            if(current === this)
                return true;
        } // :climbing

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
            throw domError("The offset is out of bounds.", 'IndexSizeError');

        return this.data.slice(start, start + Math.max(0, Math.min(amount, this.data.length - start)));
    }

    appendData(data) {
        this.data += String(data);
    }

    insertData(offset, data) {
        const start = Number(offset);

        if(start < 0 || start > this.data.length)
            throw domError("The offset is out of bounds.", 'IndexSizeError');

        this.data = this.data.slice(0, start) + String(data) + this.data.slice(start);
    }

    deleteData(offset, count) {
        const start = Number(offset);
        const amount = Number(count);

        if(start < 0 || start > this.data.length)
            throw domError("The offset is out of bounds.", 'IndexSizeError');

        this.data = this.data.slice(0, start) + this.data.slice(start + Math.max(0, Math.min(amount, this.data.length - start)));
    }

    replaceData(offset, count, data) {
        const start = Number(offset);
        const amount = Number(count);

        if(start < 0 || start > this.data.length)
            throw domError("The offset is out of bounds.", 'IndexSizeError');

        this.data = this.data.slice(0, start) + String(data) + this.data.slice(start + Math.max(0, Math.min(amount, this.data.length - start)));
    }
}

class Text extends CharacterData {
    constructor(ownerDocument, data) {
        super(TEXT_NODE, '#text', ownerDocument, data);
    }

    /*
     * splitText
     * Cuts the text at an offset, puts the part after it in a new text
     * node right after this one, and returns that node.
     */
    splitText(offset) {
        const start = Number(offset);

        if(start < 0 || start > this.data.length)
            throw domError("The offset is out of bounds.", 'IndexSizeError');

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

    /*
     * constructor
     * An attribute of a namespace (null for none), a qualified name and a
     * value. One in no namespace has no prefix: a colon in its name is part
     * of its local name (DOM §4.9, setAttribute).
     */
    constructor(ownerDocument, namespaceURI, qname, value) {
        super(ATTRIBUTE_NODE, qname, ownerDocument);
        this.namespaceURI = namespaceURI || null;
        this.#qname = qname;

        const parsed = this.namespaceURI === null ? { prefix: null, localName: qname } : parseQName(qname);

        this.#prefix = parsed.prefix;
        this.#localName = parsed.localName;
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

    /*
     * constructor
     * An element of a document, in a namespace, with a qualified name.
     */
    constructor(ownerDocument, namespaceURI, qname) {
        const parsed = parseQName(qname);

        super(ELEMENT_NODE, qname, ownerDocument);
        this.namespaceURI = namespaceURI || null;
        this.#qname = qname;
        this.#prefix = parsed.prefix;
        this.#localName = parsed.localName;
        this.attributes = makeAttributeList([]);
        this.attributes[SLOT_ELEMENT] = this;
        this[SLOT_ADOPTED]();
    }

    // Notes again whether this is an HTML element in an HTML document, after
    // setOwnerDocument moves it to another document.
    [SLOT_ADOPTED]() {
        this.#htmlElement = this.namespaceURI === HTML_NS && this.ownerDocument !== null && this.ownerDocument[SLOT_IS_HTML];
    }

    get tagName() {
        return this[SLOT_HTML_ELEMENT] ? this.#qname.toUpperCase() : this.#qname;
    }

    get nodeName() {
        return this.tagName;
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

    // An HTML element in an HTML document, whose names are not case-sensitive
    // (DOM §4.9, "tagName").
    get [SLOT_HTML_ELEMENT]() {
        return this.#htmlElement;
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

    // In an HTML document, HTML serialization; in any other, XML's, where
    // each child starts with no declarations in scope, so it writes those it
    // needs (DOM Parsing and Serialization, "fragment serializing algorithm").
    get innerHTML() {
        if(this.ownerDocument !== null && this.ownerDocument[SLOT_IS_HTML])
            return serializeHTMLChildren(this);

        let html = '';

        serializing: for(let index = 0; index < this.childNodes.length; ++index)
            html += serializeNode(this.childNodes[index], {});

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
        if(this.ownerDocument !== null && this.ownerDocument[SLOT_IS_HTML])
            return serializeHTML(this);

        return serializeNode(this, {});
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

        // A new attribute is in no namespace, whatever its name (DOM §4.9).
        const attribute = new Attr(this.ownerDocument, null, wanted, value);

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
            throw domError("A prefixed attribute requires a namespaceURI.", 'NamespaceError');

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
        return matchesGroups(this, parseSelector(selector), selectorContext(this));
    }

    /*
     * closest
     * The nearest ancestor, including this element, matching a selector.
     */
    closest(selector) {
        const groups = parseSelector(selector);
        const context = selectorContext(this);

        climbing: for(let current = this; current !== null; current = current.parentNode) {
            if(current.nodeType === ELEMENT_NODE && matchesGroups(current, groups, context))
                return current;
        } // :climbing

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

    // The head and body are children of an html document element, in XHTML too
    // (HTML Standard §3.1.7).
    get head() {
        return htmlChildOf(this, ['head']);
    }

    get body() {
        return htmlChildOf(this, ['body', 'frameset']);
    }

    // The first title element's text, its white space collapsed; an SVG
    // document's is its svg element's title child (HTML Standard §3.1.7).
    get title() {
        const element = titleElementOf(this);

        if(element === null)
            return '';

        let text = '';

        reading: for(let index = 0; index < element.childNodes.length; ++index) {
            const child = element.childNodes[index];

            if(child.nodeType === TEXT_NODE || child.nodeType === CDATA_SECTION_NODE)
                text += child.data;
        } // :reading

        return text.replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '');
    }

    /*
     * title
     * Sets the title element's text, adding a title to the head when
     * there is none.
     */
    set title(value) {
        let element = titleElementOf(this);

        if(element === null) {
            const head = this.head;

            if(head === null)
                return;

            element = head.appendChild(this.createElementNS(HTML_NS, 'title'));
        }

        element.textContent = String(value);
    }

    /*
     * createElement
     * A new element in this document's default namespace.
     */
    createElement(tagName) {
        const wanted = String(tagName);

        validateQName(wanted);

        if(this[SLOT_IS_HTML])
            return new Element(this, HTML_NS, wanted.toLowerCase());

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
            throw domError("A prefixed element requires a namespaceURI.", 'NamespaceError');

        if(wanted === 'xmlns' || parsed.prefix === 'xmlns')
            if(ns !== XMLNS_NS)
                throw domError("The 'xmlns' prefix is reserved for the xmlns namespace.", 'NamespaceError');

        return new Element(this, ns, wanted);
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
            throw domError("CDATA sections are not supported in HTML documents.", 'NotSupportedError');

        if(String(data).indexOf(']]>') >= 0)
            throw domError("CDATA data must not contain ']]>'.", 'InvalidCharacterError');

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
            throw domError("Processing instructions are not supported in HTML documents.", 'NotSupportedError');

        if(String(data).indexOf('?>') >= 0)
            throw domError("Processing instruction data must not contain '?>'.", 'InvalidCharacterError');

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
        if(false
            || node === null
            || typeof node !== 'object'
            || typeof node.nodeType !== 'number'
        )
            throw domError("importNode requires a node.", 'TypeError');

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
 * htmlChildOf
 * The first HTML child of a document's html element with one of the local
 * names, or null when the document element is not an html element.
 */
function htmlChildOf(document /*:object*/, names /*:Array*/) /*:?object*/ {
    const root = document.documentElement;

    if(false
        || root === null
        || root.namespaceURI !== HTML_NS
        || root[SLOT_LOCAL_NAME] !== 'html'
    )
        return null;

    finding: for(let index = 0; index < root.childNodes.length; ++index) {
        const child = root.childNodes[index];

        if(true
            && child.nodeType === ELEMENT_NODE
            && child.namespaceURI === HTML_NS
            && names.indexOf(child[SLOT_LOCAL_NAME]) >= 0
        )
            return child;
    } // :finding

    return null;
}

/*
 * titleElementOf
 * A document's title element: an svg document element's SVG title child,
 * otherwise the first HTML title element in the document, or null.
 */
function titleElementOf(document /*:object*/) /*:?object*/ {
    const root = document.documentElement;

    if(true
        && root !== null
        && root.namespaceURI === SVG_NS
        && root[SLOT_LOCAL_NAME] === 'svg'
    ) {
        finding_svg: for(let index = 0; index < root.childNodes.length; ++index) {
            const child = root.childNodes[index];

            if(true
                && child.nodeType === ELEMENT_NODE
                && child.namespaceURI === SVG_NS
                && child[SLOT_LOCAL_NAME] === 'title'
            )
                return child;
        } // :finding_svg

        return null;
    }

    const elements = descendantElements(document);

    finding: for(let index = 0; index < elements.length; ++index) {
        if(elements[index].namespaceURI === HTML_NS && elements[index][SLOT_LOCAL_NAME] === 'title')
            return elements[index];
    } // :finding

    return null;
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
 * checkInsertion
 * Throws what DOM §4.2.3 says putting a node into a parent throws, before
 * a child or in its place (`replacing`), or at the end when `child` is null.
 */
function checkInsertion(parent /*:object*/, node /*:object*/, child /*:?object*/, replacing /*:boolean*/) {
    if(true
        && parent.nodeType !== DOCUMENT_NODE
        && parent.nodeType !== DOCUMENT_FRAGMENT_NODE
        && parent.nodeType !== ELEMENT_NODE
    )
        throw domError("This node type cannot have children.", 'HierarchyRequestError');

    if(false
        || node === null
        || typeof node !== 'object'
        || typeof node.nodeType !== 'number'
    )
        throw domError("The argument is not a node.", 'TypeError');

    climbing: for(let ancestor = parent; ancestor !== null; ancestor = ancestor.parentNode) {
        if(ancestor === node)
            throw domError("A node cannot be put inside itself or its descendant.", 'HierarchyRequestError');
    } // :climbing

    if(child !== null && (typeof child !== 'object' || child.parentNode !== parent))
        throw domError(replacing ? "The node to replace is not a child of this node." : "The reference node is not a child of this node.", 'NotFoundError');

    if(node.nodeType === DOCUMENT_NODE || node.nodeType === ATTRIBUTE_NODE)
        throw domError("A document or an attribute cannot be a child.", 'HierarchyRequestError');

    if((node.nodeType === TEXT_NODE || node.nodeType === CDATA_SECTION_NODE) && parent.nodeType === DOCUMENT_NODE)
        throw domError("A document cannot hold text.", 'HierarchyRequestError');

    if(node.nodeType === DOCUMENT_TYPE_NODE && parent.nodeType !== DOCUMENT_NODE)
        throw domError("Only a document can hold a doctype.", 'HierarchyRequestError');

    if(parent.nodeType !== DOCUMENT_NODE)
        return;

    // A document holds at most one element and one doctype, the doctype first.
    const siblings = parent.childNodes;
    const at = child === null ? siblings.length : siblings.indexOf(child);
    let elements = node.nodeType === ELEMENT_NODE ? 1 : 0;

    if(node.nodeType === DOCUMENT_FRAGMENT_NODE) {
        counting: for(let index = 0; index < node.childNodes.length; ++index) {
            const type = node.childNodes[index].nodeType;

            if(type === TEXT_NODE || type === CDATA_SECTION_NODE)
                throw domError("A document cannot hold text.", 'HierarchyRequestError');

            if(type === ELEMENT_NODE)
                ++elements;
        } // :counting

        if(elements > 1)
            throw domError("A document can hold only one element.", 'HierarchyRequestError');
    }

    checking: for(let index = 0; index < siblings.length; ++index) {
        const sibling = siblings[index];

        if(replacing && sibling === child)
            continue checking;

        if(elements === 1) {
            if(sibling.nodeType === ELEMENT_NODE)
                throw domError("A document can hold only one element.", 'HierarchyRequestError');

            if(sibling.nodeType === DOCUMENT_TYPE_NODE && (replacing ? index > at : index >= at))
                throw domError("A document's element must come after its doctype.", 'HierarchyRequestError');
        } else if(node.nodeType === DOCUMENT_TYPE_NODE) {
            if(sibling.nodeType === DOCUMENT_TYPE_NODE)
                throw domError("A document can hold only one doctype.", 'HierarchyRequestError');

            if(sibling.nodeType === ELEMENT_NODE && index < at)
                throw domError("A document's doctype must come before its element.", 'HierarchyRequestError');
        }
    } // :checking
}

/*
 * insertNode
 * Puts a node, or a fragment's children, into a parent before a child, or
 * at the end when it is null, moving them from where they were and into the
 * parent's document.
 */
function insertNode(parent /*:object*/, node /*:object*/, child /*:?object*/) /*:object*/ {
    checkInsertion(parent, node, child, false);

    const owner = parent.nodeType === DOCUMENT_NODE ? parent : parent.ownerDocument;
    const nodes = node.nodeType === DOCUMENT_FRAGMENT_NODE ? node.childNodes.slice() : [node];
    const reference = child === node ? node.nextSibling : child;

    placing: for(let index = 0; index < nodes.length; ++index) {
        const each = nodes[index];

        if(each.parentNode !== null)
            each.parentNode.removeChild(each);

        if(owner !== null && each.ownerDocument !== owner)
            setOwnerDocument(each, owner);

        each.parentNode = parent;

        if(reference === null)
            parent.childNodes.push(each);
        else
            parent.childNodes.splice(parent.childNodes.indexOf(reference), 0, each);
    } // :placing

    return node;
}

/*
 * appendParsed
 * Appends a node a parser has just made to an element of the tree it is
 * building. The node is new, in the same document, and goes where the parser
 * puts it, so none of appendChild's checks can fail.
 */
function appendParsed(parent /*:object*/, node /*:object*/) /*:void*/ {
    node.parentNode = parent;
    parent.childNodes.push(node);
}

/*
 * setOwnerDocument
 * Repoints a subtree at a new owner document, for a clone or a node moved
 * into another document.
 */
function setOwnerDocument(node /*:object*/, ownerDocument /*:object*/) {
    node.ownerDocument = ownerDocument;

    if(node.nodeType === ELEMENT_NODE) {
        node[SLOT_ADOPTED]();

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
        copy = new Text(node.ownerDocument, node.data)
    } else if(node.nodeType === CDATA_SECTION_NODE) {
        copy = new CDATASection(node.ownerDocument, node.data)
    } else if(node.nodeType === COMMENT_NODE) {
        copy = new Comment(node.ownerDocument, node.data)
    } else if(node.nodeType === PROCESSING_INSTRUCTION_NODE) {
        copy = new ProcessingInstruction(node.ownerDocument, node.target, node.data)
    } else if(node.nodeType === ATTRIBUTE_NODE) {
        copy = new Attr(node.ownerDocument, node.namespaceURI, node[SLOT_QNAME], node.value)
    } else if(node.nodeType === DOCUMENT_TYPE_NODE) {
        copy = new DocumentType(node.ownerDocument, node.name, node.publicId, node.systemId)
    } else if(node.nodeType === DOCUMENT_FRAGMENT_NODE) {
        copy = new DocumentFragment(node.ownerDocument)
    } else if(node.nodeType === DOCUMENT_NODE) {
        copy = new Document(node[SLOT_IS_HTML])
    } else {
        copy = new Node(node.nodeType, node.nodeName, node.ownerDocument)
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

            if(attribute.namespaceURI === XMLNS_NS)
                declarations[attribute[SLOT_PREFIX] === null ? '' : attribute[SLOT_LOCAL_NAME]] = attribute.value;
        } // :reading
    } // :applying

    return declarations;
}

/*
 * attributePrefix
 * The prefix to write an attribute in a namespace with: its own, when
 * nothing in scope binds that prefix; else one in scope bound to its
 * namespace; else a new one, ns1, ns2 and so on (DOM Parsing and
 * Serialization, "generate a prefix").
 */
function attributePrefix(attribute /*:object*/, declarations /*:object*/) /*:string*/ {
    const own = attribute[SLOT_PREFIX];

    if(own !== null && !Object.prototype.hasOwnProperty.call(declarations, own))
        return own;

    const prefixes = Object.keys(declarations);

    searching: for(let index = 0; index < prefixes.length; ++index) {
        if(prefixes[index] !== '' && declarations[prefixes[index]] === attribute.namespaceURI)
            return prefixes[index];
    } // :searching

    let count = 1;

    counting: while(Object.prototype.hasOwnProperty.call(declarations, 'ns' + count))
        ++count;

    return 'ns' + count;
}

/*
 * serializeNode
 * The XML serialization of a node under inherited namespace bindings.
 */
function serializeNode(node /*:object*/, inherited /*:object*/) /*:string*/ {
    if(node.nodeType === DOCUMENT_NODE) {
        let out = node[SLOT_XML_DECLARATION] === void null ? '' : '<?xml ' + node[SLOT_XML_DECLARATION] + '?>';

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
        let attributes = '';

        // The element's own declarations count first, so none is written twice.
        noting: for(let index = 0; index < node.attributes.length; ++index) {
            const attribute = node.attributes[index];

            if(attribute.namespaceURI === XMLNS_NS)
                declarations[attribute[SLOT_PREFIX] === null ? '' : attribute[SLOT_LOCAL_NAME]] = attribute.value;
        } // :noting

        // A declaration the element needs comes right after its name, before its
        // attributes (DOM Parsing and Serialization §5.2.1.1).
        if(true
            && node[SLOT_PREFIX] !== null
            && node[SLOT_PREFIX] !== 'xml'
            && node.namespaceURI !== null
            && declarations[node[SLOT_PREFIX]] !== node.namespaceURI
        ) {
            out += ' xmlns:' + node[SLOT_PREFIX] + '="' + escapeAttributeValue(node.namespaceURI) + '"';
            declarations[node[SLOT_PREFIX]] = node.namespaceURI;
        }

        if(node[SLOT_PREFIX] === null) {
            const inheritedDefault = declarations[''] === void null || declarations[''] === '' ? null : declarations[''];

            if(node.namespaceURI !== inheritedDefault) {
                if(node.namespaceURI !== null)
                    out += ' xmlns="' + escapeAttributeValue(node.namespaceURI) + '"';
                else
                    out += ' xmlns=""';

                declarations[''] = node.namespaceURI === null ? '' : node.namespaceURI;
            }
        }

        // An attribute in a namespace whose prefix isn't bound to it in scope
        // gets a prefix that is, declared just before the attribute.
        writing_attributes: for(let index = 0; index < node.attributes.length; ++index) {
            const attribute = node.attributes[index];
            let name = attribute[SLOT_QNAME];

            if(true
                && attribute.namespaceURI !== null
                && attribute.namespaceURI !== XMLNS_NS
                && attribute.namespaceURI !== XML_NS
                && (attribute[SLOT_PREFIX] === null || declarations[attribute[SLOT_PREFIX]] !== attribute.namespaceURI)
            ) {
                const prefix = attributePrefix(attribute, declarations);

                if(declarations[prefix] !== attribute.namespaceURI) {
                    attributes += ' xmlns:' + prefix + '="' + escapeAttributeValue(attribute.namespaceURI) + '"';
                    declarations[prefix] = attribute.namespaceURI;
                }

                name = prefix + ':' + attribute[SLOT_LOCAL_NAME];
            }

            attributes += ' ' + name + '="' + escapeAttributeValue(attribute.value) + '"';
        } // :writing_attributes

        out += attributes;

        // With no children, an element outside HTML closes itself; an HTML void
        // element is written "<br />", and any other HTML element gets its end tag.
        if(node.childNodes.length === 0) {
            if(node.namespaceURI !== HTML_NS)
                return out + '/>';

            if(VOID_ELEMENTS.indexOf(node[SLOT_LOCAL_NAME]) >= 0)
                return out + ' />';
        }

        out += '>';

        serializing_children: for(let index = 0; index < node.childNodes.length; ++index)
            out += serializeNode(node.childNodes[index], declarations);

        return out + '</' + node[SLOT_QNAME] + '>';
    }

    return '';
}

/*
 * serializeHTML
 * The HTML serialization of a node, as innerHTML and outerHTML give it in
 * an HTML document (HTML Standard §13.3): no namespace declarations, no
 * end tag for a void element, and raw text left as it is.
 */
function serializeHTML(node /*:object*/) /*:string*/ {
    if(node.nodeType === ELEMENT_NODE) {
        const byLocalName = node.namespaceURI === HTML_NS || node.namespaceURI === SVG_NS || node.namespaceURI === MATH_NS;
        const name = byLocalName ? node[SLOT_LOCAL_NAME] : node[SLOT_QNAME];
        let out = '<' + name;

        writing_attributes: for(let index = 0; index < node.attributes.length; ++index) {
            const attribute = node.attributes[index];

            out += ' ' + htmlAttributeName(attribute) + '="' + escapeHTML(attribute.value, true) + '"';
        } // :writing_attributes

        out += '>';

        if(node.namespaceURI === HTML_NS && VOID_ELEMENTS.indexOf(node[SLOT_LOCAL_NAME]) >= 0)
            return out;

        return out + serializeHTMLChildren(node) + '</' + name + '>';
    }

    if(node.nodeType === TEXT_NODE || node.nodeType === CDATA_SECTION_NODE) {
        const parent = node.parentNode;

        if(true
            && parent !== null
            && parent.nodeType === ELEMENT_NODE
            && parent.namespaceURI === HTML_NS
            && RAW_TEXT_PARENTS.indexOf(parent[SLOT_LOCAL_NAME]) >= 0
        )
            return node.data;

        return escapeHTML(node.data, false);
    }

    if(node.nodeType === COMMENT_NODE)
        return '<!--' + node.data + '-->';

    if(node.nodeType === PROCESSING_INSTRUCTION_NODE)
        return '<?' + node.target + ' ' + node.data + '>';

    if(node.nodeType === DOCUMENT_TYPE_NODE)
        return '<!DOCTYPE ' + node.name + '>';

    if(node.nodeType === DOCUMENT_NODE || node.nodeType === DOCUMENT_FRAGMENT_NODE)
        return serializeHTMLChildren(node);

    return '';
}

/*
 * serializeHTMLChildren
 * The HTML serialization of a node's children, one after another.
 */
function serializeHTMLChildren(node /*:object*/) /*:string*/ {
    let out = '';

    serializing: for(let index = 0; index < node.childNodes.length; ++index)
        out += serializeHTML(node.childNodes[index]);

    return out;
}

/*
 * htmlAttributeName
 * An attribute's name in HTML serialization: the local name, or for the
 * XML, xmlns and XLink namespaces their usual prefix and the local name.
 */
function htmlAttributeName(attribute /*:object*/) /*:string*/ {
    const local = attribute[SLOT_LOCAL_NAME];

    if(attribute.namespaceURI === null)
        return local;

    if(attribute.namespaceURI === XML_NS)
        return 'xml:' + local;

    if(attribute.namespaceURI === XMLNS_NS)
        return local === 'xmlns' ? 'xmlns' : 'xmlns:' + local;

    if(attribute.namespaceURI === XLINK_NS)
        return 'xlink:' + local;

    return attribute[SLOT_QNAME];
}

export class XMLSerializer {
    /*
     * serializeToString
     * The XML serialization of a node.
     */
    serializeToString(node /*:object*/) /*:string*/ {
        if(false
            || node === null
            || typeof node !== 'object'
            || typeof node.nodeType !== 'number'
        )
            throw domError("XMLSerializer.serializeToString requires a node.", 'TypeError');

        return serializeNode(node, {});
    }
}

// The pseudo-classes without an argument. The structural ones count an
// element's siblings; the never ones depend on a user or a window, which
// a parsed document has none of, so they match nothing, as in a browser.
const SIMPLE_PSEUDO_CLASSES = [
    'root', 'empty', 'scope', 'defined', 'link', 'any-link',
    'first-child', 'last-child', 'only-child', 'first-of-type', 'last-of-type', 'only-of-type',
    'checked', 'disabled', 'enabled', 'required', 'optional',
    'hover', 'active', 'focus', 'focus-visible', 'focus-within', 'visited', 'target'
];
const STRUCTURAL_PSEUDO_CLASSES = ['first-child', 'last-child', 'only-child', 'first-of-type', 'last-of-type', 'only-of-type'];
const NEVER_PSEUDO_CLASSES = ['hover', 'active', 'focus', 'focus-visible', 'focus-within', 'visited', 'target'];
const FUNCTIONAL_PSEUDO_CLASSES = ['not', 'is', 'where', 'has', 'nth-child', 'nth-last-child', 'nth-of-type', 'nth-last-of-type', 'lang'];

// Pseudo-classes a browser knows and this module doesn't match: refused
// even inside :is() and :where(), which would otherwise drop them.
const UNSUPPORTED_PSEUDO_CLASSES = [
    'read-only', 'read-write', 'placeholder-shown', 'default', 'indeterminate',
    'valid', 'invalid', 'in-range', 'out-of-range', 'user-valid', 'user-invalid', 'autofill',
    'dir', 'host', 'host-context', 'state', 'modal', 'open', 'popover-open',
    'fullscreen', 'picture-in-picture', 'current', 'past', 'future'
];

// The names a custom element can't take (HTML §4.13.3).
const RESERVED_CUSTOM_NAMES = ['annotation-xml', 'color-profile', 'font-face', 'font-face-src', 'font-face-uri', 'font-face-format', 'font-face-name', 'missing-glyph'];

// An input's types (HTML §4.10.5), and those the required attribute
// doesn't apply to.
const INPUT_TYPES = [
    'hidden', 'text', 'search', 'tel', 'url', 'email', 'password', 'date', 'month', 'week', 'time',
    'datetime-local', 'number', 'range', 'color', 'checkbox', 'radio', 'file', 'submit', 'image', 'reset', 'button'
];
const UNREQUIRABLE_INPUT_TYPES = ['hidden', 'range', 'color', 'submit', 'image', 'reset', 'button'];

// The elements :enabled and :disabled apply to (HTML §4.16.3).
const DISABLEABLE_ELEMENTS = ['button', 'input', 'select', 'textarea', 'optgroup', 'option', 'fieldset'];

// The attributes whose values a selector compares in any case, on an HTML
// element in an HTML document (HTML §4.16.2).
const CASELESS_ATTRIBUTES = [
    'accept', 'accept-charset', 'align', 'alink', 'axis', 'bgcolor', 'charset', 'checked', 'clear', 'codetype', 'color', 'compact',
    'declare', 'defer', 'dir', 'direction', 'disabled', 'enctype', 'face', 'frame', 'hreflang', 'http-equiv', 'lang', 'language',
    'link', 'media', 'method', 'multiple', 'nohref', 'noresize', 'noshade', 'nowrap', 'readonly', 'rel', 'rev', 'rules', 'scope',
    'scrolling', 'selected', 'shape', 'target', 'text', 'type', 'valign', 'valuetype', 'vlink'
];

// The elements that end the search for an option's optgroup or select.
const OPTION_FENCES = ['select', 'hr', 'datalist', 'option'];

// The first compound of a group inside :has(), which matches only the
// element :has() is tested on.
const HAS_ANCHOR = { anchor: true };

// How a selector a caller passes is read: every group valid, none relative.
const TOP_LEVEL_SELECTOR = { forgiving: false, relative: false, inHas: false };

/*
 * selectorError
 * The SyntaxError of a selector that is not valid.
 */
function selectorError(text /*:string*/) /*:Error*/ {
    return domError("Invalid selector '" + text + "'.", 'SyntaxError');
}

/*
 * unsupportedSelector
 * The SyntaxError of a valid selector this module can't match, marked so
 * that a forgiving list (:is, :where) passes it on rather than drop it.
 */
function unsupportedSelector(message /*:string*/) /*:Error*/ {
    const error = domError(message, 'SyntaxError');

    error[SLOT_UNSUPPORTED] = true;

    return error;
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
            quote = ch
        } else if(ch === '[') {
            ++depthBracket
        } else if(ch === ']') {
            --depthBracket
        } else if(ch === '(') {
            ++depthParen
        } else if(ch === ')') {
            --depthParen
        } else if(true
            && ch === ','
            && depthBracket === 0
            && depthParen === 0
        ) {
            groups.push(selector.slice(start, index));
            start = index + 1;
        }
    } // :scanning

    groups.push(selector.slice(start));

    return groups;
}

/*
 * closingParen
 * The index of the parenthesis that closes the one at a position, or -1.
 */
function closingParen(text /*:string*/, open /*:number*/) /*:number*/ {
    let depth = 0;
    let quote = '';

    scanning: for(let index = open; index < text.length; ++index) {
        const ch = text.charAt(index);

        if(quote !== '') {
            if(ch === quote)
                quote = '';
        } else if(ch === '"' || ch === "'") {
            quote = ch
        } else if(ch === '(') {
            ++depth
        } else if(ch === ')') {
            --depth;

            if(depth === 0)
                return index;
        }
    } // :scanning

    return -1;
}

/*
 * parseAnB
 * The An+B of a :nth-child() argument (CSS Syntax §6): odd, even, an
 * integer, or a step of n with an offset.
 */
function parseAnB(text /*:string*/) /*:object*/ {
    const value = text.toLowerCase();

    if(value === 'odd')
        return { a: 2, b: 1 };

    if(value === 'even')
        return { a: 2, b: 0 };

    const match = /^(?:([+-]?[0-9]+)|([+-]?)([0-9]*)n(?:[ \t\n\r\f]*([+-])[ \t\n\r\f]*([0-9]+))?)$/.exec(value);

    if(match === null)
        throw selectorError(text);

    if(match[1] !== void null)
        return { a: 0, b: parseInt(match[1], 10) };

    const step = match[3] === '' ? 1 : parseInt(match[3], 10);
    const offset = match[4] === void null ? 0 : parseInt(match[5], 10);

    return { a: match[2] === '-' ? -step : step, b: match[4] === '-' ? -offset : offset };
}

/*
 * parseNth
 * A structural pseudo-class: which end it counts from, whether it counts
 * only elements of the same type, and An+B with an optional "of S".
 */
function parseNth(name /*:string*/, argument /*:string*/, text /*:string*/, options /*:object*/) /*:object*/ {
    const ofType = name.slice(-8) === '-of-type';
    const pseudo = { kind: 'nth', a: 0, b: 1, fromEnd: name.indexOf('last') >= 0, ofType: ofType, of: null };

    if(name.indexOf('nth-') !== 0)
        return pseudo;

    const ofMatch = ofType ? null : /^([\s\S]*?)[ \t\n\r\f]+of[ \t\n\r\f]+([\s\S]+)$/i.exec(argument);
    const step = parseAnB(ofMatch === null ? argument : ofMatch[1]);

    pseudo.a = step.a;
    pseudo.b = step.b;

    if(ofMatch !== null)
        pseudo.of = parseSelectorList(ofMatch[2], { forgiving: false, relative: false, inHas: options.inHas });

    return pseudo;
}

/*
 * parsePseudoClass
 * One pseudo-class, by its lowercased name and its argument (null when it
 * has no parentheses), as the object matchesPseudo reads.
 */
function parsePseudoClass(name /*:string*/, argument /*:?string*/, text /*:string*/, options /*:object*/) /*:object*/ {
    if(SIMPLE_PSEUDO_CLASSES.indexOf(name) >= 0) {
        if(argument !== null)
            throw selectorError(text);

        if(STRUCTURAL_PSEUDO_CLASSES.indexOf(name) >= 0)
            return name.indexOf('only-') === 0 ? { kind: 'only', ofType: name === 'only-of-type', of: null } : parseNth(name, '', text, options);

        if(NEVER_PSEUDO_CLASSES.indexOf(name) >= 0)
            return { kind: 'never' };

        return { kind: name === 'any-link' ? 'link' : name };
    }

    if(UNSUPPORTED_PSEUDO_CLASSES.indexOf(name) >= 0)
        throw unsupportedSelector("The pseudo-class ':" + name + "' is not supported in '" + text + "'.");

    if(FUNCTIONAL_PSEUDO_CLASSES.indexOf(name) < 0 || argument === null)
        throw selectorError(text);

    if(name.indexOf('nth-') === 0)
        return parseNth(name, argument, text, options);

    if(name === 'lang') {
        if(!/^-?[A-Za-z_][-A-Za-z0-9_]*$/.test(argument))
            throw selectorError(text);

        return { kind: 'lang', language: argument.toLowerCase() };
    }

    if(name === 'has') {
        if(options.inHas)
            throw selectorError(text);

        return { kind: 'has', list: parseSelectorList(argument, { forgiving: false, relative: true, inHas: true }) };
    }

    // :not() takes a list that must all be valid; :is() and :where() drop
    // what is not, and differ only in specificity, which matching ignores.
    const forgiving = name !== 'not';

    return { kind: forgiving ? 'is' : 'not', list: parseSelectorList(argument, { forgiving: forgiving, relative: false, inHas: options.inHas }) };
}

/*
 * parseCompoundSelector
 * One compound selector: an optional tag with #id, .class, [attribute]
 * and pseudo-class conditions.
 */
function parseCompoundSelector(text /*:string*/, options /*:object*/) /*:object*/ {
    const selector = { anchor: false, namespace: null, tag: null, id: null, classes: [], attributes: [], pseudos: [] };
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
                throw selectorError(text);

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
                    quote = inner
                } else if(inner === ']') {
                    break finding_end
                }
            } // :finding_end

            if(end >= text.length)
                throw selectorError(text);

            const body = text.slice(index + 1, end).trim();
            const attrMatch = /^((?:[A-Za-z_][A-Za-z0-9_-]*|\*)\|)?([A-Za-z_][-A-Za-z0-9_:.]*)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))(?:\s*([iIsS]))?)?$/.exec(body);

            if(attrMatch === null)
                throw selectorError(text);

            const value = attrMatch[4] !== void null ? attrMatch[4] : attrMatch[5] !== void null ? attrMatch[5] : attrMatch[6] === void null ? null : attrMatch[6];
            const flag = attrMatch[7] === void null ? '' : attrMatch[7].toLowerCase();

            // A value compares in any case with the i flag, and, with no flag,
            // for the attributes HTML lists on an HTML element in an HTML
            // document (HTML §4.16.2).
            selector.attributes.push({
                name: attrMatch[2],
                operator: attrMatch[3] === void null ? null : attrMatch[3],
                value: value,
                lowered: value === null ? null : value.toLowerCase(),
                caseless: flag === 'i' ? 'always' : flag === '' && CASELESS_ATTRIBUTES.indexOf(attrMatch[2].toLowerCase()) >= 0 ? 'html' : 'never'
            });
            index = end + 1;
        } else if(ch === ':') {
            if(text.charAt(index + 1) === ':')
                throw domError("Pseudo-elements are not supported in '" + text + "'.", 'SyntaxError');

            const nameMatch = /^[A-Za-z][-A-Za-z0-9]*/.exec(text.slice(index + 1));

            if(nameMatch === null)
                throw selectorError(text);

            let end = index + 1 + nameMatch[0].length;
            let argument = null;

            if(text.charAt(end) === '(') {
                const close = closingParen(text, end);

                if(close < 0)
                    throw selectorError(text);

                argument = text.slice(end + 1, close).trim();
                end = close + 1;
            }

            selector.pseudos.push(parsePseudoClass(nameMatch[0].toLowerCase(), argument, text, options));
            index = end;
        } else {
            throw selectorError(text)
        }
    } // :reading

    if(true
        && selector.tag === null
        && selector.id === null
        && selector.classes.length === 0
        && selector.attributes.length === 0
        && selector.pseudos.length === 0
        && selector.namespace === null
    )
        throw selectorError(text);

    selector.wantedTag = selector.tag === null ? null : selector.tag.toLowerCase();

    return selector;
}

/*
 * parseSelectorGroup
 * One complex selector: compounds joined by the descendant (a space),
 * child (>), next-sibling (+) and subsequent-sibling (~) combinators.
 * A relative one, inside :has(), may start with a combinator, and begins
 * with the element :has() is tested on.
 */
function parseSelectorGroup(group /*:string*/, options /*:object*/) /*:object*/ {
    const compounds = [];
    const combinators = [];
    let combinator = null;
    let index = 0;

    if(options.relative) {
        compounds.push(HAS_ANCHOR);
        combinators.push(null);
    }

    reading: while(index < group.length) {
        index = skipWhitespace(group, index);

        if(index >= group.length)
            break reading;

        const ch = group.charAt(index);

        if(false
            || ch === '>'
            || ch === '+'
            || ch === '~'
        ) {
            if(compounds.length === 0 || combinator !== null)
                throw selectorError(group);

            combinator = ch;
            ++index;

            continue reading;
        }

        let depthBracket = 0;
        let depthParen = 0;
        let quote = '';
        const start = index;

        scanning: for(; index < group.length; ++index) {
            const inner = group.charAt(index);

            if(quote !== '') {
                if(inner === quote)
                    quote = '';
            } else if(inner === '"' || inner === "'") {
                quote = inner
            } else if(inner === '[') {
                ++depthBracket
            } else if(inner === ']') {
                --depthBracket
            } else if(inner === '(') {
                ++depthParen
            } else if(inner === ')') {
                --depthParen
            } else if(true
                && depthBracket === 0
                && depthParen === 0
                && (isWhitespaceCode(group.charCodeAt(index)) || inner === '>' || inner === '+' || inner === '~')
            ) {
                break scanning
            }
        } // :scanning

        compounds.push(parseCompoundSelector(group.slice(start, index), options));
        combinators.push(combinator);
        combinator = null;
    } // :reading

    if(false
        || combinator !== null
        || compounds.length === 0
        || compounds.length === 1 && options.relative
    )
        throw selectorError(group);

    return { compounds: compounds, combinators: combinators };
}

/*
 * parseSelectorList
 * A selector list as parsed groups. A forgiving list (:is, :where) drops
 * a group that is not valid; a relative one (:has) lets each group start
 * with a combinator.
 */
function parseSelectorList(text /*:string*/, options /*:object*/) /*:Array*/ {
    const groups = splitSelectorGroups(text);
    const parsed = [];

    parsing: for(let index = 0; index < groups.length; ++index) {
        const group = groups[index].trim();

        if(!options.forgiving) {
            if(group === '')
                throw selectorError(text);

            parsed.push(parseSelectorGroup(group, options));

            continue parsing;
        }

        try {
            if(group !== '')
                parsed.push(parseSelectorGroup(group, options));
        } catch(error) {
            if(error.name !== 'SyntaxError' || error[SLOT_UNSUPPORTED] === true)
                throw error;
        }
    } // :parsing

    return parsed;
}

/*
 * parseSelector
 * A full selector as parsed groups.
 */
function parseSelector(selector /*:string*/) /*:Array*/ {
    if(typeof selector !== 'string')
        throw domError("A selector must be a string.", 'TypeError');

    if(selector.trim() === '')
        throw domError("The selector is empty.", 'SyntaxError');

    return parseSelectorList(selector, TOP_LEVEL_SELECTOR);
}

/*
 * isHTMLNamed
 * Whether a node is the HTML element of a local name.
 */
function isHTMLNamed(node /*:object*/, name /*:string*/) /*:boolean*/ {
    return node !== null && node.nodeType === ELEMENT_NODE && node.namespaceURI === HTML_NS && node[SLOT_LOCAL_NAME] === name;
}

/*
 * siblingPosition
 * An element's place, counted from 1 at the first or the last, among its
 * parent's element children that count for a structural pseudo-class.
 * An element without a parent is the only one of its kind.
 */
function siblingPosition(element /*:object*/, pseudo /*:object*/, context /*:object*/, fromEnd /*:boolean*/) /*:number*/ {
    const parent = element.parentNode;

    if(parent === null)
        return 1;

    const siblings = parent.childNodes;
    const step = fromEnd ? -1 : 1;
    let position = 0;

    counting: for(let index = fromEnd ? siblings.length - 1 : 0; index >= 0 && index < siblings.length; index += step) {
        const sibling = siblings[index];

        if(sibling.nodeType !== ELEMENT_NODE)
            continue counting;

        if(pseudo.ofType) {
            if(sibling.namespaceURI === element.namespaceURI && sibling[SLOT_LOCAL_NAME] === element[SLOT_LOCAL_NAME])
                ++position;
        } else if(pseudo.of === null || matchesGroups(sibling, pseudo.of, context)) {
            ++position
        }

        if(sibling === element)
            return position;
    } // :counting

    return position;
}

/*
 * matchesNth
 * Whether a position is An+B for some n of 0 or more.
 */
function matchesNth(position /*:number*/, a /*:number*/, b /*:number*/) /*:boolean*/ {
    if(a === 0)
        return position === b;

    const steps = (position - b) / a;

    return steps >= 0 && steps === Math.floor(steps);
}

/*
 * isEmptyElement
 * Whether an element has no element children and no text (:empty):
 * comments, processing instructions and empty text nodes don't count.
 */
function isEmptyElement(element /*:object*/) /*:boolean*/ {
    const children = element.childNodes;

    checking: for(let index = 0; index < children.length; ++index) {
        const child = children[index];

        if(child.nodeType === ELEMENT_NODE)
            return false;

        if((child.nodeType === TEXT_NODE || child.nodeType === CDATA_SECTION_NODE) && child.data.length > 0)
            return false;
    } // :checking

    return true;
}

/*
 * isCustomElementName
 * Whether a name is a valid custom element name (HTML §4.13.3), here as
 * a lowercase ASCII letter, a hyphen later on, no ASCII uppercase, and
 * none of the reserved names.
 */
function isCustomElementName(name /*:string*/) /*:boolean*/ {
    return /^[a-z][^A-Z]*$/.test(name) && name.indexOf('-') > 0 && RESERVED_CUSTOM_NAMES.indexOf(name) < 0;
}

/*
 * inputType
 * An input element's type, lowercased, or "text" for a missing or unknown
 * one.
 */
function inputType(element /*:object*/) /*:string*/ {
    const type = (element.getAttribute('type') || '').toLowerCase();

    return INPUT_TYPES.indexOf(type) >= 0 ? type : 'text';
}

/*
 * formOwner
 * The form an element belongs to: the one its form attribute names, or
 * else the nearest form around it; null for none.
 */
function formOwner(element /*:object*/) /*:?object*/ {
    const formId = element.getAttribute('form');

    if(formId !== null) {
        if(formId === '')
            return null;

        const elements = descendantElements(element.getRootNode());

        searching: for(let index = 0; index < elements.length; ++index) {
            if(elements[index].getAttribute('id') === formId)
                return isHTMLNamed(elements[index], 'form') ? elements[index] : null;
        } // :searching

        return null;
    }

    climbing: for(let ancestor = element.parentNode; ancestor !== null; ancestor = ancestor.parentNode) {
        if(isHTMLNamed(ancestor, 'form'))
            return ancestor;
    } // :climbing

    return null;
}

/*
 * isCheckedRadio
 * Whether a radio button with a checked attribute stays checked: checking
 * one in a group unchecks the rest, so of those the last in tree order
 * wins. A group is the radio buttons of one name and one form owner.
 */
function isCheckedRadio(element /*:object*/) /*:boolean*/ {
    const name = element.getAttribute('name');

    if(name === null || name === '')
        return true;

    const owner = formOwner(element);
    const elements = descendantElements(element.getRootNode());
    let after = false;

    checking: for(let index = 0; index < elements.length; ++index) {
        const other = elements[index];

        if(other === element) {
            after = true;

            continue checking;
        }

        if(false
            || !after
            || !isHTMLNamed(other, 'input')
            || !other.hasAttribute('checked')
            || other.getAttribute('name') !== name
            || inputType(other) !== 'radio'
        )
            continue checking;

        if(formOwner(other) === owner)
            return false;
    } // :checking

    return true;
}

/*
 * isDisabledOption
 * Whether an option is disabled (HTML §4.10.10): by its own attribute, or
 * by the nearest optgroup around it, unless a select, hr, datalist or
 * option comes first.
 */
function isDisabledOption(option /*:object*/) /*:boolean*/ {
    if(option.hasAttribute('disabled'))
        return true;

    climbing: for(let ancestor = option.parentNode; ancestor !== null && ancestor.nodeType === ELEMENT_NODE; ancestor = ancestor.parentNode) {
        if(ancestor.namespaceURI !== HTML_NS)
            continue climbing;

        if(OPTION_FENCES.indexOf(ancestor[SLOT_LOCAL_NAME]) >= 0)
            return false;

        if(ancestor[SLOT_LOCAL_NAME] === 'optgroup')
            return ancestor.hasAttribute('disabled');
    } // :climbing

    return false;
}

/*
 * nearestSelect
 * The select an option belongs to (HTML §4.10.10, "nearest ancestor
 * select"): the nearest one around it, with at most one optgroup between
 * and no datalist, hr, option or selectedcontent; null for none.
 */
function nearestSelect(option /*:object*/) /*:?object*/ {
    let optgroup = false;

    climbing: for(let ancestor = option.parentNode; ancestor !== null && ancestor.nodeType === ELEMENT_NODE; ancestor = ancestor.parentNode) {
        if(ancestor.namespaceURI !== HTML_NS)
            continue climbing;

        const name = ancestor[SLOT_LOCAL_NAME];

        if(name === 'select')
            return ancestor;

        if(name === 'optgroup') {
            if(optgroup)
                return null;

            optgroup = true;
        } else if(OPTION_FENCES.indexOf(name) >= 0 || name === 'selectedcontent') {
            return null
        }
    } // :climbing

    return null;
}

/*
 * collectOptions
 * A select's list of options (HTML §4.10.7), in tree order: the options
 * below it, but not those inside another select, an hr, an option, a
 * datalist, a selectedcontent, or an optgroup inside an optgroup.
 */
function collectOptions(node /*:object*/, options /*:Array*/, inOptgroup /*:boolean*/) /*:Array*/ {
    collecting: for(let index = 0; index < node.childNodes.length; ++index) {
        const child = node.childNodes[index];

        if(child.nodeType !== ELEMENT_NODE)
            continue collecting;

        const html = child.namespaceURI === HTML_NS;
        const name = child[SLOT_LOCAL_NAME];

        if(html && name === 'option')
            options.push(child);

        if(html && (OPTION_FENCES.indexOf(name) >= 0 || name === 'selectedcontent' || name === 'optgroup' && inOptgroup))
            continue collecting;

        collectOptions(child, options, inOptgroup || html && name === 'optgroup');
    } // :collecting

    return options;
}

/*
 * isSelectedOption
 * Whether an option is selected (HTML §4.10.7, "selectedness setting
 * algorithm"). In a select that picks one, the last option with a
 * selected attribute wins, and with none a drop-down box (a size of 0 or
 * 1, as browsers read it) picks its first option that is not disabled.
 */
function isSelectedOption(option /*:object*/) /*:boolean*/ {
    const select = nearestSelect(option);

    if(select === null || select.hasAttribute('multiple'))
        return option.hasAttribute('selected');

    const options = collectOptions(select, [], false);
    let chosen = null;

    choosing: for(let index = 0; index < options.length; ++index) {
        if(options[index].hasAttribute('selected'))
            chosen = options[index];
    } // :choosing

    const size = /^[ \t\n\f\r]*\+?([0-9]+)/.exec(select.getAttribute('size') || '');

    if(chosen === null && (size === null || parseInt(size[1], 10) <= 1)) {
        defaulting: for(let index = 0; index < options.length; ++index) {
            if(!isDisabledOption(options[index])) {
                chosen = options[index];

                break defaulting;
            }
        } // :defaulting
    }

    return chosen === option;
}

/*
 * isChecked
 * Whether an element matches :checked: a checked checkbox or radio
 * button, or a selected option.
 */
function isChecked(element /*:object*/) /*:boolean*/ {
    if(isHTMLNamed(element, 'option'))
        return isSelectedOption(element);

    if(!isHTMLNamed(element, 'input') || !element.hasAttribute('checked'))
        return false;

    const type = inputType(element);

    return type === 'checkbox' || type === 'radio' && isCheckedRadio(element);
}

/*
 * isDisabled
 * Whether an element :enabled and :disabled apply to is disabled: by its
 * own attribute, an option by its optgroup's, and a form control or a
 * fieldset by a disabled fieldset around it, outside that fieldset's
 * first legend.
 */
function isDisabled(element /*:object*/) /*:boolean*/ {
    const name = element[SLOT_LOCAL_NAME];

    if(element.hasAttribute('disabled'))
        return true;

    if(name === 'optgroup')
        return false;

    if(name === 'option')
        return isDisabledOption(element);

    let child = element;

    climbing: for(let ancestor = element.parentNode; ancestor !== null && ancestor.nodeType === ELEMENT_NODE; ancestor = ancestor.parentNode) {
        if(isHTMLNamed(ancestor, 'fieldset') && ancestor.hasAttribute('disabled')) {
            let legend = null;

            finding_legend: for(let index = 0; index < ancestor.childNodes.length; ++index) {
                if(isHTMLNamed(ancestor.childNodes[index], 'legend')) {
                    legend = ancestor.childNodes[index];

                    break finding_legend;
                }
            } // :finding_legend

            if(child !== legend)
                return true;
        }

        child = ancestor;
    } // :climbing

    return false;
}

/*
 * requirable
 * Whether :required and :optional apply to an element: an input whose
 * type takes the required attribute, a select or a textarea.
 */
function requirable(element /*:object*/) /*:boolean*/ {
    if(element.namespaceURI !== HTML_NS)
        return false;

    if(element[SLOT_LOCAL_NAME] === 'input')
        return UNREQUIRABLE_INPUT_TYPES.indexOf(inputType(element)) < 0;

    return element[SLOT_LOCAL_NAME] === 'select' || element[SLOT_LOCAL_NAME] === 'textarea';
}

/*
 * languageOf
 * An element's language: the nearest xml:lang, or lang on an HTML or SVG
 * element, at it or above it; null when none says.
 */
function languageOf(element /*:object*/) /*:?string*/ {
    climbing: for(let current = element; current !== null && current.nodeType === ELEMENT_NODE; current = current.parentNode) {
        const xmlLang = current.getAttributeNS(XML_NS, 'lang');

        if(xmlLang !== null)
            return xmlLang;

        if(current.namespaceURI === HTML_NS || current.namespaceURI === SVG_NS) {
            const lang = current.getAttributeNS(null, 'lang');

            if(lang !== null)
                return lang;
        }
    } // :climbing

    return null;
}

/*
 * matchesHas
 * Whether an element has a relative of one of :has()'s groups: among its
 * descendants, or for a group that starts with + or ~, among its later
 * siblings and their descendants.
 */
function matchesHas(element /*:object*/, groups /*:Array*/, context /*:object*/) /*:boolean*/ {
    const inner = { scope: context.scope, anchor: element };

    checking: for(let index = 0; index < groups.length; ++index) {
        const group = groups[index];
        const leading = group.combinators[1];
        const around = leading === '+' || leading === '~' ? element.parentNode : element;

        if(around === null)
            continue checking;

        const candidates = descendantElements(around);

        testing: for(let candidate = 0; candidate < candidates.length; ++candidate) {
            if(matchSelectorSequence(candidates[candidate], group, group.compounds.length - 1, inner))
                return true;
        } // :testing
    } // :checking

    return false;
}

/*
 * matchesPseudo
 * Whether an element satisfies one parsed pseudo-class.
 */
function matchesPseudo(element /*:object*/, pseudo /*:object*/, context /*:object*/) /*:boolean*/ {
    switch(pseudo.kind) {
        case 'nth': {
            // With "of S", an element outside S has no place to count.
            if(pseudo.of !== null && !matchesGroups(element, pseudo.of, context))
                return false;

            return matchesNth(siblingPosition(element, pseudo, context, pseudo.fromEnd), pseudo.a, pseudo.b);
        }
        case 'only': { return siblingPosition(element, pseudo, context, false) === 1 && siblingPosition(element, pseudo, context, true) === 1 }
        case 'root': { return element.parentNode !== null && element.parentNode.nodeType === DOCUMENT_NODE }
        case 'scope': { return element === context.scope }
        case 'empty': { return isEmptyElement(element) }
        case 'defined': { return element.namespaceURI !== HTML_NS || !isCustomElementName(element[SLOT_LOCAL_NAME]) }
        case 'link': { return (isHTMLNamed(element, 'a') || isHTMLNamed(element, 'area')) && element.hasAttribute('href') }
        case 'checked': { return isChecked(element) }
        case 'disabled': { return element.namespaceURI === HTML_NS && DISABLEABLE_ELEMENTS.indexOf(element[SLOT_LOCAL_NAME]) >= 0 && isDisabled(element) }
        case 'enabled': { return element.namespaceURI === HTML_NS && DISABLEABLE_ELEMENTS.indexOf(element[SLOT_LOCAL_NAME]) >= 0 && !isDisabled(element) }
        case 'required': { return requirable(element) && element.hasAttribute('required') }
        case 'optional': { return requirable(element) && !element.hasAttribute('required') }
        case 'lang': {
            const language = languageOf(element);

            if(language === null || language === '')
                return false;

            const lowered = language.toLowerCase();

            return lowered === pseudo.language || lowered.slice(0, pseudo.language.length + 1) === pseudo.language + '-';
        }
        case 'not': { return !matchesGroups(element, pseudo.list, context) }
        case 'is': { return matchesGroups(element, pseudo.list, context) }
        case 'has': { return matchesHas(element, pseudo.list, context) }
        default: { return false }
    } // :switch pseudo.kind
}

/*
 * matchesCompound
 * Whether an element satisfies one compound selector.
 */
function matchesCompound(element /*:object*/, selector /*:object*/, context /*:object*/) /*:boolean*/ {
    if(selector.anchor)
        return element === context.anchor;

    if(selector.namespace !== null && selector.namespace !== '*') {
        const bound = lookupPrefix(element, selector.namespace);

        if(selector.namespace.indexOf(':') >= 0 || selector.namespace.indexOf('/') >= 0) {
            if(element.namespaceURI !== selector.namespace)
                return false;
        } else if(bound !== element.namespaceURI) {
            return false
        }
    }

    // A type selector names a local name, in any case for an HTML element
    // in an HTML document (Selectors 4 §5.1).
    if(selector.tag !== null && selector.tag !== '*') {
        if(element[SLOT_LOCAL_NAME] !== (element[SLOT_HTML_ELEMENT] ? selector.wantedTag : selector.tag))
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
        let actual = element.getAttribute(condition.name);

        if(actual === null)
            return false;

        if(condition.operator === null)
            continue checking_attributes;

        let wanted = condition.value;

        if(condition.caseless === 'always' || condition.caseless === 'html' && element[SLOT_HTML_ELEMENT]) {
            actual = actual.toLowerCase();
            wanted = condition.lowered;
        }

        if(condition.operator === '=') {
            if(actual !== wanted)
                return false;
        } else if(condition.operator === '~=') {
            if(actual.split(/\s+/).indexOf(wanted) < 0)
                return false;
        } else if(condition.operator === '|=') {
            if(actual !== wanted && actual.slice(0, wanted.length + 1) !== wanted + '-')
                return false;
        } else if(condition.operator === '^=') {
            if(wanted === '' || actual.slice(0, wanted.length) !== wanted)
                return false;
        } else if(condition.operator === '$=') {
            if(wanted === '' || actual.slice(actual.length - wanted.length) !== wanted)
                return false;
        } else if(condition.operator === '*=') {
            if(wanted === '' || actual.indexOf(wanted) < 0)
                return false;
        }
    } // :checking_attributes

    checking_pseudos: for(let index = 0; index < selector.pseudos.length; ++index) {
        if(!matchesPseudo(element, selector.pseudos[index], context))
            return false;
    } // :checking_pseudos

    return true;
}

/*
 * matchSelectorSequence
 * Whether an element matches a parsed group, working right to left.
 */
function matchSelectorSequence(element /*:object*/, parsed /*:object*/, position /*:number*/, context /*:object*/) /*:boolean*/ {
    if(!matchesCompound(element, parsed.compounds[position], context))
        return false;

    if(position === 0)
        return true;

    const combinator = parsed.combinators[position];
    const parent = element.parentNode;

    if(parent === null)
        return false;

    if(combinator === '>')
        return parent.nodeType === ELEMENT_NODE && matchSelectorSequence(parent, parsed, position - 1, context);

    if(combinator === '+' || combinator === '~') {
        const siblings = parent.childNodes;

        going_back: for(let index = siblings.indexOf(element) - 1; index >= 0; --index) {
            if(siblings[index].nodeType !== ELEMENT_NODE)
                continue going_back;

            if(matchSelectorSequence(siblings[index], parsed, position - 1, context))
                return true;

            if(combinator === '+')
                return false;
        } // :going_back

        return false;
    }

    climbing: for(let ancestor = parent; ancestor !== null; ancestor = ancestor.parentNode) {
        if(ancestor.nodeType === ELEMENT_NODE && matchSelectorSequence(ancestor, parsed, position - 1, context))
            return true;
    } // :climbing

    return false;
}

/*
 * matchesGroups
 * Whether an element matches any group of a parsed selector list.
 */
function matchesGroups(element /*:object*/, groups /*:Array*/, context /*:object*/) /*:boolean*/ {
    matching: for(let index = 0; index < groups.length; ++index) {
        if(matchSelectorSequence(element, groups[index], groups[index].compounds.length - 1, context))
            return true;
    } // :matching

    return false;
}

/*
 * selectorContext
 * What matching needs beside the element: the element :scope stands for
 * (a document's root element, when a document is queried; none for a
 * fragment), and the element :has() is being tested on.
 */
function selectorContext(node /*:object*/) /*:object*/ {
    if(node.nodeType === ELEMENT_NODE)
        return { scope: node, anchor: null };

    return { scope: node.nodeType === DOCUMENT_NODE ? node.documentElement : null, anchor: null };
}

/*
 * querySelectorAllImpl
 * Every descendant element matching a selector, in document order.
 */
function querySelectorAllImpl(node /*:object*/, selector /*:string*/) /*:Array*/ {
    const groups = parseSelector(selector);
    const context = selectorContext(node);
    const candidates = descendantElements(node);
    const found = [];

    testing: for(let index = 0; index < candidates.length; ++index) {
        if(matchesGroups(candidates[index], groups, context))
            found.push(candidates[index]);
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
            quote = ch
        } else if(ch === '[') {
            ++depth
        } else if(ch === ']') {
            --depth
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
    const root = new Element(document, PARSERERROR_NS, 'parsererror');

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
    let index = source.charCodeAt(0) === 0xFEFF /* <ZWNBSP> */ ? 1 : 0;

    function fail(message) {
        throw xmlError(message);
    }

    function lookupScope(prefix) {
        searching: for(let depth = scopes.length - 1; depth >= 0; --depth) {
            if(Object.prototype.hasOwnProperty.call(scopes[depth], prefix))
                return scopes[depth][prefix];
        } // :searching

        return void null;
    }

    /*
     * appendNode
     * Puts a node into the open element, or into the document, which
     * holds one element only.
     */
    function appendNode(node) {
        if(stack.length > 0) {
            appendParsed(stack[stack.length - 1], node)
        } else {
            if(node.nodeType === ELEMENT_NODE) {
                if(rootSeen)
                    fail('The document has more than one root element.');

                rootSeen = true;
            }

            document.appendChild(node);
        }
    }

    /*
     * appendText
     * Adds text, its references decoded, to the open element; outside
     * the root element only white space may stand.
     */
    function appendText(raw) {
        const text = decodeEntities(normalizeLineEndings(raw), true);

        if(stack.length === 0) {
            if(text.trim() !== '')
                fail('Text outside the root element.');

            return;
        }

        if(text !== '')
            appendParsed(stack[stack.length - 1], new Text(document, text));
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

            appendParsed(stack[stack.length - 1], new CDATASection(document, normalizeLineEndings(source.slice(index + 9, end))));
            index = end + 3;

            continue scanning;
        }

        if(source.slice(index, index + 9) === '<!DOCTYPE') {
            if(stack.length > 0)
                fail('A doctype inside the root element.');

            if(rootSeen)
                fail('A doctype after the root element.');

            if(document.doctype !== null)
                fail('A second doctype.');

            const info = parseDoctype(source, index, document);

            appendNode(info.node);
            index = info.end;

            continue scanning;
        }

        if(source.charAt(index + 1) === '!') {
            fail('Unsupported markup declaration.')
        }

        if(source.charAt(index + 1) === '?') {
            const targetInfo = scanName(source, index + 2);

            if(targetInfo.name === '')
                fail('A processing instruction needs a target.');

            if(true
                && targetInfo.name.toLowerCase() === 'xml'
                && index !== 0
                && !(index === 1 && source.charCodeAt(0) === 0xFEFF /* <ZWNBSP> */)
            )
                fail('The XML declaration is only allowed at the start.');

            const end = source.indexOf('?>', targetInfo.end);

            if(end < 0)
                fail('Unterminated processing instruction.');

            let data = normalizeLineEndings(source.slice(targetInfo.end, end));

            if(data.charAt(0) !== '' && isWhitespaceCode(data.charCodeAt(0)))
                data = data.slice(skipWhitespace(data, 0));

            // The XML declaration is no node; the document keeps it for XMLSerializer,
            // as browsers do.
            if(targetInfo.name === 'xml')
                document[SLOT_XML_DECLARATION] = data;
            else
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
        } // :scanning | reading_attributes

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

            // A default namespace declaration is in the xmlns namespace too.
            if(raw.qname === 'xmlns') {
                attributeNamespace = XMLNS_NS
            } else if(raw.prefix !== null) {
                if(raw.prefix === 'xmlns') {
                    attributeNamespace = XMLNS_NS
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

        if(false
            || isWhitespaceCode(code)
            || source.charAt(index) === '/'
            || source.charAt(index) === '>'
        )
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
            break reading_attributes;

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

            if(false
                || isWhitespaceCode(code)
                || ch === '='
                || ch === '/'
                || ch === '>'
            )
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
        if(false
            || element[SLOT_LOCAL_NAME] === 'mi'
            || element[SLOT_LOCAL_NAME] === 'mo'
            || element[SLOT_LOCAL_NAME] === 'mn'
            || element[SLOT_LOCAL_NAME] === 'ms'
            || element[SLOT_LOCAL_NAME] === 'mtext'
        )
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

    if(source.charCodeAt(0) === 0xFEFF /* <ZWNBSP> */)
        source = source.slice(1);

    const lowerSource = source.toLowerCase();
    const document = new Document(true);
    const htmlElement = document.createElement('html');
    const headElement = document.createElement('head');
    const bodyElement = document.createElement('body');

    document.appendChild(htmlElement);
    appendParsed(htmlElement, headElement);
    appendParsed(htmlElement, bodyElement);

    let stack = [htmlElement];
    let bodyStarted = false;
    let colgroupOpened = false;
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
            appendParsed(parent, new Text(document, text));
    }

    /*
     * insertText
     * Adds text where the parser is. Before the body starts, white
     * space is dropped, and any other text starts the body.
     */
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

        appendParsed(parent, new Comment(document, data));
    }

    function mergeAttributes(element, rawAttributes) {
        merging: for(let attrIndex = 0; attrIndex < rawAttributes.length; ++attrIndex) {
            if(!element.hasAttribute(rawAttributes[attrIndex].name))
                element.setAttribute(rawAttributes[attrIndex].name, rawAttributes[attrIndex].value);
        } // :merging
    }

    /*
     * closeOpenElement
     * Closes the innermost open element named in `names`, with what is
     * open inside it, unless one named in `boundaries` comes first.
     */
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

    /*
     * applyImpliedCloses
     * Closes what a start tag ends without an end tag of its own: an
     * open li before another li, a p before a block, and the like.
     */
    function applyImpliedCloses(tag) {
        // A colgroup holds only cols, so any other start tag closes it
        // (HTML §13.2.6.4.12).
        if(true
            && colgroupOpened
            && tag !== 'col'
            && current()[SLOT_LOCAL_NAME] === 'colgroup'
        )
            stack.pop();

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

        // A row right in a table goes in a tbody the page left out, and a
        // cell outside a row in a tr too (§13.2.6.4.9, §13.2.6.4.13).
        if(tag === 'tr') {
            closeOpenElement(['td', 'th'], ['tr', 'table', 'body', 'html']);
            closeOpenElement(['tr'], ['table', 'thead', 'tbody', 'tfoot', 'body', 'html']);

            if(current()[SLOT_LOCAL_NAME] === 'table')
                openWrapper('tbody');

            return;
        }

        if(tag === 'td' || tag === 'th') {
            closeOpenElement(['td', 'th'], ['tr', 'table', 'body', 'html']);

            const open = current()[SLOT_LOCAL_NAME];

            if(open === 'table')
                openWrapper('tbody');

            if(false
                || open === 'table'
                || open === 'tbody'
                || open === 'thead'
                || open === 'tfoot'
            )
                openWrapper('tr');

            return;
        }

        // A col right in a table goes in a colgroup the page left out.
        if(tag === 'col' || tag === 'colgroup') {
            colgroupOpened = true;

            if(tag === 'col' && current()[SLOT_LOCAL_NAME] === 'table')
                openWrapper('colgroup');

            return;
        }

        if(false
            || tag === 'thead'
            || tag === 'tbody'
            || tag === 'tfoot'
        ) {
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

    /*
     * openWrapper
     * Opens an element a page left out, where the parser is.
     */
    function openWrapper(name) {
        const wrapper = makeElement({ attributes: [] }, HTML_NS, name);

        appendParsed(current(), wrapper);
        stack.push(wrapper);
    }

    /*
     * makeElement
     * An element for a start tag, in a namespace, with the tag's
     * attributes; of two with one name, the first is kept.
     */
    function makeElement(info, namespace, qname) {
        const element = new Element(document, namespace, qname);
        const seen = [];

        adding_attributes: for(let attrIndex = 0; attrIndex < info.attributes.length; ++attrIndex) {
            const raw = info.attributes[attrIndex];
            let attrName = raw.name;

            // A foreign element's attribute names are lowercase too, but for
            // SVG's camel-case ones and MathML's definitionURL.
            if(namespace === SVG_NS && Object.prototype.hasOwnProperty.call(SVG_ATTR_CASE, raw.name))
                attrName = SVG_ATTR_CASE[raw.name];
            else if(namespace === MATH_NS && raw.name === 'definitionurl')
                attrName = 'definitionURL';

            if(seen.indexOf(attrName) >= 0)
                continue adding_attributes;

            seen.push(attrName);

            // Only a foreign element's attributes from one short list get a
            // namespace; any other name with a colon is a plain name.
            const attrNamespace = namespace !== HTML_NS && Object.prototype.hasOwnProperty.call(FOREIGN_ATTRIBUTES, attrName) ? FOREIGN_ATTRIBUTES[attrName] : null;

            const attribute = new Attr(document, attrNamespace, attrName, raw.value);

            attribute.ownerElement = element;
            element.attributes.push(attribute);
        } // :adding_attributes

        return element;
    }

    /*
     * insertElement
     * Handles a start tag: html, head and body add their attributes to
     * the document's own and give null; any other tag's element goes
     * where the parser is, is opened unless it is void or closes itself,
     * and is returned.
     */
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

        // A foreign element's name is lowercase, as the tokenizer made it,
        // but for SVG's camel-case names (HTML §13.2.6.5).
        if(namespace === SVG_NS && Object.prototype.hasOwnProperty.call(SVG_TAG_CASE, tag))
            qname = SVG_TAG_CASE[tag];

        const element = makeElement(info, namespace, qname);

        appendParsed(insertParent, element);

        const isVoid = namespace === HTML_NS && VOID_ELEMENTS.indexOf(tag) >= 0;

        if(!isVoid && !(foreign && info.selfClosing))
            stack.push(element);

        return element;
    }

    /*
     * handleEndTag
     * Handles an end tag: closes the innermost open element it names.
     * </br> makes a br, and </p> with no p open an empty p.
     */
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

                appendParsed(current(), makeElement({ attributes: [] }, HTML_NS, 'p'));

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

    /*
     * findRawTextEnd
     * Where the end tag closing a raw-text element starts, searching
     * from an index; -1 when there is none.
     */
    function findRawTextEnd(tag, from) {
        const needle = '</' + tag;
        let position = from;

        finding: while(true) {
            const found = lowerSource.indexOf(needle, position);

            if(found < 0)
                return -1;

            const after = found + needle.length;
            const code = after < lowerSource.length ? lowerSource.charCodeAt(after) : -1;

            if(false
                || after >= lowerSource.length
                || code === 32 /* ' ' */
                || code === 9 /* <TAB> */
                || code === 10 /* <LF> */
                || code === 12 /* <FF> */
                || code === 13 /* <CR> */
                || code === 47 /* '/' */
                || code === 62 /* '>' */
            )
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

                if(false
                    || isWhitespaceCode(nameCode)
                    || source.charAt(position) === '/'
                    || source.charAt(position) === '>'
                )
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

        // A line break right after <pre> or <listing> is not part of its text, as
        // after <textarea> (HTML Standard §13.2.6.4.7).
        if(true
            && element !== null
            && (tag === 'pre' || tag === 'listing')
            && element.namespaceURI === HTML_NS
        )
            index += source.slice(index, index + 2) === '\r\n' ? 2 : source.charAt(index) === '\n' ? 1 : 0;

        if(true
            && element !== null
            && (RAW_TEXT_ELEMENTS.indexOf(tag) >= 0 || RCDATA_ELEMENTS.indexOf(tag) >= 0)
            && element.namespaceURI === HTML_NS
        ) {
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
     * parser: "text/html" parses as HTML, the XML types parse strictly
     * and yield a parsererror document when malformed, and any other
     * type, a different case included, is a TypeError, as Web IDL's
     * enumeration DOMParserSupportedType makes it.
     */
    parseFromString(source, mimeType) {
        const text = source === null || source === void null ? '' : String(source);
        const type = String(mimeType);
        const xmlTypes = ['application/xml', 'text/xml', 'application/xhtml+xml', 'image/svg+xml'];

        if(type !== 'text/html' && xmlTypes.indexOf(type) < 0)
            throw new TypeError('DOMParser.parseFromString: "' + type + '" is not a supported type.');

        if(xmlTypes.indexOf(type) >= 0) {
            try {
                return parseXMLDocument(text);
            } catch(error) {
                if(true
                    && error !== null
                    && typeof error === 'object'
                    && error[SLOT_PARSE_ERROR] === true
                )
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
