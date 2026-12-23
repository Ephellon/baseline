// baseline.js
// ESX → ES3 transpiler and interpreter for Windows Script Host (JScript).
//
// CONTRACT.md defines what this file guarantees, GRAMMAR.md defines the languages
// it reads and writes, and STYLEGUIDE.md defines how it is written. It is
// hand-written ES3 and ships exactly as it is in the repository.
(function(global) {
    // ================================================================
    // 1. Environment
    // ================================================================
    var VERSION = '1.0.0-dev';

    // Built-ins captured once, so user code that replaces them later cannot change
    // how baseline compiles (CONTRACT.md §7, assumption 3).
    // NativeFunction is JScript's Function, which the runtime keeps using for its
    // own generated helpers after it installs the compiling Function (section 9).
    var hasOwnProperty = Object.prototype.hasOwnProperty
        , objectToString = Object.prototype.toString
        , fromCharCode   = String.fromCharCode
        , NativeFunction = Function
        , NativeRegExp   = RegExp
        , MAX_SAFE       = 9007199254740991;

    /*
     * own
     * True when `object` has its own property `key`, asking Object.prototype
     * directly so an own property named "hasOwnProperty" cannot interfere.
     */
    function own(object /*:object*/, key /*:string*/) /*:boolean*/ {
        return hasOwnProperty.call(object, key);
    }

    /*
     * isArray
     * ES3 has no Array.isArray; the internal class tag is reliable for arrays.
     */
    function isArray(value /*:any*/) /*:boolean*/ {
        return objectToString.call(value) === '[object Array]';
    }

    /*
     * indexOf
     * ES3 has no Array.prototype.indexOf. Returns the first index of `value`, or -1.
     */
    function indexOf(list /*:Array*/, value /*:any*/) /*:number*/ {
        for(var index = 0; index < list.length; ++index)
            if(list[index] === value)
                return index;

        return -1;
    }

    /*
     * keysOf
     * Own enumerable keys of a plain object, in insertion order.
     */
    function keysOf(object /*:object*/) /*:Array*/ {
        var keys = [];

        for(var key in object)
            if(own(object, key))
                keys.push(key);

        return keys;
    }

    /*
     * repeat
     * `text` repeated `count` times (ES3 has no String.prototype.repeat).
     */
    function repeat(text /*:string*/, count /*:number*/) /*:string*/ {
        var out = '';

        for(var index = 0; index < count; ++index)
            out += text;

        return out;
    }

    // ================================================================
    // 2. Diagnostics
    // ================================================================

    /*
     * makeErrorType
     * Builds one of baseline's own error constructors (UnsupportedError,
     * InternalError). Instances are real Error objects, so `instanceof Error`
     * holds, and they carry the same position fields as input SyntaxErrors.
     */
    function makeErrorType(name /*:string*/) /*:function*/ {
        var Type = function(message /*:string*/) {
            var error = new Error(message);

            error.name = name;

            return error;
        };

        Type.prototype.name = name;

        return Type;
    }

    var UnsupportedError = makeErrorType('UnsupportedError')
        , InternalError  = makeErrorType('InternalError');

    /*
     * excerpt
     * The text of the source line holding `position`, for error messages.
     */
    function excerpt(source /*:string*/, position /*:number*/) /*:string*/ {
        var start = position
            , end = position;

        while(start > 0 && !isLineBreak(source.charCodeAt(start - 1)))
            --start;

        while(end < source.length && !isLineBreak(source.charCodeAt(end)))
            ++end;

        return source.slice(start, end);
    }

    /*
     * inputError
     * Builds an input error (SyntaxError, TypeError or UnsupportedError) that names
     * the position responsible: `line`, `column` (both 1-based) and `source`, the
     * text of that line (CONTRACT.md §3).
     */
    function inputError(Type /*:function*/, message /*:string*/, source /*:?string*/, position /*:?number*/, line /*:?number*/, column /*:?number*/) /*:Error*/ {
        var error = (Type === UnsupportedError)
            ? new UnsupportedError(message)
            : new Type(message);

        if(line != null) {
            error.line    = line;
            error.column  = column;
            error.message = [message, " (line ", line, ", column ", column, ")"].join('');

            if(source != null && position != null)
                error.source = excerpt(source, position);
        }

        error.description = error.message;

        return error;
    }

    /*
     * internalError
     * A broken invariant: always a bug in baseline (CONTRACT.md §3).
     */
    function internalError(message /*:string*/) /*:Error*/ {
        var error = new InternalError("baseline internal error: " + message);

        error.description = error.message;

        return error;
    }

    // ================================================================
    // 3. Lexer
    // ================================================================

    // Unicode identifier tables (ID_Start, ID_Continue), Unicode 17.0, generated
    // by tests/tools/unicode-tables.js. Each entry is a base-36 start code point,
    // optionally followed by "-" and the base-36 length of the range minus one.
    var ID_START_TEXT    = /*@@ID_START@@*/'1t-p,2p-p,4q,51,56,5c-m,60-u,6w-cp,jq-b,kg-4,ks,ku,og-4,om-1,oq-3,ov,p2,p4-2,p8,pa-j,pv-2a,s7-3u,wa-4l,10x-11,121,128-14,15c-q,167-3,17k-16,19q-1,19t-2q,1cl,1d1-1,1da-1,1dm-2,1dr,1e8,1ea-t,1fx-2g,1ip,1je-w,1kk-1,1kq,1kw-l,1lm,1lw,1m0,1mo-o,1nk-a,1o0-n,1op-6,1pc-15,1s4-1h,1tp,1u8,1ug-9,1v5-f,1vp-7,1vz-1,1w3-l,1wq-6,1wy,1x2-3,1x9,1xq,1y4-1,1y7-2,1yo-1,1z0,1z9-5,1zj-1,1zn-l,20a-6,20i-1,20l-1,20o-1,21l-3,21q,22a-2,22t-8,233-2,237-l,23u-6,242-1,245-4,24d,24w,25c-1,261,26d-7,26n-1,26r-l,27e-6,27m-1,27p-4,27x,28s-1,28v-2,29d,29v,29x-5,2a6-2,2aa-3,2ah-1,2ak,2am-1,2ar-1,2aw-2,2b2-b,2c0,2dh-7,2dq-2,2du-m,2ei-f,2f1,2fs-2,2fw-1,2g0-1,2gw,2h1-7,2ha-2,2he-m,2i2-9,2id-4,2il,2jg-2,2jk-1,2k1-1,2kk-8,2ku-2,2ky-14,2m5,2mm,2ms-2,2n3-2,2nu-5,2o5-h,2oq-n,2pf-8,2pp,2ps-6,2rl-1b,2sy-1,2tc-6,2v5-1,2v8,2va-4,2vg-n,2w5,2w7-9,2wi-1,2wt,2ww-4,2x2,2xo-3,2yo,30g-7,30p-z,32g-4,35s-16,37j,380-5,38a-3,38h,38l-1,38u-2,391-c,39q,3a8-11,3bb,3bh,3bk-16,3cs-98,3m2-3,3m8-6,3mg,3mi-3,3mo-14,3nu-3,3o0-w,3oy-3,3p4-6,3pc,3pe-3,3pk-e,3q0-1k,3rm-3,3rs-1u,3uo-f,3vk-2d,3y0-5,3y9-h7,4fj-g,4g1-p,4gw-22,4j2-a,4jk-h,4kf-i,4lc-h,4m8-c,4mm-2,4n4-1f,4pj,4po,4rk-2g,4u8-14,4ve,4vk-1x,4xs-u,500-t,50w-4,51c-17,52o-p,54w-m,55s-1g,59j,5c5-1a,5dx-7,5fn-t,5gu-1,5h6-17,5j4-z,5l9-2,5lm-z,5mo-a,5n4-16,5od-2,5pl-3,5pq-5,5px-1,5q2,5q8-5b,5xc-7p,654-5,65c-11,66g-5,66o-7,66x,66z,671,673-u,680-1g,69i-6,69q,69u-2,69y-6,6a8-3,6ae-5,6ao-c,6b6-2,6ba-6,6ep,6f3,6fk-c,6iq,6iv,6iy-9,6j9,6jc-5,6jo,6jq,6js,6ju-f,6kc-3,6kl-4,6ku,6lc-14,8ow-6c,8vf-3,8vm-1,8w0-11,8x3,8x9,8xc-1j,8z3,8zk-m,90g-6,90o-6,90w-6,914-6,91c-6,91k-6,91s-6,920-6,9hh-2,9i9-8,9ip-4,9iw-4,9j5-2d,9ln-4,9lt-2h,9oc-3,9ol-16,9pt-2l,9sw-v,9v4-f,a9s-533,feo-h3g,wk0-19,wlc-7g,wsw-f,wtm-1,wu8-1a,wvz-u,www-27,x07-8,x0i-2u,x3f-29,x69-g,x6r-2,x6v-3,x70-m,x8g-1f,xaa-1d,xde-5,xdn,xdp-1,xe2-r,xf4-m,xgg-s,xhg-1a,xjj,xk0-4,xk6-9,xkq-4,xkw-14,xmo-2,xms-7,xnk-m,xoa,xoe-1d,xpt,xpx-1,xq1-4,xq8,xqa,xqz-2,xr4-a,xrm-2,xs1-5,xs9-5,xsh-5,xsw-6,xt4-6,xtc-16,xuk-d,xv4-36,xz4-8mb,16ls-m,16mj-1c,1d6o-a5,1dgw-2x,1dkw-6,1dlf-4,1dlp,1dlr-9,1dm2-c,1dmg-4,1dmm,1dmo-1,1dmr-1,1dmu-2z,1dqr-a2,1e1c-1r,1e36-1h,1e5s-b,1e9c-4,1e9i-3q,1ee9-p,1ef5-p,1eg6-2g,1eiq-5,1eiy-5,1ej6-5,1eje-2,1ekg-b,1ekt-p,1elk-i,1em4-1,1em7-e,1emo-d,1eo0-3e,1etc-1g,1f28-s,1f34-1c,1f5s-v,1f71-t,1f80-11,1f9c-t,1fa8-z,1fbc-7,1fbl-4,1fcw-4d,1fhs-z,1fiw-z,1fk0-13,1flc-1f,1fn4-a,1fng-e,1fnw-6,1fo4-1,1fo7-a,1foj-e,1foz-6,1fp7-1,1fpc-1f,1fr4-8m,1g00-l,1g0w-7,1g1s-5,1g1z-15,1g36-8,1g5c-5,1g5k,1g5m-17,1g6v-1,1g70,1g73-m,1g80-m,1g8w-u,1gbk-i,1gc4-1,1gcg-l,1gdc-p,1ge8-p,1gg0-1j,1ghq-1,1gjk,1gk0-3,1gk5-2,1gk9-s,1gm8-s,1gn4-s,1gow-7,1gp5-r,1gqo-1h,1gsg-l,1gtc-i,1gu8-h,1gxs-20,1h1c-1e,1h34-1e,1h4w-z,1h6y-r,1h7z-m,1hfk-15,1hgw-1,1hhe-5,1hj4-s,1hk7,1hkg-l,1hm8-h,1ho0-k,1hpc-m,1hqb-1g,1htd-1,1hth,1htv-18,1hw0-o,1hxf-z,1hz8,1hzb,1hzk-y,1i0m,1i0z-1b,1i2p-3,1i3e,1i3g,1i4g-h,1i4z-o,1i67-1,1i80-6,1i88,1i8a-3,1i8f-e,1i8v-9,1i9c-1a,1ibp-7,1ibz-1,1ic3-l,1icq-6,1icy-1,1id1-4,1id9,1ids,1ie5-4,1if4-9,1iff,1ifi,1ifk-11,1ign,1ihd,1ihf,1iio-1g,1ikn-3,1ilb-2,1im8-1b,1io4-1,1io7,1itc-1a,1ivs-3,1iww-1b,1iys,1j0g-16,1j20,1j40-q,1j5s-6,1jb4-17,1jfk-1r,1ji7-7,1jih,1jik-7,1jit-1,1jiw-n,1jjz,1jk1,1jmo-7,1jmy-12,1joh,1joj,1jpc,1jpn-13,1jqy,1jrk,1jrw-19,1jtp,1ju8-20,1k1s-w,1k3k-8,1k3u-10,1k5c,1k6q-t,1kao-6,1kaw-1,1kaz-11,1kcm,1kdc-5,1kdj-1,1kdm-v,1kew,1kfk-17,1ko0-i,1koy,1kp0-c,1kpe-x,1kts,1kw0-pl,1log-32,1ls0-5f,1nyo-2o,1o1s-tr,1ow1-5,1oww-32y,1s00-g6,1xq8-t,1z40-fs,1zk0-u,1zlc-26,1zo0-t,1zpc-1b,1zr4-3,1zs3-k,1zst-i,205c-18,20cg-1r,20f4-o,20fv-o,20hs-22,20k0,20lv-c,20o0-1,20o3,20oi-4,20ow-5p1,26f3-v,26io-36,2dbk-3,2dbp-6,2dbx-1,2dc0-82,2dki,2dlc-2,2dlh,2dlw-3,2dm8-az,2fpc-2y,2fsg-c,2fsw-8,2ftc-9,2kg0-2c,2kie-1y,2kke-1,2kki,2kkl-1,2kkp-3,2kku-b,2kl7,2kl9-6,2klh-1s,2knb-3,2knh-7,2knq-6,2kny-r,2kor-3,2kow-4,2kp2,2kp6-6,2kpe-9f,2kyw-o,2kzm-o,2l0c-u,2l18-o,2l1y-u,2l2u-o,2l3k-u,2l4g-o,2l56-u,2l62-o,2l6s-7,2mm8-u,2mn9-5,2muo-1p,2n0g-18,2n1z-6,2n2m,2nbk-t,2ncw-17,2nrk-r,2nyo-t,2nzk,2o5c-u,2o68-2,2o6c-1,2o6f-6,2o6o-4,2o72-1,2odc-6,2odk-3,2odp-1,2ods-e,2oe8-5g,2olc-1v,2onf,2pkw-3,2pl1-q,2plt-1,2plw,2plz,2pm1-9,2pmc-3,2pmh,2pmj,2pmq,2pmv,2pmx,2pmz,2pn1-2,2pn5-1,2pn8,2pnb,2pnd,2pnf,2pnh,2pnj,2pnl-1,2pno,2pnr-3,2pnw-6,2po4-3,2po9-3,2poe,2pog-9,2por-g,2ppd-2,2pph-4,2ppn-g,2t4w-wyn,3q4g-3dp,3ti8-4gd,3xyo-5rk,43qo-h9,464g-f1,47pc-3t6,4bio-6jt'
        , ID_CONTINUE_TEXT = /*@@ID_CONTINUE@@*/'1c-9,1t-p,2n,2p-p,4q,51,53,56,5c-m,60-u,6w-cp,jq-b,kg-4,ks,ku,lc-38,om-1,oq-3,ov,p2-4,p8,pa-j,pv-2a,s7-3u,w3-4,wa-4l,10x-11,121,128-14,13l-18,14v,14x-1,150-1,153,15c-q,167-3,174-a,17k-21,19q-2t,1cl-7,1cv-9,1d6-i,1dr,1e8-1m,1fx-2s,1j4-1h,1kq,1kt,1kw-19,1mo-r,1nk-a,1o0-n,1op-6,1p3-22,1r7-3k,1uu-9,1v5-i,1vp-7,1vz-1,1w3-l,1wq-6,1wy,1x2-3,1x8-8,1xj-1,1xn-3,1xz,1y4-1,1y7-4,1ye-b,1z0,1z2,1z5-2,1z9-5,1zj-1,1zn-l,20a-6,20i-1,20l-1,20o-1,20s,20u-4,213-1,217-2,21d,21l-3,21q,21y-f,22p-2,22t-8,233-2,237-l,23u-6,242-1,245-4,24c-9,24n-2,24r-2,24w,25c-3,25i-9,261-6,269-2,26d-7,26n-1,26r-l,27e-6,27m-1,27p-4,27w-8,287-1,28b-2,28l-2,28s-1,28v-4,292-9,29d,29u-1,29x-5,2a6-2,2aa-3,2ah-1,2ak,2am-1,2ar-1,2aw-2,2b2-b,2bi-4,2bq-2,2bu-3,2c0,2c7,2cm-9,2dc-c,2dq-2,2du-m,2ei-f,2f0-8,2fa-2,2fe-3,2fp-1,2fs-2,2fw-1,2g0-3,2g6-9,2gw-3,2h1-7,2ha-2,2he-m,2i2-9,2id-4,2ik-8,2iu-2,2iy-3,2j9-1,2jg-2,2jk-3,2jq-9,2k1-2,2kg-c,2ku-2,2ky-1e,2me-2,2mi-4,2ms-3,2n3-4,2na-9,2nu-5,2o1-2,2o5-h,2oq-n,2pf-8,2pp,2ps-6,2q2,2q7-5,2qe,2qg-7,2qu-9,2r6-1,2rl-1l,2tc-e,2ts-9,2v5-1,2v8,2va-4,2vg-n,2w5,2w7-m,2ww-4,2x2,2x4-6,2xc-9,2xo-3,2yo,2zc-1,2zk-9,305,307,309,30e-9,30p-z,31t-j,32e-h,32x-z,346,35s-21,380-25,3a8-11,3bb,3bh,3bk-16,3cs-98,3m2-3,3m8-6,3mg,3mi-3,3mo-14,3nu-3,3o0-w,3oy-3,3p4-6,3pc,3pe-3,3pk-e,3q0-1k,3rm-3,3rs-1u,3tp-2,3u1-8,3uo-f,3vk-2d,3y0-5,3y9-h7,4fj-g,4g1-p,4gw-22,4j2-a,4jk-l,4kf-l,4lc-j,4m8-c,4mm-2,4mq-1,4n4-2b,4pj,4po-1,4ps-9,4qz-2,4r3-a,4rk-2g,4u8-16,4vk-1x,4xs-u,4yo-b,4z4-b,4zq-13,50w-4,51c-17,52o-p,53k-a,54w-r,55s-1q,57k-s,58f-a,58w-9,59j,59s-d,5a7-u,5b4-b,5c0-24,5e8-9,5ez-8,5fk-37,5j4-1j,5kw-9,5l9-1c,5mo-a,5n4-16,5od-2,5ow-2,5p0-12,5q8-et,654-5,65c-11,66g-5,66o-7,66x,66z,671,673-u,680-1g,69i-6,69q,69u-2,69y-6,6a8-3,6ae-5,6ao-c,6b6-2,6ba-6,6bw-1,6db-1,6dw,6ep,6f3,6fk-c,6hc-c,6ht,6hx-b,6iq,6iv,6iy-9,6j9,6jc-5,6jo,6jq,6js,6ju-f,6kc-3,6kl-4,6ku,6lc-14,8ow-6c,8vf-8,8w0-11,8x3,8x9,8xc-1j,8z3,8zj-n,90g-6,90o-6,90w-6,914-6,91c-6,91k-6,91s-6,920-6,928-v,9hh-2,9i9-e,9ip-4,9iw-4,9j5-2d,9ll-6,9lt-2m,9ol-16,9pt-2l,9sw-v,9v4-f,a9s-533,feo-h3g,wk0-19,wlc-7g,wsw-r,wu8-1b,wvo-9,wvz-36,x07-8,x0i-2u,x3f-29,x69-1i,x7w,x8g-1f,xa8-1x,xcg-9,xcw-n,xdn,xdp-1c,xf4-z,xgg-s,xhc-1s,xjj-a,xk0-u,xkw-1i,xmo-d,xn4-9,xnk-m,xoa-20,xqz-2,xr4-f,xrm-4,xs1-5,xs9-5,xsh-5,xsw-6,xt4-6,xtc-16,xuk-d,xv4-3e,xyk-1,xyo-9,xz4-8mb,16ls-m,16mj-1c,1d6o-a5,1dgw-2x,1dkw-6,1dlf-4,1dlp-b,1dm2-c,1dmg-4,1dmm,1dmo-1,1dmr-1,1dmu-2z,1dqr-a2,1e1c-1r,1e36-1h,1e5s-b,1e68-f,1e74-f,1e7n-1,1e8d-2,1e9c-4,1e9i-3q,1eds-9,1ee9-p,1ef3,1ef5-p,1eg5-2h,1eiq-5,1eiy-5,1ej6-5,1eje-2,1ekg-b,1ekt-p,1elk-i,1em4-1,1em7-e,1emo-d,1eo0-3e,1etc-1g,1eyl,1f28-s,1f34-1c,1f4w,1f5s-v,1f71-t,1f80-16,1f9c-t,1fa8-z,1fbc-7,1fbl-4,1fcw-4d,1fhc-9,1fhs-z,1fiw-z,1fk0-13,1flc-1f,1fn4-a,1fng-e,1fnw-6,1fo4-1,1fo7-a,1foj-e,1foz-6,1fp7-1,1fpc-1f,1fr4-8m,1g00-l,1g0w-7,1g1s-5,1g1z-15,1g36-8,1g5c-5,1g5k,1g5m-17,1g6v-1,1g70,1g73-m,1g80-m,1g8w-u,1gbk-i,1gc4-1,1gcg-l,1gdc-p,1ge8-p,1gg0-1j,1ghq-1,1gjk-3,1gjp-1,1gjw-7,1gk5-2,1gk9-s,1gl4-2,1glb,1gm8-s,1gn4-s,1gow-7,1gp5-t,1gqo-1h,1gsg-l,1gtc-i,1gu8-h,1gxs-20,1h1c-1e,1h34-1e,1h4w-13,1h68-9,1h6o-11,1h7t-4,1h7z-m,1hfk-15,1hgr-1,1hgw-1,1hhe-5,1hiy-y,1hk7,1hkg-w,1hm8-l,1ho0-k,1hpc-m,1hq8-1y,1ht2-f,1htr-1n,1hvm,1hw0-o,1hww-9,1hxc-1g,1hyu-9,1hz8-3,1hzk-z,1i0m,1i0w-1w,1i2x-3,1i32-c,1i3g,1i4g-h,1i4z-10,1i66-3,1i80-6,1i88,1i8a-3,1i8f-e,1i8v-9,1i9c-1m,1ib4-9,1ibk-3,1ibp-7,1ibz-1,1ic3-l,1icq-6,1icy-1,1id1-4,1id7-9,1idj-1,1idn-2,1ids,1idz,1ie5-6,1iee-6,1ieo-4,1if4-9,1iff,1ifi,1ifk-11,1ign-9,1igy,1ih1,1ih3-3,1ih8-7,1iht-1,1iio-22,1ikw-9,1ila-3,1im8-1x,1io7,1iog-9,1itc-1h,1iuw-8,1ivs-5,1iww-1s,1iys,1iz4-9,1j0g-1k,1j28-9,1j2o-j,1j40-q,1j4t-e,1j5c-9,1j5s-6,1jb4-1m,1jfk-21,1ji7-7,1jih,1jik-7,1jit-1,1jiw-t,1jjr-1,1jjv-8,1jkg-9,1jmo-7,1jmy-19,1joa-7,1joj-1,1jpc-1q,1jrb,1jrk-21,1jtp,1ju8-20,1jz4-7,1k1s-w,1k34-9,1k3k-8,1k3u-18,1k54-8,1k5s-9,1k6q-t,1k7m-l,1k89-d,1kao-6,1kaw-1,1kaz-17,1kca,1kcc-1,1kcf-8,1kcw-9,1kdc-5,1kdj-1,1kdm-10,1keo-1,1ker-5,1kf4-9,1kfk-17,1kgw-9,1ko0-m,1kow-g,1kpe-14,1kqm-4,1kr4-a,1kts,1kw0-pl,1log-32,1ls0-5f,1nyo-2o,1o1s-tr,1ow0-l,1oww-32y,1s00-g6,1xq8-1l,1z40-fs,1zk0-u,1zkw-9,1zlc-26,1znk-9,1zo0-t,1zow-4,1zpc-1i,1zr4-3,1zrk-9,1zs3-k,1zst-i,205c-18,206o-9,20cg-1r,20f4-o,20fv-o,20hs-22,20jz-1k,20lr-g,20o0-1,20o3-1,20og-6,20ow-5p1,26f3-v,26io-36,2dbk-3,2dbp-6,2dbx-1,2dc0-82,2dki,2dlc-2,2dlh,2dlw-3,2dm8-az,2fpc-2y,2fsg-c,2fsw-8,2ftc-9,2ftp-1,2j1s-9,2jgg-19,2jhs-m,2jxh-4,2jxp-5,2jy3-7,2jyd-6,2jze-3,2k3m-2,2kg0-2c,2kie-1y,2kke-1,2kki,2kkl-1,2kkp-3,2kku-b,2kl7,2kl9-6,2klh-1s,2knb-3,2knh-7,2knq-6,2kny-r,2kor-3,2kow-4,2kp2,2kp6-6,2kpe-9f,2kyw-o,2kzm-o,2l0c-u,2l18-o,2l1y-u,2l2u-o,2l3k-u,2l4g-o,2l56-u,2l62-o,2l6s-7,2l72-1d,2lmo-1i,2lob-1d,2lpx,2lqc,2lqz-4,2lr5-e,2mm8-u,2mn9-5,2mtc-6,2mtk-g,2mu3-6,2mub-1,2mue-4,2muo-1p,2mxb,2n0g-18,2n1s-d,2n28-9,2n2m,2nbk-u,2ncw-1l,2nrk-15,2nyo-16,2o5c-u,2o68-l,2o72-1,2odc-6,2odk-3,2odp-1,2ods-e,2oe8-5g,2ok0-6,2olc-23,2onk-9,2pkw-3,2pl1-q,2plt-1,2plw,2plz,2pm1-9,2pmc-3,2pmh,2pmj,2pmq,2pmv,2pmx,2pmz,2pn1-2,2pn5-1,2pn8,2pnb,2pnd,2pnf,2pnh,2pnj,2pnl-1,2pno,2pnr-3,2pnw-6,2po4-3,2po9-3,2poe,2pog-9,2por-g,2ppd-2,2pph-4,2ppn-g,2sc0-9,2t4w-wyn,3q4g-3dp,3ti8-4gd,3xyo-5rk,43qo-h9,464g-f1,47pc-3t6,4bio-6jt,jo5c-6n';

    var ID_START    = decodeRanges(ID_START_TEXT)
        , ID_CONTINUE = decodeRanges(ID_CONTINUE_TEXT);

    /*
     * decodeRanges
     * Expands a table string into a flat array [start0, end0, start1, end1, ...].
     */
    function decodeRanges(text /*:string*/) /*:Array*/ {
        var parts  = text.length ? text.split(',') : []
            , ranges = [];

        ranges: for(var index = 0, part, dash, start; index < parts.length; ++index) {
            part  = parts[index];
            dash  = part.indexOf('-');
            start = parseInt(dash < 0 ? part : part.slice(0, dash), 36);

            ranges.push(start, dash < 0 ? start : start + parseInt(part.slice(dash + 1), 36));
        }

        return ranges;
    }

    /*
     * inRanges
     * Binary search of a flat range array for code point `cp`.
     */
    function inRanges(ranges /*:Array*/, cp /*:number*/) /*:boolean*/ {
        var low  = 0
            , high = (ranges.length >> 1) - 1
            , middle;

        while(low <= high) {
            middle = (low + high) >> 1;

            if(cp < ranges[middle * 2])
                high = middle - 1;
            else if(cp > ranges[middle * 2 + 1])
                low = middle + 1;
            else
                return true;
        }

        return false;
    }

    /*
     * isIdentifierStart / isIdentifierPart
     * ECMA-262 §12.7: ID_Start plus $ and _; ID_Continue plus $, ZWNJ and ZWJ.
     */
    function isIdentifierStart(cp /*:number*/) /*:boolean*/ {
        if(cp < 128)
            return (cp >= 97 && cp <= 122) || (cp >= 65 && cp <= 90) || cp === 36 || cp === 95;

        return inRanges(ID_START, cp);
    }

    function isIdentifierPart(cp /*:number*/) /*:boolean*/ {
        if(cp < 128)
            return (cp >= 97 && cp <= 122) || (cp >= 65 && cp <= 90) || (cp >= 48 && cp <= 57) || cp === 36 || cp === 95;

        return cp === 0x200C || cp === 0x200D || inRanges(ID_CONTINUE, cp);
    }

    /*
     * isLineBreak
     * ECMA-262 §12.3 LineTerminator: LF, CR, LS, PS.
     */
    function isLineBreak(code /*:number*/) /*:boolean*/ {
        return code === 10 || code === 13 || code === 0x2028 || code === 0x2029;
    }

    /*
     * isWhiteSpace
     * ECMA-262 §12.2 WhiteSpace: TAB, VT, FF, ZWNBSP, and every Space_Separator (Zs).
     */
    function isWhiteSpace(code /*:number*/) /*:boolean*/ {
        if(code < 128)
            return code === 32 || code === 9 || code === 11 || code === 12;

        return false
            || code === 0xA0
            || code === 0xFEFF
            || code === 0x1680
            || (code >= 0x2000 && code <= 0x200A)
            || code === 0x202F
            || code === 0x205F
            || code === 0x3000;
    }

    /*
     * digitValue
     * The value of a digit character in base 36, or 99 for a non-digit.
     */
    function digitValue(code /*:number*/) /*:number*/ {
        if(code >= 48 && code <= 57)
            return code - 48;

        if(code >= 97 && code <= 122)
            return code - 87;

        if(code >= 65 && code <= 90)
            return code - 55;

        return 99;
    }

    /*
     * codePointAt
     * The code point starting at `index`, joining a surrogate pair.
     */
    function codePointAt(text /*:string*/, index /*:number*/) /*:number*/ {
        var high = text.charCodeAt(index)
            , low;

        if(high >= 0xD800 && high <= 0xDBFF && index + 1 < text.length) {
            low = text.charCodeAt(index + 1);

            if(low >= 0xDC00 && low <= 0xDFFF)
                return (high - 0xD800) * 0x400 + (low - 0xDC00) + 0x10000;
        }

        return high;
    }

    /*
     * fromCodePoint
     * The string for one code point, as a surrogate pair when it is astral.
     */
    function fromCodePoint(cp /*:number*/) /*:string*/ {
        if(cp <= 0xFFFF)
            return fromCharCode(cp);

        cp -= 0x10000;

        return fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF));
    }

    // ---- Exact natural numbers, for numeric literals beyond 2^53 ----
    // Little-endian arrays of base-10^7 limbs. Used only at compile time.
    var LIMB = 10000000;

    /*
     * natFromDigits
     * Reads a digit string in `radix` into limbs, exactly.
     */
    function natFromDigits(digits /*:string*/, radix /*:number*/) /*:Array*/ {
        var limbs = [0];

        digits: for(var index = 0; index < digits.length; ++index) {
            var carry = digitValue(digits.charCodeAt(index));

            limbs: for(var limb = 0; limb < limbs.length; ++limb) {
                var value = limbs[limb] * radix + carry;

                limbs[limb] = value % LIMB;
                carry       = Math.floor(value / LIMB);
            }

            while(carry > 0) {
                limbs.push(carry % LIMB);
                carry = Math.floor(carry / LIMB);
            }
        }

        return limbs;
    }

    /*
     * natToDecimal
     * The exact decimal digit string of a limb array.
     */
    function natToDecimal(limbs /*:Array*/) /*:string*/ {
        var out = String(limbs[limbs.length - 1]);

        for(var index = limbs.length - 2; index >= 0; --index)
            out += ('000000' + limbs[index]).slice(-7);

        return out;
    }

    /*
     * natIsSafe
     * True when the limbs hold an integer no larger than 2^53 - 1.
     */
    function natIsSafe(limbs /*:Array*/) /*:boolean*/ {
        var digits = natToDecimal(limbs);

        return digits.length < 16 || (digits.length === 16 && digits <= '9007199254740991');
    }

    /*
     * natToNumber
     * The Number nearest to the limbs' value (ties to even), relying on JScript's
     * correctly rounded decimal parsing (tests/probes/numbers.js).
     */
    function natToNumber(limbs /*:Array*/) /*:number*/ {
        return parseFloat(natToDecimal(limbs));
    }

    // ---- Tokens ----
    // Every token has: type, value, start, end, line, column, nl (a line break
    // precedes it), endLine and endLineStart (where the next token's line count
    // resumes). Type-specific fields are listed where each kind is read.

    var PUNCTUATORS = {};

    (function(list /*:Array*/) {
        for(var index = 0; index < list.length; ++index)
            PUNCTUATORS[list[index]] = true;
    })([
        '{', '}', '(', ')', '[', ']', ';', ',', '~', ':', '?', '.', '...', '?.', '??', '??='
        , '<', '>', '<=', '>=', '==', '!=', '===', '!==', '+', '-', '*', '/', '%', '**'
        , '++', '--', '<<', '>>', '>>>', '&', '|', '^', '!', '&&', '||'
        , '=', '+=', '-=', '*=', '/=', '%=', '**=', '<<=', '>>=', '>>>=', '&=', '|=', '^='
        , '&&=', '||=', '=>', '|>', '.=', '~=', '@'
    ]);

    /*
     * Lexer
     * Reads tokens on demand from a position, so the parser can re-read a token
     * in another mode: whether `/` starts a regular expression depends on what the
     * parser expects next (ECMA-262 §12, goal symbols InputElementDiv and
     * InputElementRegExp), and a template continues after the `}` of each
     * substitution. Comments are collected once each, however often a position is
     * re-read.
     *
     * Input:  source  — the program text
     *         options — { module: bool, proposals: bool }
     */
    function Lexer(source /*:string*/, options /*:object*/) {
        this.source         = source;
        this.length         = source.length;
        this.module         = !!options.module;
        this.strict         = !!options.module;
        this.radix36        = options.proposals !== false;
        this.radixFractions = options.proposals !== false;
        this.comments       = [];
        this.seen           = {};
        this.braced         = false;
    }

    /*
     * Lexer.prototype.fail
     * Raises a SyntaxError at `position`, computing its line and column.
     */
    Lexer.prototype.fail = function(message /*:string*/, position /*:number*/) /*:void*/ {
        var line      = 1
            , lineStart = 0;

        for(var index = 0; index < position && index < this.length; ++index) {
            var code = this.source.charCodeAt(index);

            if(code === 13 && this.source.charCodeAt(index + 1) === 10)
                continue;

            if(isLineBreak(code)) {
                ++line;
                lineStart = index + 1;
            }
        }

        throw inputError(SyntaxError, message, this.source, position, line, position - lineStart + 1);
    };

    /*
     * Lexer.prototype.make
     * Builds a token from its kind, value and span. `cursor` carries the position
     * state at the token's start (line, lineStart, nl).
     */
    Lexer.prototype.make = function(type /*:string*/, value /*:any*/, start /*:number*/, end /*:number*/, cursor /*:object*/) /*:object*/ {
        var token = {
            type: type
            , value: value
            , start: start
            , end: end
            , line: cursor.line
            , column: start - cursor.lineStart + 1
            , nl: cursor.nl
            , endLine: cursor.line
            , endLineStart: cursor.lineStart
            , braced: this.braced
        };

        // `braced` records a \u{…} escape inside the token (feature tag unicode-escapes).
        this.braced = false;

        return token;
    };

    /*
     * Lexer.prototype.skipTrivia
     * Skips white space, line breaks and comments from cursor.pos, updating the
     * cursor's line count and recording each comment once. HTML-like comments
     * (ECMA-262 §B.1.1) count only in Script code.
     */
    Lexer.prototype.skipTrivia = function(cursor /*:object*/) /*:void*/ {
        var source = this.source
            , length = this.length
            , pos    = cursor.pos
            , code, next, start, startLine, startColumn;

        trivia: while(pos < length) {
            code = source.charCodeAt(pos);

            if(isWhiteSpace(code)) {
                ++pos;

                continue trivia;
            }

            if(isLineBreak(code)) {
                if(code === 13 && source.charCodeAt(pos + 1) === 10)
                    ++pos;

                ++pos;
                ++cursor.line;
                cursor.lineStart = pos;
                cursor.nl        = true;

                continue trivia;
            }

            next        = source.charCodeAt(pos + 1);
            start       = pos;
            startLine   = cursor.line;
            startColumn = pos - cursor.lineStart + 1;

            if(code === 47 && next === 47) {                       // '//'
                pos = this.skipLine(pos + 2);
                this.record('line', source.slice(start + 2, pos), start, pos, startLine, startColumn);

                continue trivia;
            }

            if(code === 47 && next === 42) {                       // '/*'
                var close = source.indexOf('*/', pos + 2);

                if(close < 0)
                    this.fail("Unterminated comment", start);

                block: for(var index = pos + 2; index < close; ++index) {
                    var inner = source.charCodeAt(index);

                    if(!isLineBreak(inner))
                        continue block;

                    if(inner === 13 && source.charCodeAt(index + 1) === 10)
                        ++index;

                    ++cursor.line;
                    cursor.lineStart = index + 1;
                    cursor.nl        = true;
                }

                pos = close + 2;
                this.record('block', source.slice(start + 2, close), start, pos, startLine, startColumn);

                continue trivia;
            }

            if(!this.module && code === 60 && source.slice(pos, pos + 4) === '<!--') {
                pos = this.skipLine(pos + 4);
                this.record('html', source.slice(start + 4, pos), start, pos, startLine, startColumn);

                continue trivia;
            }

            // '-->' starts a comment only at the start of a line (§B.1.1 SingleLineHTMLCloseComment).
            if(!this.module && code === 45 && cursor.nl && source.slice(pos, pos + 3) === '-->') {
                pos = this.skipLine(pos + 3);
                this.record('html', source.slice(start + 3, pos), start, pos, startLine, startColumn);

                continue trivia;
            }

            break trivia;
        } // :trivia

        cursor.pos = pos;
    };

    /*
     * Lexer.prototype.skipLine
     * The position of the next line break at or after `pos`, or the end of input.
     */
    Lexer.prototype.skipLine = function(pos /*:number*/) /*:number*/ {
        while(pos < this.length && !isLineBreak(this.source.charCodeAt(pos)))
            ++pos;

        return pos;
    };

    /*
     * Lexer.prototype.record
     * Keeps a comment for the printer, once per start position.
     */
    Lexer.prototype.record = function(kind /*:string*/, text /*:string*/, start /*:number*/, end /*:number*/, line /*:number*/, column /*:number*/) /*:void*/ {
        if(own(this.seen, start))
            return;

        this.seen[start] = true;
        this.comments.push({ kind: kind, text: text, start: start, end: end, line: line, column: column });
    };

    /*
     * Lexer.prototype.next
     * Reads the token that starts at or after `state.pos`.
     *
     * Input:  state        — { pos, line, lineStart } where the previous token ended
     *         regexAllowed — true where an operand may start, so '/' begins a regex
     * Output: token
     */
    Lexer.prototype.next = function(state /*:object*/, regexAllowed /*:boolean*/) /*:object*/ {
        var cursor = { pos: state.pos, line: state.line, lineStart: state.lineStart, nl: false }
            , source = this.source
            , code, start;

        // A hashbang is only recognized as the very first characters (§12.5).
        if(cursor.pos === 0 && source.charCodeAt(0) === 35 && source.charCodeAt(1) === 33) {
            cursor.pos = this.skipLine(2);
            this.record('hashbang', source.slice(2, cursor.pos), 0, cursor.pos, 1, 1);
        }

        this.skipTrivia(cursor);
        start = cursor.pos;

        if(start >= this.length)
            return this.make('eof', '', start, start, cursor);

        code = source.charCodeAt(start);

        if(code === 34 || code === 39)
            return this.readString(cursor, code);

        if(code === 96)
            return this.readTemplate(cursor, start + 1, start);

        if((code >= 48 && code <= 57) || (code === 46 && digitValue(source.charCodeAt(start + 1)) < 10))
            return this.readNumber(cursor);

        if(code === 92 || isIdentifierStart(code < 0xD800 || code > 0xDBFF ? code : codePointAt(source, start)))
            return this.readName(cursor, 'name', start);

        if(code === 35) {
            if(start + 1 < this.length && (source.charCodeAt(start + 1) === 92 || isIdentifierStart(codePointAt(source, start + 1))))
                return this.readName(cursor, 'private', start + 1);

            this.fail("Unexpected character '#'", start);
        }

        if(code === 47 && regexAllowed)
            return this.readRegex(cursor);

        return this.readPunctuator(cursor);
    };

    /*
     * Lexer.prototype.readPunctuator
     * The longest punctuator at the cursor (§12.8). '?.' is not a punctuator when a
     * digit follows, so `a?.5:b` stays a conditional.
     */
    Lexer.prototype.readPunctuator = function(cursor /*:object*/) /*:object*/ {
        var start = cursor.pos
            , source = this.source;

        lengths: for(var size = 4; size > 0; --size) {
            var text = source.slice(start, start + size);

            if(text.length !== size || !own(PUNCTUATORS, text))
                continue lengths;

            if(text === '?.' && digitValue(source.charCodeAt(start + 2)) < 10)
                continue lengths;

            return this.make('punct', text, start, start + size, cursor);
        }

        this.fail("Unexpected character '" + source.charAt(start) + "'", start);
    };

    /*
     * Lexer.prototype.readEscapedCodePoint
     * Reads a \uXXXX or \u{X…} escape starting at the backslash `pos`.
     * Returns { cp, end }, or null when the escape is malformed.
     */
    Lexer.prototype.readEscapedCodePoint = function(pos /*:number*/) /*:?object*/ {
        var source = this.source
            , cp     = 0
            , index;

        if(source.charCodeAt(pos + 1) !== 117)                      // 'u'
            return null;

        if(source.charCodeAt(pos + 2) === 123) {                    // '{'
            index = pos + 3;

            braced: while(index < this.length && source.charCodeAt(index) !== 125) {
                var digit = digitValue(source.charCodeAt(index));

                if(digit > 15)
                    return null;

                cp = cp * 16 + digit;

                if(cp > 0x10FFFF)
                    return null;

                ++index;
            }

            if(index === pos + 3 || index >= this.length)
                return null;

            this.braced = true;

            return { cp: cp, end: index + 1 };
        }

        hex: for(index = pos + 2; index < pos + 6; ++index) {
            var value = digitValue(source.charCodeAt(index));

            if(value > 15)
                return null;

            cp = cp * 16 + value;
        }

        return { cp: cp, end: pos + 6 };
    };

    /*
     * Lexer.prototype.readName
     * An IdentifierName (§12.7) or, for type 'private', a PrivateIdentifier whose
     * name starts at `from` (after the '#'). Unicode escapes are decoded; the
     * token's `escaped` flag records that one was used, because escaped keywords
     * are never keywords.
     */
    Lexer.prototype.readName = function(cursor /*:object*/, type /*:string*/, from /*:number*/) /*:object*/ {
        var source  = this.source
            , pos     = from
            , value   = ''
            , escaped = false
            , first   = true
            , cp, size, escape, token;

        name: while(pos < this.length) {
            if(source.charCodeAt(pos) === 92) {
                escape = this.readEscapedCodePoint(pos);

                if(escape == null || !(first ? isIdentifierStart(escape.cp) : isIdentifierPart(escape.cp)))
                    this.fail("Invalid Unicode escape in identifier", pos);

                value  += fromCodePoint(escape.cp);
                pos     = escape.end;
                escaped = true;
                first   = false;

                continue name;
            }

            cp   = codePointAt(source, pos);
            size = cp > 0xFFFF ? 2 : 1;

            if(!(first ? isIdentifierStart(cp) : isIdentifierPart(cp)))
                break name;

            value += source.slice(pos, pos + size);
            pos   += size;
            first  = false;
        }

        token = this.make(type, value, cursor.pos, pos, cursor);
        token.escaped = escaped;

        return token;
    };

    /*
     * Lexer.prototype.readDigits
     * Digits of `radix` from `pos`, with numeric separators where `separators` is
     * true. A separator must sit between two digits (§12.9.3). For radix 36, a
     * final "_n" not followed by an identifier character is left unread: it is the
     * BigInt suffix (GRAMMAR.md §5.3).
     * Output: { digits, end } — digits without separators
     */
    Lexer.prototype.readDigits = function(pos /*:number*/, radix /*:number*/, separators /*:boolean*/) /*:object*/ {
        var source = this.source
            , start  = pos
            , digits = '';

        digits: while(pos < this.length) {
            var code = source.charCodeAt(pos);

            if(digitValue(code) < radix) {
                digits += source.charAt(pos);
                ++pos;

                continue digits;
            }

            if(code !== 95 || !separators)
                break digits;

            if(radix === 36 && source.charCodeAt(pos + 1) === 110 && !(pos + 2 < this.length && isIdentifierPart(codePointAt(source, pos + 2))))
                break digits;

            if(pos === start || digitValue(source.charCodeAt(pos + 1)) >= radix)
                this.fail("A numeric separator must sit between two digits", pos);

            ++pos;
        }

        return { digits: digits, end: pos };
    };

    /*
     * Lexer.prototype.readNumber
     * A NumericLiteral (§12.9.3, plus legacy octal and leading-zero decimals from
     * §B.1.1 in sloppy code) or one of the ESX forms in GRAMMAR.md §5.3. Number
     * tokens carry: value (Number), raw, radix, form; BigInt tokens carry value
     * (the exact decimal digit string) and raw.
     */
    Lexer.prototype.readNumber = function(cursor /*:object*/) /*:object*/ {
        var source = this.source
            , start  = cursor.pos
            , code   = source.charCodeAt(start)
            , next   = source.charCodeAt(start + 1)
            , radix  = 10
            , form   = 'decimal'
            , pos    = start
            , integer, fraction = '', exponent = '', bigint = false, value, token, read, prefix;

        if(code === 48 && (next === 120 || next === 88 || next === 111 || next === 79 || next === 98 || next === 66 || (next === 95 && this.radix36))) {
            prefix = next === 95 ? '_' : source.charAt(start + 1).toLowerCase();
            radix  = { 'x': 16, 'o': 8, 'b': 2, '_': 36 }[prefix];
            form   = { 'x': 'hex', 'o': 'octal', 'b': 'binary', '_': 'radix36' }[prefix];
            read   = this.readDigits(start + 2, radix, true);

            if(!read.digits.length)
                this.fail("Expected digits after '0" + prefix + "'", start + 2);

            integer = read.digits;
            pos     = read.end;

            // A radix fraction (GRAMMAR.md §5.3): in hex, only when the digits after
            // '.' are not followed by an identifier character, so 0xF.constructor stays
            // member access; in base 36, '.' always starts a fraction.
            if(source.charCodeAt(pos) === 46 && this.radixFractions && digitValue(source.charCodeAt(pos + 1)) < radix) {
                var after = this.readDigits(pos + 1, radix, true);

                if(radix === 36 || !(after.end < this.length && isIdentifierPart(codePointAt(source, after.end)))) {
                    fraction = after.digits;
                    pos      = after.end;
                }
            }

            if(radix === 36 && source.charCodeAt(pos) === 95 && source.charCodeAt(pos + 1) === 110) {
                bigint = true;
                pos   += 2;
            } else if(radix !== 36 && source.charCodeAt(pos) === 110) {
                bigint = true;
                ++pos;
            }

            if(bigint && fraction.length)
                this.fail("A BigInt literal cannot have a fractional part", start);
        } else if(code === 48 && digitValue(next) < 10) {
            // Legacy octal (07) and leading-zero decimal (08) literals, sloppy code only.
            read = this.readDigits(start + 1, 10, false);
            pos  = read.end;

            if(this.strict)
                this.fail("Octal literals and leading zeros are not allowed in strict mode", start);

            if(/^[0-7]+$/.test(read.digits)) {
                radix   = 8;
                form    = 'legacy-octal';
                integer = read.digits;
            } else {
                form    = 'leading-zero';
                integer = '0' + read.digits;
                pos     = this.readDecimalTail(pos, cursor, false);
                fraction = this.tail.fraction;
                exponent = this.tail.exponent;
            }

            if(source.charCodeAt(pos) === 95)
                this.fail("A numeric separator cannot follow a leading zero", pos);
        } else {
            if(code === 46) {
                integer = '';
            } else {
                read    = this.readDigits(start, 10, true);
                integer = read.digits;
                pos     = read.end;

                if(integer.length > 1 && integer.charAt(0) === '0')
                    this.fail("A numeric separator cannot follow a leading zero", start + 1);
            }

            if(source.charCodeAt(pos) === 110 && code !== 46) {
                bigint = true;
                ++pos;
            } else {
                pos      = this.readDecimalTail(pos, cursor, true);
                fraction = this.tail.fraction;
                exponent = this.tail.exponent;
            }
        }

        if(pos < this.length && (isIdentifierStart(codePointAt(source, pos)) || digitValue(source.charCodeAt(pos)) < 10 || source.charCodeAt(pos) === 92))
            this.fail("An identifier or digit cannot directly follow a number", pos);

        if(bigint) {
            token = this.make('bigint', natToDecimal(natFromDigits(integer, radix)), start, pos, cursor);
            token.raw = source.slice(start, pos);

            return token;
        }

        value = this.numberValue(integer, fraction, exponent, radix, start);
        token = this.make('number', value, start, pos, cursor);
        token.raw      = source.slice(start, pos);
        token.radix    = radix;
        token.form     = form;
        token.fraction = radix !== 10 && fraction.length > 0;

        return token;
    };

    /*
     * Lexer.prototype.readDecimalTail
     * The optional ".digits" and "e±digits" of a decimal literal. Leaves the parts
     * in this.tail and returns the end position.
     */
    Lexer.prototype.readDecimalTail = function(pos /*:number*/, cursor /*:object*/, separators /*:boolean*/) /*:number*/ {
        var source = this.source
            , tail = { fraction: '', exponent: '' }
            , read, sign;

        if(source.charCodeAt(pos) === 46) {
            read = this.readDigits(pos + 1, 10, separators);
            tail.fraction = read.digits;
            pos = read.end;
        }

        if(source.charCodeAt(pos) === 101 || source.charCodeAt(pos) === 69) {
            sign = source.charAt(pos + 1);
            read = this.readDigits(pos + (sign === '+' || sign === '-' ? 2 : 1), 10, separators);

            if(!read.digits.length)
                this.fail("Expected digits in the exponent", pos);

            tail.exponent = (sign === '-' ? '-' : '') + read.digits;
            pos = read.end;
        }

        this.tail = tail;

        return pos;
    };

    /*
     * Lexer.prototype.numberValue
     * The Number a literal denotes: the exact value rounded to the nearest Number,
     * ties to even (§12.9.3.3). Radix fractions are N / radix^k, exact only while
     * both fit in 2^53 (GRAMMAR.md §5.3); longer ones are rejected rather than
     * rounded twice.
     */
    Lexer.prototype.numberValue = function(integer /*:string*/, fraction /*:string*/, exponent /*:string*/, radix /*:number*/, start /*:number*/) /*:number*/ {
        var numerator, denominator;

        if(radix === 10)
            return parseFloat((integer.length ? integer : '0') + (fraction.length ? '.' + fraction : '') + (exponent.length ? 'e' + exponent : ''));

        if(!fraction.length)
            return natToNumber(natFromDigits(integer, radix));

        numerator   = natFromDigits(integer + fraction, radix);
        denominator = natFromDigits('1' + repeat('0', fraction.length), radix);

        if(!natIsSafe(numerator) || !natIsSafe(denominator))
            throw inputError(UnsupportedError, "This radix fraction has too many digits to round exactly", this.source, start, null, null);

        return natToNumber(numerator) / natToNumber(denominator);
    };

    /*
     * Lexer.prototype.readEscape
     * One escape sequence in a string or template, starting at the backslash.
     * Output: { text, end, octal, invalid } — `text` is the cooked text (null when
     * the escape is not valid), `octal` marks legacy octal and \8 \9 escapes (an
     * error in strict code and in templates), `invalid` marks malformed \x / \u.
     */
    Lexer.prototype.readEscape = function(pos /*:number*/, cursor /*:object*/) /*:object*/ {
        var source = this.source
            , code   = source.charCodeAt(pos + 1)
            , simple = { 98: '\b', 102: '\f', 110: '\n', 114: '\r', 116: '\t', 118: '\x0B' }
            , escape, value;

        if(pos + 1 >= this.length)
            return { text: null, end: pos + 1, octal: false, invalid: true };

        if(own(simple, code))
            return { text: simple[code], end: pos + 2, octal: false, invalid: false };

        if(isLineBreak(code)) {
            // LineContinuation: the escaped line break adds nothing.
            var end = pos + 2;

            if(code === 13 && source.charCodeAt(end) === 10)
                ++end;

            ++cursor.line;
            cursor.lineStart = end;

            return { text: '', end: end, octal: false, invalid: false };
        }

        if(code === 120) {                                          // \xHH
            var high = digitValue(source.charCodeAt(pos + 2))
                , low  = digitValue(source.charCodeAt(pos + 3));

            if(high > 15 || low > 15)
                return { text: null, end: pos + 2, octal: false, invalid: true };

            return { text: fromCharCode(high * 16 + low), end: pos + 4, octal: false, invalid: false };
        }

        if(code === 117) {                                          // \u
            escape = this.readEscapedCodePoint(pos);

            if(escape == null)
                return { text: null, end: pos + 2, octal: false, invalid: true };

            return { text: fromCodePoint(escape.cp), end: escape.end, octal: false, invalid: false };
        }

        if(code === 48 && digitValue(source.charCodeAt(pos + 2)) >= 10)
            return { text: '\0', end: pos + 2, octal: false, invalid: false };

        if(code >= 48 && code <= 55) {
            // Legacy octal escape (§B.1.2): up to three digits, at most \377.
            var digits = source.charAt(pos + 1)
                , next   = source.charCodeAt(pos + 2);

            if(next >= 48 && next <= 55) {
                digits += source.charAt(pos + 2);

                if(code <= 51 && source.charCodeAt(pos + 3) >= 48 && source.charCodeAt(pos + 3) <= 55)
                    digits += source.charAt(pos + 3);
            }

            value = parseInt(digits, 8);

            return { text: fromCharCode(value), end: pos + 1 + digits.length, octal: true, invalid: false };
        }

        if(code === 56 || code === 57)
            return { text: source.charAt(pos + 1), end: pos + 2, octal: true, invalid: false };

        // Any other character escapes to itself (a surrogate pair stays whole).
        value = codePointAt(source, pos + 1);

        return { text: fromCodePoint(value), end: pos + 1 + (value > 0xFFFF ? 2 : 1), octal: false, invalid: false };
    };

    /*
     * Lexer.prototype.readString
     * A StringLiteral (§12.9.4). Tokens carry value (cooked), raw, quote, and
     * octal (true if it used a legacy octal or \8 \9 escape, which "use strict"
     * found later in the same prologue must still reject).
     */
    Lexer.prototype.readString = function(cursor /*:object*/, quote /*:number*/) /*:object*/ {
        var source = this.source
            , start  = cursor.pos
            , pos    = start + 1
            , value  = ''
            , octal  = false
            , first  = { line: cursor.line, lineStart: cursor.lineStart, nl: cursor.nl }
            , token, code, escape, chunk = pos;

        string: while(true) {
            if(pos >= this.length)
                this.fail("Unterminated string", start);

            code = source.charCodeAt(pos);

            if(code === quote)
                break string;

            if(code === 10 || code === 13)
                this.fail("Unterminated string", start);

            if(code !== 92) {
                ++pos;

                continue string;
            }

            value += source.slice(chunk, pos);
            escape = this.readEscape(pos, cursor);

            if(escape.invalid)
                this.fail("Invalid escape sequence", pos);

            if(escape.octal) {
                if(this.strict)
                    this.fail("Octal escape sequences are not allowed in strict mode", pos);

                octal = true;
            }

            value += escape.text;
            pos    = escape.end;
            chunk  = pos;
        }

        value += source.slice(chunk, pos);

        token = this.make('string', value, start, pos + 1, first);
        token.raw          = source.slice(start, pos + 1);
        token.quote        = source.charAt(start);
        token.octal        = octal;
        token.endLine      = cursor.line;
        token.endLineStart = cursor.lineStart;

        return token;
    };

    /*
     * Lexer.prototype.readRawString
     * The RawStringLiteral after '~=' (GRAMMAR.md §6.4): every character up to the
     * matching quote is kept as written, backslashes included.
     */
    Lexer.prototype.readRawString = function(state /*:object*/) /*:object*/ {
        var cursor = { pos: state.pos, line: state.line, lineStart: state.lineStart, nl: false }
            , source = this.source
            , start, quote, pos, token;

        this.skipTrivia(cursor);
        start = cursor.pos;
        quote = source.charCodeAt(start);

        if(quote !== 34 && quote !== 39)
            this.fail("'~=' must be followed by a string literal", start);

        raw: for(pos = start + 1; ; ++pos) {
            if(pos >= this.length || isLineBreak(source.charCodeAt(pos)))
                this.fail("Unterminated raw string", start);

            if(source.charCodeAt(pos) === quote)
                break raw;
        }

        token = this.make('string', source.slice(start + 1, pos), start, pos + 1, cursor);
        token.raw    = source.slice(start, pos + 1);
        token.quote  = source.charAt(start);
        token.octal  = false;
        token.rawString = true;

        return token;
    };

    /*
     * Lexer.prototype.readTemplate
     * One template chunk (§12.9.6): the head after '`', or a middle or tail after
     * the '}' that closes a substitution. Tokens carry cooked (null when an escape
     * is invalid — allowed only in tagged templates), raw, tail (true when the
     * chunk ends the template), and badEscape (the position of the first invalid
     * escape). Carriage returns are normalized to LF in both cooked and raw text.
     */
    Lexer.prototype.readTemplate = function(cursor /*:object*/, pos /*:number*/, start /*:number*/) /*:object*/ {
        var source    = this.source
            , first     = { line: cursor.line, lineStart: cursor.lineStart, nl: cursor.nl }
            , cooked    = ''
            , raw       = ''
            , chunk     = pos
            , badEscape = -1
            , tail      = true
            , code, escape, token;

        template: while(true) {
            if(pos >= this.length)
                this.fail("Unterminated template literal", start);

            code = source.charCodeAt(pos);

            if(code === 96)
                break template;

            if(code === 36 && source.charCodeAt(pos + 1) === 123) {
                tail = false;

                break template;
            }

            if(code === 92) {
                raw += source.slice(chunk, pos);

                if(cooked != null)
                    cooked += source.slice(chunk, pos);

                escape = this.readEscape(pos, cursor);

                if(escape.invalid || escape.octal) {
                    if(badEscape < 0)
                        badEscape = pos;

                    cooked = null;
                } else if(cooked != null) {
                    cooked += escape.text;
                }

                raw += source.slice(pos, escape.end).replace(/\r\n?/g, function($0, $$, $_) {
                    return '\n';
                });
                pos   = escape.end;
                chunk = pos;

                continue template;
            }

            if(isLineBreak(code)) {
                raw += source.slice(chunk, pos);

                if(cooked != null)
                    cooked += source.slice(chunk, pos);

                if(code === 13) {
                    if(source.charCodeAt(pos + 1) === 10)
                        ++pos;

                    raw += '\n';

                    if(cooked != null)
                        cooked += '\n';

                    chunk = pos + 1;
                } else {
                    chunk = pos;
                }

                ++pos;
                ++cursor.line;
                cursor.lineStart = pos;

                continue template;
            }

            ++pos;
        } // :template

        raw += source.slice(chunk, pos);

        if(cooked != null)
            cooked += source.slice(chunk, pos);

        token = this.make('template', raw, start, pos + (tail ? 1 : 2), first);
        token.cooked       = cooked;
        token.raw          = raw;
        token.tail         = tail;
        token.badEscape    = badEscape;
        token.endLine      = cursor.line;
        token.endLineStart = cursor.lineStart;

        return token;
    };

    /*
     * Lexer.prototype.continueTemplate
     * Reads the template chunk after the '}' that ends a substitution. `state`
     * points just past that '}'.
     */
    Lexer.prototype.continueTemplate = function(state /*:object*/, brace /*:number*/) /*:object*/ {
        var cursor = { pos: state.pos, line: state.line, lineStart: state.lineStart, nl: false };

        return this.readTemplate(cursor, state.pos, brace);
    };

    /*
     * Lexer.prototype.readRegex
     * A RegularExpressionLiteral (§12.9.5): the body up to the closing '/', which
     * does not count inside a class, then the flags. Tokens carry pattern and
     * flags; the pattern itself is validated by the parser (parsePattern).
     */
    Lexer.prototype.readRegex = function(cursor /*:object*/) /*:object*/ {
        var source  = this.source
            , start   = cursor.pos
            , pos     = start + 1
            , inClass = false
            , flags, token, code, bodyEnd;

        body: while(true) {
            if(pos >= this.length || isLineBreak(source.charCodeAt(pos)))
                this.fail("Unterminated regular expression", start);

            code = source.charCodeAt(pos);

            if(code === 92) {
                if(pos + 1 >= this.length || isLineBreak(source.charCodeAt(pos + 1)))
                    this.fail("Unterminated regular expression", start);

                pos += 2;

                continue body;
            }

            if(code === 91) {
                inClass = true
            } else if(code === 93) {
                inClass = false
            } else if(code === 47 && !inClass) {
                bodyEnd = pos;

                break body;
            }

            ++pos;
        }

        flags = '';

        flags: for(++pos; pos < this.length; ++pos) {
            code = codePointAt(source, pos);

            if(code === 92)
                this.fail("Escape sequences are not allowed in regular expression flags", pos);

            if(!isIdentifierPart(code))
                break flags;

            if(!/^[dgimsuvy]$/.test(source.charAt(pos)) || flags.indexOf(source.charAt(pos)) >= 0)
                this.fail("Invalid regular expression flag '" + source.charAt(pos) + "'", pos);

            flags += source.charAt(pos);
        }

        if(flags.indexOf('u') >= 0 && flags.indexOf('v') >= 0)
            this.fail("A regular expression cannot use both the 'u' and 'v' flags", start);

        token = this.make('regex', source.slice(start, pos), start, pos, cursor);
        token.pattern = source.slice(start + 1, bodyEnd);
        token.flags   = flags;

        return token;
    };

    // ================================================================
    // 4. Parser
    // ================================================================

    // ---- 4a. Regular expression patterns ----
    // A pattern is parsed into a small tree, so the regex lowering (section 6)
    // can rewrite it and report exactly which features it uses. Node kinds:
    //   disjunction { alternatives }      alternative { terms }
    //   char { cp }                       dot
    //   class { negated, items }          range { from, to }   (inside a class)
    //   escape { letter }                 (\d \D \w \W \s \S, and \b \B as assertions)
    //   property { negated, name }        (\p{…} \P{…})
    //   group { capturing, name, index, body, add, remove }
    //   look { behind, negated, body }    backref { index, name }
    //   anchor { value }                  ('^' or '$')
    //   quantifier { body, min, max, greedy }
    //   set { raw }                       (a v-flag class, kept whole)

    /*
     * PatternParser
     * ECMA-262 §22.2.1 with Annex B (§B.1.2) for patterns without the u or v flag.
     *
     * Input:  text  — the pattern source between the slashes
     *         flags — the literal's flags
     *         named — true for the second parse of a pattern with named groups,
     *                 where \k must be a valid backreference (§22.2.3.4 ParsePattern)
     *         fail  — function(message, offset) that throws
     */
    function PatternParser(text /*:string*/, flags /*:string*/, named /*:boolean*/, fail /*:function*/) {
        this.text     = text;
        this.pos      = 0;
        this.unicode  = flags.indexOf('u') >= 0 || flags.indexOf('v') >= 0;
        this.sets     = flags.indexOf('v') >= 0;
        this.named    = named;
        this.fail     = fail;
        this.groups   = 0;
        this.names    = [];
        this.refs     = [];
        this.path     = [];
        this.counter  = 0;
        this.features = {};
    }

    /*
     * PatternParser.prototype.parse
     * The whole pattern. Named backreferences are checked once every group is known.
     * Output: { tree, groups, names, features }
     */
    PatternParser.prototype.parse = function() /*:object*/ {
        var tree = this.disjunction();

        if(this.pos < this.text.length)
            this.fail(this.text.charAt(this.pos) === ')' ? "Unmatched ')'" : "Unexpected '" + this.text.charAt(this.pos) + "'", this.pos);

        refs: for(var index = 0; index < this.refs.length; ++index) {
            var ref = this.refs[index];

            if(!this.hasName(ref.name))
                this.fail("Undefined group name '" + ref.name + "'", ref.at);
        }

        return { tree: tree, groups: this.groups, names: this.names, features: this.features };
    };

    /*
     * PatternParser.prototype.hasName
     * True when some group in the pattern has this name.
     */
    PatternParser.prototype.hasName = function(name /*:string*/) /*:boolean*/ {
        for(var index = 0; index < this.names.length; ++index)
            if(this.names[index].name === name)
                return true;

        return false;
    };

    /*
     * PatternParser.prototype.peek / eat
     * The code point at the cursor (-1 at the end); consume one expected character.
     */
    PatternParser.prototype.peek = function() /*:number*/ {
        return this.pos < this.text.length ? codePointAt(this.text, this.pos) : -1;
    };

    PatternParser.prototype.eat = function(char /*:string*/) /*:boolean*/ {
        if(this.text.charAt(this.pos) !== char)
            return false;

        ++this.pos;

        return true;
    };

    /*
     * PatternParser.prototype.disjunction
     * Alternatives separated by '|'. Each alternative records its place in
     * this.path, so a duplicate group name is allowed only in a different
     * alternative of a common disjunction (ES2025 §22.2.1.1).
     */
    PatternParser.prototype.disjunction = function() /*:object*/ {
        var id           = ++this.counter
            , alternatives = []
            , index        = 0;

        alternatives: while(true) {
            this.path.push(id + ':' + index);
            alternatives.push(this.alternative());
            this.path.pop();

            if(!this.eat('|'))
                break alternatives;

            ++index;
        }

        return { kind: 'disjunction', alternatives: alternatives };
    };

    /*
     * PatternParser.prototype.alternative
     * Terms up to the next '|' or ')'.
     */
    PatternParser.prototype.alternative = function() /*:object*/ {
        var terms = [];

        while(this.pos < this.text.length && this.text.charAt(this.pos) !== '|' && this.text.charAt(this.pos) !== ')')
            terms.push(this.term());

        return { kind: 'alternative', terms: terms };
    };

    /*
     * PatternParser.prototype.term
     * An assertion or an atom, with its quantifier. Annex B lets a lookahead be
     * quantified in non-unicode patterns.
     */
    PatternParser.prototype.term = function() /*:object*/ {
        var start = this.pos
            , atom  = this.atom()
            , quantifier;

        quantifier = this.quantifier(start);

        if(quantifier == null)
            return atom;

        if(atom.kind === 'anchor' || (atom.kind === 'escape' && (atom.letter === 'b' || atom.letter === 'B')) || (atom.kind === 'look' && (atom.behind || this.unicode)))
            this.fail("Nothing to repeat", start);

        quantifier.body = atom;

        return quantifier;
    };

    /*
     * PatternParser.prototype.quantifier
     * '*', '+', '?' or a braced count, then an optional '?' for lazy matching.
     * Returns null when none follows. Annex B reads a '{' that starts no
     * quantifier as a literal character.
     */
    PatternParser.prototype.quantifier = function(atomStart /*:number*/) /*:?object*/ {
        var char = this.text.charAt(this.pos)
            , min, max, braced;

        if(char === '*') {
            min = 0;
            max = -1;
        } else if(char === '+') {
            min = 1;
            max = -1;
        } else if(char === '?') {
            min = 0;
            max = 1;
        } else if(char === '{') {
            braced = /^\{(\d+)(,(\d*))?\}/.exec(this.text.slice(this.pos));

            if(braced == null) {
                if(this.unicode)
                    this.fail("Incomplete quantifier", this.pos);

                return null;
            }

            min = parseInt(braced[1], 10);
            max = braced[2] == null || braced[2] === '' ? min : (braced[3] === '' ? -1 : parseInt(braced[3], 10));

            if(max >= 0 && max < min)
                this.fail("Numbers out of order in {} quantifier", this.pos);

            this.pos += braced[0].length - 1;
        } else {
            return null;
        }

        if(atomStart === this.pos)
            this.fail("Nothing to repeat", this.pos);

        ++this.pos;

        return { kind: 'quantifier', body: null, min: min, max: max, greedy: !this.eat('?') };
    };

    /*
     * PatternParser.prototype.atom
     * One atom or assertion (§22.2.1 Term and Atom; §B.1.2 ExtendedAtom).
     */
    PatternParser.prototype.atom = function() /*:object*/ {
        var start = this.pos
            , char  = this.text.charAt(this.pos)
            , cp;

        switch(char) {
            case '^':
            case '$': {
                ++this.pos;

                return { kind: 'anchor', value: char };
            } break;

            case '.': {
                ++this.pos;
                this.features.dot = true;

                return { kind: 'dot' };
            } break;

            case '(': {
                return this.group()
            } break;

            case '[': {
                return this.characterClass()
            } break;

            case '\\': {
                return this.atomEscape()
            } break;

            case '*':
            case '+':
            case '?': {
                this.fail("Nothing to repeat", start)
            } break;

            case '{': {
                if(this.unicode || /^\{\d+(,\d*)?\}/.test(this.text.slice(this.pos)))
                    this.fail("Nothing to repeat", start);
            } break;

            case '}':
            case ']': {
                if(this.unicode)
                    this.fail("Lone '" + char + "' in a unicode pattern", start);
            } break;
        } // :switch char

        cp = this.peek();
        this.pos += cp > 0xFFFF ? 2 : 1;

        if(cp > 0xFFFF)
            this.features.astral = true;

        return { kind: 'char', cp: cp };
    };

    /*
     * PatternParser.prototype.group
     * Capturing, named, non-capturing, modifier, and lookaround groups.
     */
    PatternParser.prototype.group = function() /*:object*/ {
        var start = this.pos
            , node, rest, match, added, removed;

        ++this.pos;

        if(!this.eat('?')) {
            node = { kind: 'group', capturing: true, name: null, index: ++this.groups, body: null, add: '', remove: '' };
            node.body = this.disjunction();

            if(!this.eat(')'))
                this.fail("Unterminated group", start);

            return node;
        }

        rest = this.text.slice(this.pos);

        if(rest.charAt(0) === '=' || rest.charAt(0) === '!' || rest.slice(0, 2) === '<=' || rest.slice(0, 2) === '<!') {
            node = { kind: 'look', behind: rest.charAt(0) === '<', negated: false, body: null };
            node.negated = rest.charAt(node.behind ? 1 : 0) === '!';
            this.pos += node.behind ? 2 : 1;

            if(node.behind)
                this.features.lookbehind = true;

            node.body = this.disjunction();

            if(!this.eat(')'))
                this.fail("Unterminated group", start);

            return node;
        }

        if(rest.charAt(0) === '<') {
            ++this.pos;
            node = { kind: 'group', capturing: true, name: this.groupName(), index: ++this.groups, body: null, add: '', remove: '' };
            this.features.namedGroups = true;
            this.declareName(node.name, start);
            node.body = this.disjunction();

            if(!this.eat(')'))
                this.fail("Unterminated group", start);

            return node;
        }

        // (?:…) and the ES2025 pattern modifiers (?ims-ims:…)
        match = /^([ims]*)(-([ims]*))?:/.exec(rest);

        if(match == null)
            this.fail("Invalid group", start);

        // JScript reports a group that did not take part as '' rather than
        // undefined (jscript-quirks.js, regex-unmatched-group), so the '-' is
        // found in the text instead of from match[2].
        added   = match[1];
        removed = match[3] || '';

        if(rest.charAt(added.length) === '-' && !added.length && !removed.length)
            this.fail("Invalid regular expression modifiers", start);

        modifiers: for(var index = 0; index < (added + removed).length; ++index) {
            var flag = (added + removed).charAt(index);

            if((added + removed).indexOf(flag) !== index)
                this.fail("Repeated flag '" + flag + "' in modifiers", start);
        }

        if(added.length || removed.length)
            this.features.modifiers = true;

        this.pos += match[0].length;
        node = { kind: 'group', capturing: false, name: null, index: 0, body: null, add: added, remove: removed };
        node.body = this.disjunction();

        if(!this.eat(')'))
            this.fail("Unterminated group", start);

        return node;
    };

    /*
     * PatternParser.prototype.groupName
     * A RegExpIdentifierName up to '>' (§22.2.1 GroupName); escapes are allowed.
     */
    PatternParser.prototype.groupName = function() /*:string*/ {
        var start = this.pos
            , name  = ''
            , cp;

        name: while(true) {
            if(this.eat('>'))
                break name;

            if(this.text.charAt(this.pos) === '\\') {
                cp = this.unicodeEscape(true);

                if(cp < 0)
                    this.fail("Invalid escape in group name", this.pos);
            } else {
                cp = this.peek();
                this.pos += cp > 0xFFFF ? 2 : 1;
            }

            if(cp < 0 || !(name.length ? isIdentifierPart(cp) : isIdentifierStart(cp)))
                this.fail("Invalid group name", start);

            name += fromCodePoint(cp);
        }

        if(!name.length)
            this.fail("Empty group name", start);

        return name;
    };

    /*
     * PatternParser.prototype.declareName
     * Records a group name, rejecting a duplicate unless the two groups sit in
     * different alternatives of a common disjunction.
     */
    PatternParser.prototype.declareName = function(name /*:string*/, at /*:number*/) /*:void*/ {
        var path = this.path.slice(0);

        names: for(var index = 0; index < this.names.length; ++index) {
            var other = this.names[index]
                , apart = false;

            if(other.name !== name)
                continue names;

            levels: for(var level = 0; level < path.length && level < other.path.length; ++level) {
                if(path[level] === other.path[level])
                    continue levels;

                apart = path[level].split(':')[0] === other.path[level].split(':')[0];

                break levels;
            }

            if(!apart)
                this.fail("Duplicate group name '" + name + "'", at);
        }

        this.names.push({ name: name, path: path });
    };

    /*
     * PatternParser.prototype.unicodeEscape
     * At a backslash: reads \uXXXX (joining a surrogate pair in unicode mode or in
     * a group name) or \u{…} (unicode mode or group name only). Returns the code
     * point, or -1 with the position unchanged when there is no valid escape.
     */
    PatternParser.prototype.unicodeEscape = function(inName /*:boolean*/) /*:number*/ {
        var text  = this.text
            , start = this.pos
            , match, cp, low;

        if(text.charAt(start + 1) !== 'u')
            return -1;

        if((this.unicode || inName) && text.charAt(start + 2) === '{') {
            match = /^\\u\{([0-9a-fA-F]+)\}/.exec(text.slice(start));

            if(match == null || parseInt(match[1], 16) > 0x10FFFF)
                return -1;

            this.pos += match[0].length;

            return parseInt(match[1], 16);
        }

        match = /^\\u([0-9a-fA-F]{4})/.exec(text.slice(start));

        if(match == null)
            return -1;

        cp = parseInt(match[1], 16);
        this.pos += 6;

        if((this.unicode || inName) && cp >= 0xD800 && cp <= 0xDBFF) {
            match = /^\\u([dD][c-fC-F][0-9a-fA-F]{2})/.exec(text.slice(this.pos));

            if(match != null) {
                low = parseInt(match[1], 16);
                this.pos += 6;
                cp = (cp - 0xD800) * 0x400 + (low - 0xDC00) + 0x10000;
            }
        }

        return cp;
    };

    /*
     * PatternParser.prototype.atomEscape
     * A backslash outside a class: a backreference, a class escape, a property
     * escape, or a character escape.
     */
    PatternParser.prototype.atomEscape = function() /*:object*/ {
        var start = this.pos
            , text  = this.text
            , next  = text.charAt(start + 1)
            , match, number, name;

        if(start + 1 >= text.length)
            this.fail("\\ at end of pattern", start);

        if(next === 'b' || next === 'B') {
            this.pos += 2;

            return { kind: 'escape', letter: next };
        }

        if(/[1-9]/.test(next)) {
            match  = /^\\(\d+)/.exec(text.slice(start));
            number = parseInt(match[1], 10);

            // Annex B: a number above the group count is not a backreference; it reads
            // as a legacy octal escape, or as an identity escape for 8 and 9.
            if(this.unicode || number <= this.countGroups()) {
                if(number > this.countGroups())
                    this.fail("Invalid backreference \\" + number, start);

                this.pos += match[0].length;

                return { kind: 'backref', index: number, name: null };
            }
        }

        if(next === 'k' && (this.unicode || this.named)) {
            this.pos += 2;

            if(!this.eat('<'))
                this.fail("Invalid named backreference", start);

            name = this.groupName();
            this.refs.push({ name: name, at: start });

            return { kind: 'backref', index: 0, name: name };
        }

        if((next === 'p' || next === 'P') && this.unicode)
            return this.propertyEscape();

        if(/[dDwWsS]/.test(next)) {
            this.pos += 2;

            return { kind: 'escape', letter: next };
        }

        return { kind: 'char', cp: this.characterEscape(false) };
    };

    /*
     * PatternParser.prototype.propertyEscape
     * \p{…} or \P{…}. Property names are checked for shape only; the feature check
     * rejects every property escape as unsupported (CONTRACT.md §5).
     */
    PatternParser.prototype.propertyEscape = function() /*:object*/ {
        var match = /^\\([pP])\{([A-Za-z_]+(=[A-Za-z0-9_]+)?)\}/.exec(this.text.slice(this.pos));

        if(match == null)
            this.fail("Invalid property escape", this.pos);

        this.pos += match[0].length;
        this.features.properties = true;

        return { kind: 'property', negated: match[1] === 'P', name: match[2] };
    };

    /*
     * PatternParser.prototype.countGroups
     * The number of capturing groups in the whole pattern, counted ahead of time
     * because a backreference may come before its group.
     */
    PatternParser.prototype.countGroups = function() /*:number*/ {
        var text    = this.text
            , count   = 0
            , inClass = false;

        if(this.totalGroups != null)
            return this.totalGroups;

        scan: for(var index = 0; index < text.length; ++index) {
            var char = text.charAt(index);

            if(char === '\\') {
                ++index;

                continue scan;
            }

            if(char === '[') {
                inClass = true
            } else if(char === ']') {
                inClass = false
            } else if(char === '(' && !inClass && (text.charAt(index + 1) !== '?' || (text.charAt(index + 2) === '<' && !/[=!]/.test(text.charAt(index + 3))))) {
                ++count
            }
        }

        this.totalGroups = count;

        return count;
    };

    /*
     * PatternParser.prototype.characterEscape
     * A character escape after a backslash (§22.2.1 CharacterEscape, plus the
     * Annex B forms in non-unicode patterns). Returns the code point.
     */
    PatternParser.prototype.characterEscape = function(inClass /*:boolean*/) /*:number*/ {
        var start  = this.pos
            , text   = this.text
            , next   = text.charAt(start + 1)
            , simple = { 't': 9, 'n': 10, 'v': 11, 'f': 12, 'r': 13 }
            , match, cp, letter;

        if(own(simple, next)) {
            this.pos += 2;

            return simple[next];
        }

        if(next === 'c') {
            letter = text.charAt(start + 2);

            if(/[A-Za-z]/.test(letter) || (inClass && !this.unicode && /[0-9_]/.test(letter))) {
                this.pos += 3;

                return letter.charCodeAt(0) % 32;
            }

            if(this.unicode)
                this.fail("Invalid \\c escape", start);

            // Annex B: a '\' before a 'c' that starts no control escape is a backslash.
            ++this.pos;

            return 92;
        }

        if(next === '0' && !/[0-9]/.test(text.charAt(start + 2))) {
            this.pos += 2;

            return 0;
        }

        if(next === 'x') {
            match = /^\\x([0-9a-fA-F]{2})/.exec(text.slice(start));

            if(match != null) {
                this.pos += 4;

                return parseInt(match[1], 16);
            }

            if(this.unicode)
                this.fail("Invalid \\x escape", start);

            this.pos += 2;

            return 120;
        }

        if(next === 'u') {
            cp = this.unicodeEscape(false);

            if(cp >= 0)
                return cp;

            if(this.unicode)
                this.fail("Invalid \\u escape", start);

            this.pos += 2;

            return 117;
        }

        if(this.unicode) {
            if(/[\^$\\.*+?()[\]{}|\/]/.test(next) || (inClass && next === '-')) {
                this.pos += 2;

                return next.charCodeAt(0);
            }

            this.fail("Invalid escape '\\" + next + "'", start);
        }

        // Annex B: legacy octal escapes, then identity escapes of any other character.
        match = /^\\([0-3][0-7]{0,2}|[4-7][0-7]?)/.exec(text.slice(start));

        if(match != null) {
            this.pos += match[0].length;

            return parseInt(match[1], 8);
        }

        cp = codePointAt(text, start + 1);
        this.pos += 1 + (cp > 0xFFFF ? 2 : 1);

        return cp;
    };

    /*
     * PatternParser.prototype.characterClass
     * A '[…]' class. In v mode the class is kept whole after its brackets are
     * balanced: v-flag patterns are not supported (CONTRACT.md §5).
     */
    PatternParser.prototype.characterClass = function() /*:object*/ {
        var start   = this.pos
            , items   = []
            , negated = false
            , item, from, depth, char;

        ++this.pos;

        if(this.sets) {
            depth = 1;

            sets: while(depth > 0) {
                if(this.pos >= this.text.length)
                    this.fail("Unterminated character class", start);

                char = this.text.charAt(this.pos);

                if(char === '\\') {
                    ++this.pos
                } else if(char === '[') {
                    ++depth
                } else if(char === ']') {
                    --depth
                }

                ++this.pos;
            }

            this.features.unicodeSets = true;

            return { kind: 'set', raw: this.text.slice(start, this.pos) };
        }

        negated = this.eat('^');

        items: while(true) {
            if(this.pos >= this.text.length)
                this.fail("Unterminated character class", start);

            if(this.eat(']'))
                break items;

            item = this.classAtom();

            if(this.text.charAt(this.pos) === '-' && this.pos + 1 < this.text.length && this.text.charAt(this.pos + 1) !== ']') {
                ++this.pos;
                from = item;
                item = this.classAtom();

                if(from.kind !== 'char' || item.kind !== 'char') {
                    // Annex B: a range with a class escape at either end is the union of its parts.
                    if(this.unicode)
                        this.fail("Invalid character class range", start);

                    items.push(from, { kind: 'char', cp: 45 }, item);

                    continue items;
                }

                if(from.cp > item.cp)
                    this.fail("Range out of order in character class", start);

                items.push({ kind: 'range', from: from.cp, to: item.cp });

                continue items;
            }

            items.push(item);
        }

        return { kind: 'class', negated: negated, items: items };
    };

    /*
     * PatternParser.prototype.classAtom
     * One character or class escape inside '[…]'; \b means backspace there.
     */
    PatternParser.prototype.classAtom = function() /*:object*/ {
        var text = this.text
            , cp, next, match;

        if(text.charAt(this.pos) !== '\\') {
            cp = codePointAt(text, this.pos);
            this.pos += cp > 0xFFFF ? 2 : 1;

            if(cp > 0xFFFF)
                this.features.astral = true;

            return { kind: 'char', cp: cp };
        }

        next = text.charAt(this.pos + 1);

        if(next === 'b') {
            this.pos += 2;

            return { kind: 'char', cp: 8 };
        }

        if(/[dDwWsS]/.test(next)) {
            this.pos += 2;

            return { kind: 'escape', letter: next };
        }

        if((next === 'p' || next === 'P') && this.unicode)
            return this.propertyEscape();

        if(/[1-9]/.test(next)) {
            if(this.unicode)
                this.fail("Invalid class escape", this.pos);

            // Annex B: in a class, a decimal escape is a legacy octal or identity escape.
            match = /^\\([0-3][0-7]{0,2}|[4-7][0-7]?)/.exec(text.slice(this.pos));

            if(match != null) {
                this.pos += match[0].length;

                return { kind: 'char', cp: parseInt(match[1], 8) };
            }
        }

        return { kind: 'char', cp: this.characterEscape(true) };
    };

    /*
     * parsePattern
     * Validates a regular expression literal and returns its tree and features.
     * A pattern without u or v that turns out to contain a named group is parsed
     * again with \k reserved, as §22.2.3.4 ParsePattern requires.
     */
    function parsePattern(text /*:string*/, flags /*:string*/, fail /*:function*/) /*:object*/ {
        var result = new PatternParser(text, flags, false, fail).parse();

        if(flags.indexOf('u') < 0 && flags.indexOf('v') < 0 && result.names.length)
            result = new PatternParser(text, flags, true, fail).parse();

        return result;
    }

    // ---- 4b. Grammar tables ----

    /*
     * wordSet
     * A lookup object from a space-separated word list.
     */
    function wordSet(text /*:string*/) /*:object*/ {
        var words = text.split(' ')
            , out   = {};

        for(var index = 0; index < words.length; ++index)
            out[words[index]] = true;

        return out;
    }

    // ECMA-262 §12.7.2 reserved words, and those reserved only in strict code.
    var KEYWORDS        = wordSet('break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with')
        , STRICT_RESERVED = wordSet('implements interface let package private protected public static yield');

    // Feature tags (GRAMMAR.md §9). Proposal tags are also banned by "ban proposals".
    var FEATURE_TAGS = wordSet('accessors keyword-properties trailing-commas let-const arrows classes templates destructuring defaults rest spread object-shorthand for-of generators modules binary-octal unicode-escapes regex-es2015 exponent async object-spread regex-es2018 optional-catch optional-chaining nullish bigint logical-assignment numeric-separators class-fields top-level-await regex-es2022 regex-es2024 regex-es2025 import-attributes pipeline using radix-36 radix-fractions dot-assign raw-assign throw-expressions decorators')
        , PROPOSAL_TAGS = wordSet('pipeline using radix-36 radix-fractions dot-assign raw-assign throw-expressions decorators');

    // What may not follow a throw expression's operand (proposal-throw-expressions
    // ThrowExpressionInvalidPunctuator, plus the keyword operators in and
    // instanceof, which its README also forbids): such an expression is written
    // in parentheses.
    var THROW_INVALID_AFTER = wordSet(', < > <= >= == != === !== + - * / % ** << >> >>> & | ^ && || ?? = += -= *= /= %= **= <<= >>= >>>= &= |= ^= &&= ||= ??= ? in instanceof');

    // Flag names and the directive word each accepts (CONTRACT.md §4). Every feature
    // tag can also be banned.
    var FLAG_WORDS = { 'strict': 'use', 'module': 'use', 'es3': 'use', 'nan-nullish': 'use', 'global-scope': 'use', 'proposals': 'both', 'eval': 'ban', 'headers': 'ban' };

    (function() {
        for(var tag in FEATURE_TAGS)
            if(own(FEATURE_TAGS, tag) && !own(FLAG_WORDS, tag))
                FLAG_WORDS[tag] = 'ban';
    })();

    var FOREIGN_DIRECTIVES = { 'use asm': true, 'use client': true, 'use server': true };

    // Binary operator precedence. '??' shares the level of '||'; mixing the two
    // without parentheses is an early error checked where each node is built.
    var BINARY_PRECEDENCE = {
        '??': 1, '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5
        , '==': 6, '!=': 6, '===': 6, '!==': 6
        , '<': 7, '>': 7, '<=': 7, '>=': 7, 'instanceof': 7, 'in': 7
        , '<<': 8, '>>': 8, '>>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10, '**': 11
    };

    var ASSIGNMENT_OPERATORS = wordSet('= += -= *= /= %= **= <<= >>= >>>= &= |= ^= &&= ||= ??=');

    // ---- 4c. Parser ----

    /*
     * Parser
     * Recursive descent over the ESX grammar (GRAMMAR.md), producing the syntax
     * tree described in GRAMMAR.md §8. Early errors are raised as each construct
     * is completed; those needing whole-scope knowledge (duplicate declarations,
     * exports of undeclared names) are left to scope analysis, which still runs
     * before lowering (STYLEGUIDE.md, Error Handling).
     *
     * Input:  source  — the program text
     *         options — { module: bool, use: object, ban: object } where use/ban
     *                   are the caller's flags as name → true
     */
    function Parser(source /*:string*/, options /*:object*/) {
        this.source    = source;
        this.module    = !!options.module;
        this.lexer     = new Lexer(source, { module: this.module, proposals: true });
        this.state     = { pos: 0, line: 1, lineStart: 0 };
        this.tok       = null;
        this.tokRegex  = false;
        this.prev      = null;
        this.fn        = null;
        this.privates  = [];
        this.topics    = [];
        this.features  = {};
        this.caller    = { use: options.use || {}, ban: options.ban || {} };
        this.flags     = { use: {}, ban: {} };
        this.bans      = {};
        this.yieldPos  = 0;
        this.awaitPos  = 0;
        this.awaitIdentPos = 0;
        this.moduleSyntax  = false;
        this.exported  = {};
        this.depth     = 0;
        this.blockLevel = 0;
        this.applyBans();
    }

    // -- Tokens --

    /*
     * Parser.prototype.token
     * The current token, read in regex mode when `regex` is true. A cached token
     * that starts with '/' is re-read when the requested mode differs.
     */
    Parser.prototype.token = function(regex /*:boolean*/) /*:object*/ {
        var token = this.tok;

        if(token == null || (this.tokRegex !== regex && this.source.charCodeAt(token.start) === 47 && token.type !== 'eof')) {
            token = this.tok = this.lexer.next(this.state, regex);
            this.tokRegex = regex;
        }

        return token;
    };

    Parser.prototype.peek = function() /*:object*/ {
        return this.token(false);
    };

    /*
     * Parser.prototype.advance
     * Consumes the current token and returns it.
     */
    Parser.prototype.advance = function() /*:object*/ {
        var token = this.tok != null ? this.tok : this.token(false);

        this.prev  = token;
        this.state = { pos: token.end, line: token.endLine, lineStart: token.endLineStart };
        this.tok   = null;

        return token;
    };

    /*
     * Parser.prototype.lookahead
     * The token after the current one, without consuming anything.
     */
    Parser.prototype.lookahead = function() /*:object*/ {
        var token = this.peek();

        return this.lexer.next({ pos: token.end, line: token.endLine, lineStart: token.endLineStart }, false);
    };

    /*
     * Parser.prototype.relex
     * Forgets the cached token, after a change (strict mode, flags) that can change
     * how it reads.
     */
    Parser.prototype.relex = function() /*:void*/ {
        this.tok = null;
    };

    Parser.prototype.is = function(value /*:string*/) /*:boolean*/ {
        var token = this.peek();

        return token.type === 'punct' && token.value === value;
    };

    /*
     * Parser.prototype.isName
     * True when the current token is the unescaped word `value` (a keyword or a
     * contextual keyword; escaped words never act as keywords).
     */
    Parser.prototype.isName = function(value /*:string*/) /*:boolean*/ {
        var token = this.peek();

        return token.type === 'name' && token.value === value && !token.escaped;
    };

    Parser.prototype.eat = function(value /*:string*/) /*:boolean*/ {
        if(!this.is(value))
            return false;

        this.advance();

        return true;
    };

    Parser.prototype.eatName = function(value /*:string*/) /*:boolean*/ {
        if(!this.isName(value))
            return false;

        this.advance();

        return true;
    };

    Parser.prototype.expect = function(value /*:string*/) /*:object*/ {
        if(!this.is(value))
            this.unexpected(this.peek(), "Expected '" + value + "'");

        return this.advance();
    };

    Parser.prototype.expectName = function(value /*:string*/) /*:object*/ {
        if(!this.isName(value))
            this.unexpected(this.peek(), "Expected '" + value + "'");

        return this.advance();
    };

    /*
     * Parser.prototype.fail
     * Raises a SyntaxError at a token or node.
     */
    Parser.prototype.fail = function(message /*:string*/, at /*:object*/) /*:void*/ {
        throw inputError(SyntaxError, message, this.source, at.start, at.line, at.column);
    };

    /*
     * Parser.prototype.unexpected
     * Raises a SyntaxError naming the unexpected token.
     */
    Parser.prototype.unexpected = function(token /*:object*/, expected /*:?string*/) /*:void*/ {
        var shown = token.type === 'eof'
            ? "end of input"
            : "'" + this.source.slice(token.start, Math.min(token.end, token.start + 30)) + "'";

        this.fail((expected ? expected + ", but found " : "Unexpected ") + shown, token);
    };

    /*
     * Parser.prototype.semicolon
     * Ends a statement: an explicit ';', or one inserted automatically before '}',
     * at the end of input, or after a line break (ECMA-262 §12.10).
     */
    Parser.prototype.semicolon = function() /*:void*/ {
        var token = this.peek();

        if(this.eat(';'))
            return;

        if(token.type === 'eof' || token.nl || (token.type === 'punct' && token.value === '}'))
            return;

        this.unexpected(token, "Expected ';'");
    };

    /*
     * Parser.prototype.begin / finish
     * Start a node at a token; complete it with its type and the end of the last
     * consumed token.
     */
    Parser.prototype.begin = function(token /*:object*/) /*:object*/ {
        return { type: '', start: token.start, end: token.end, line: token.line, column: token.column };
    };

    Parser.prototype.finish = function(node /*:object*/, type /*:string*/) /*:object*/ {
        node.type = type;
        node.end  = this.prev.end;

        return node;
    };

    /*
     * Parser.prototype.beginAt
     * Start a node where another node starts (for left-recursive forms).
     */
    Parser.prototype.beginAt = function(node /*:object*/) /*:object*/ {
        return { type: '', start: node.start, end: node.end, line: node.line, column: node.column };
    };

    // -- Flags and features --

    /*
     * Parser.prototype.applyBans
     * Recomputes the banned tags from the caller's and the file's flags, and tells
     * the lexer which ESX number forms it may read.
     */
    Parser.prototype.applyBans = function() /*:void*/ {
        var bans = {}
            , all  = this.caller.use.es3 || this.flags.use.es3;

        for(var tag in FEATURE_TAGS) {
            if(!own(FEATURE_TAGS, tag))
                continue;

            if(all || this.caller.ban[tag] || this.flags.ban[tag] || (PROPOSAL_TAGS[tag] && (this.caller.ban.proposals || this.flags.ban.proposals)))
                bans[tag] = true;
        }

        this.bans = bans;
        this.lexer.radix36        = !bans['radix-36'];
        this.lexer.radixFractions = !bans['radix-fractions'];
    };

    /*
     * Parser.prototype.feature
     * Records that the file uses a feature tag, rejecting it when a flag bans it.
     */
    Parser.prototype.feature = function(tag /*:string*/, at /*:object*/) /*:void*/ {
        if(own(this.bans, tag))
            this.fail("'" + tag + "' syntax is banned by a flag (CONTRACT.md §4)", at);

        this.features[tag] = true;
    };

    // -- Function contexts --

    /*
     * Parser.prototype.enterFunction
     * Starts a function context. `kind` is one of: script, module, function,
     * arrow, method, getter, setter, constructor, field, static. Arrows keep the
     * enclosing context's this, super, new.target and arguments.
     */
    Parser.prototype.enterFunction = function(kind /*:string*/, isAsync /*:boolean*/, isGenerator /*:boolean*/) /*:object*/ {
        var outer = this.fn
            , fn    = {
                kind: kind
                , outer: outer
                , strict: outer != null ? outer.strict : this.module
                , isAsync: isAsync
                , isGenerator: isGenerator
                , labels: []
                , superCall: false
                , superProp: false
                , newTarget: false
                , returnOK: kind !== 'script' && kind !== 'module' && kind !== 'field' && kind !== 'static'
                , argumentsOK: true
                , awaitIdentifierOK: !isAsync && kind !== 'module' && kind !== 'static'
                , derived: false
            };

        if(kind === 'arrow' && outer != null) {
            fn.superCall   = outer.superCall;
            fn.superProp   = outer.superProp;
            fn.newTarget   = outer.newTarget;
            fn.argumentsOK = outer.argumentsOK;
            fn.awaitIdentifierOK = !isAsync && outer.awaitIdentifierOK;
        } else if(kind !== 'script' && kind !== 'module') {
            fn.newTarget = true;
            fn.superProp = kind === 'method' || kind === 'getter' || kind === 'setter' || kind === 'constructor' || kind === 'field' || kind === 'static';
        }

        if(kind === 'field' || kind === 'static')
            fn.argumentsOK = false;

        if(kind === 'module')
            fn.awaitIdentifierOK = false;

        fn.savedBlockLevel = this.blockLevel;
        this.blockLevel = 0;
        ++this.depth;
        this.fn = fn;

        return fn;
    };

    Parser.prototype.exitFunction = function() /*:void*/ {
        this.blockLevel = this.fn.savedBlockLevel;
        --this.depth;
        this.fn = this.fn.outer;
        this.lexer.strict = this.fn != null && this.fn.strict;
    };

    /*
     * Parser.prototype.setStrict
     * Switches the current function to strict mode; the cached token is re-read
     * because strictness changes how numbers and strings are lexed.
     */
    Parser.prototype.setStrict = function() /*:void*/ {
        this.fn.strict    = true;
        this.lexer.strict = true;
        this.relex();
    };

    /*
     * Parser.prototype.inGenerator / inAsync
     * Whether `yield` / `await` are operators here. Arrow functions are neither.
     */
    Parser.prototype.inGenerator = function() /*:boolean*/ {
        return this.fn.isGenerator && this.fn.kind !== 'arrow';
    };

    Parser.prototype.inAsync = function() /*:boolean*/ {
        return this.fn.isAsync || (this.fn.kind === 'module' && this.fn.outer == null);
    };

    // -- Identifiers --

    /*
     * Parser.prototype.checkIdentifier
     * Early errors for a name used as an identifier reference or binding
     * (§13.1.1): reserved words, strict-mode reserved words, yield and await in the
     * contexts that reserve them, and — for bindings in strict code — eval and
     * arguments.
     */
    Parser.prototype.checkIdentifier = function(name /*:string*/, at /*:object*/, binding /*:boolean*/) /*:void*/ {
        var fn = this.fn;

        if(own(KEYWORDS, name))
            this.fail("'" + name + "' is a reserved word", at);

        if(fn.strict && own(STRICT_RESERVED, name))
            this.fail("'" + name + "' is reserved in strict mode", at);

        if(name === 'yield' && this.inGenerator())
            this.fail("'yield' cannot be used as an identifier here", at);

        if(name === 'await' && (this.inAsync() || !fn.awaitIdentifierOK || this.module))
            this.fail("'await' cannot be used as an identifier here", at);

        if(name === 'await' && this.awaitIdentPos === 0)
            this.awaitIdentPos = at.start + 1;

        if(binding && fn.strict && (name === 'eval' || name === 'arguments'))
            this.fail("'" + name + "' cannot be bound in strict mode", at);

        if(!binding && name === 'arguments' && !this.fnArgumentsOK())
            this.fail("'arguments' is not allowed in class field initializers or static blocks", at);
    };

    /*
     * Parser.prototype.fnArgumentsOK
     * False inside class field initializers and static blocks, including arrows
     * nested in them.
     */
    Parser.prototype.fnArgumentsOK = function() /*:boolean*/ {
        return this.fn.argumentsOK;
    };

    /*
     * Parser.prototype.identifier
     * Parses an identifier reference or binding identifier.
     */
    Parser.prototype.identifier = function(binding /*:boolean*/) /*:object*/ {
        var token = this.peek()
            , node;

        if(token.type !== 'name')
            this.unexpected(token, "Expected an identifier");

        this.checkIdentifier(token.value, token, binding);
        this.advance();
        node = this.begin(token);
        node.name = token.value;

        return this.finish(node, 'Identifier');
    };

    /*
     * Parser.prototype.identifierName
     * Any IdentifierName, reserved words included (property names, labels after '.').
     */
    Parser.prototype.identifierName = function() /*:object*/ {
        var token = this.peek()
            , node;

        if(token.type !== 'name')
            this.unexpected(token, "Expected a name");

        this.advance();
        node = this.begin(token);
        node.name = token.value;

        if(own(KEYWORDS, token.value))
            this.feature('keyword-properties', token);

        return this.finish(node, 'Identifier');
    };

    /*
     * Parser.prototype.privateName
     * A #name, which must be declared by an enclosing class body; checked when the
     * outermost class body ends.
     */
    Parser.prototype.privateName = function() /*:object*/ {
        var token = this.peek()
            , node, id;

        if(token.type !== 'private')
            this.unexpected(token, "Expected a private name");

        if(!this.privates.length)
            this.fail("Private name #" + token.value + " is not inside a class", token);

        this.advance();
        this.feature('class-fields', token);
        this.privates[this.privates.length - 1].used.push(token);
        node = this.begin(token);
        id   = this.begin(token);
        id.name = token.value;
        node.id = this.finish(id, 'Identifier');

        return this.finish(node, 'PrivateName');
    };

    // -- Programs and directives --

    /*
     * Parser.prototype.parseProgram
     * Program → directive prologue (flags, "use strict"), then statements; in a
     * Module, import and export declarations as well.
     */
    Parser.prototype.parseProgram = function() /*:object*/ {
        var first = this.peek()
            , node  = this.begin(first)
            , body;

        this.enterFunction(this.module ? 'module' : 'script', false, false);
        this.fn.strict = this.module || this.caller.use.strict === true;
        body = this.parseBody(true, function(parser) {
            return parser.peek().type === 'eof';
        });

        node.body       = body;
        node.sourceType = this.module ? 'module' : 'script';
        node.strict     = this.fn.strict;
        node.flags      = this.flags;
        node.features   = this.features;
        node.comments   = this.lexer.comments;
        node.start      = 0;
        node.line       = 1;
        node.column     = 1;
        this.exitFunction();
        this.prev = this.peek();

        return this.finish(node, 'Program');
    };

    /*
     * Parser.prototype.parseBody
     * A statement list with a directive prologue (a Program or a function body).
     * At the top of a Program, prologue strings may also be flags (GRAMMAR.md §4).
     * Stops when `done` returns true.
     */
    Parser.prototype.parseBody = function(isProgram /*:boolean*/, done /*:function*/) /*:Array*/ {
        var body       = []
            , prologue   = true
            , directives = []
            , statement, token;

        statements: while(!done(this)) {
            token     = this.token(true);
            statement = this.parseStatementListItem(isProgram);

            if(prologue && statement.type === 'ExpressionStatement' && statement.expression.type === 'StringLiteral' && !statement.expression.parenthesized && this.isDirectiveStatement(statement)) {
                statement.directive = statement.expression.raw.slice(1, -1);
                directives.push(statement);
                this.directive(statement, directives, isProgram);
            } else {
                if(prologue && isProgram)
                    this.finishFlags();

                prologue = false;
                this.checkMisplacedFlag(statement);
            }

            body.push(statement);
        }

        if(prologue && isProgram)
            this.finishFlags();

        return body;
    };

    /*
     * Parser.prototype.isDirectiveStatement
     * A directive is exactly one string literal followed by ';' or an inserted
     * semicolon — `"a" + b;` is an ordinary expression statement.
     */
    Parser.prototype.isDirectiveStatement = function(statement /*:object*/) /*:boolean*/ {
        return statement.expression.end === statement.end
            || /^\s*;?$/.test(this.source.slice(statement.expression.end, statement.end));
    };

    /*
     * Parser.prototype.directive
     * Applies one prologue directive: "use strict" switches modes (and rejects
     * octal escapes in the directives before it, §11.2.1); at the top of a Program,
     * "use NAME" / "ban NAME" set flags; in a function, flag-shaped directives
     * other than "use strict" and foreign ones are errors.
     */
    Parser.prototype.directive = function(statement /*:object*/, directives /*:Array*/, isProgram /*:boolean*/) /*:void*/ {
        var text  = statement.directive
            , words = /^(use|ban) ([a-z][a-z0-9-]*)$/.exec(text);

        if(text === 'use strict') {
            if(this.fn.simpleParams === false)
                this.fail("\"use strict\" is not allowed in a function with non-simple parameters", statement);

            if(!this.fn.strict)
                this.setStrict();

            for(var index = 0; index < directives.length; ++index)
                if(directives[index].expression.octal)
                    this.fail("Octal escape sequences are not allowed in strict mode", directives[index]);

            if(isProgram)
                this.setFlag('use', 'strict', statement);

            return;
        }

        if(words == null || own(FOREIGN_DIRECTIVES, text))
            return;

        if(!isProgram) {
            if(own(FLAG_WORDS, words[2]))
                this.fail("Flags belong at the top of the file, not in a function (GRAMMAR.md §4)", statement);

            return;
        }

        if(!own(FLAG_WORDS, words[2]))
            this.fail("Unknown flag \"" + text + "\"", statement);

        if(FLAG_WORDS[words[2]] !== 'both' && FLAG_WORDS[words[2]] !== words[1])
            this.fail("\"" + text + "\" is not a flag; did you mean \"" + FLAG_WORDS[words[2]] + " " + words[2] + "\"?", statement);

        this.setFlag(words[1], words[2], statement);
    };

    /*
     * Parser.prototype.setFlag
     * Records one file flag, rejecting a name that is both used and banned.
     */
    Parser.prototype.setFlag = function(word /*:string*/, name /*:string*/, at /*:object*/) /*:void*/ {
        var other = word === 'use' ? 'ban' : 'use';

        if(own(this.flags[other], name))
            this.fail("Flag \"" + name + "\" is both used and banned", at);

        this.flags[word][name] = true;

        if(name === 'module' && !this.module)
            throw { restartAsModule: true };

        this.applyBans();
        this.relex();
    };

    /*
     * Parser.prototype.finishFlags
     * At the end of the prologue: a caller option that contradicts a file flag is a
     * TypeError naming both (CONTRACT.md §4).
     */
    Parser.prototype.finishFlags = function() /*:void*/ {
        var words = ['use', 'ban'];

        if(this.flagsDone)
            return;

        this.flagsDone = true;

        for(var index = 0; index < 2; ++index) {
            var word  = words[index]
                , other = words[1 - index];

            for(var name in this.caller[word])
                if(own(this.caller[word], name) && own(this.flags[other], name))
                    throw inputError(TypeError, ["The caller's '", word, " ", name, "' option contradicts the file's \"", other, " ", name, "\" flag"].join(''), null, null, null, null);
        }
    };

    /*
     * Parser.prototype.checkMisplacedFlag
     * A flag after the first statement would be a silent no-op, so a string
     * statement naming a known flag there is an error (GRAMMAR.md §4). "use strict"
     * and unknown names are ordinary, harmless strings.
     */
    Parser.prototype.checkMisplacedFlag = function(statement /*:object*/) /*:void*/ {
        var words;

        if(statement.type !== 'ExpressionStatement' || statement.expression.type !== 'StringLiteral' || statement.expression.parenthesized)
            return;

        words = /^(use|ban) ([a-z][a-z0-9-]*)$/.exec(statement.expression.raw.slice(1, -1));

        if(words != null && words[2] !== 'strict' && own(FLAG_WORDS, words[2]))
            this.fail("Flags must come before the first statement (GRAMMAR.md §4)", statement);
    };

    // -- Statements --

    /*
     * Parser.prototype.parseStatementListItem
     * A statement or a declaration (function, class, let, const, using; import and
     * export at the top of a Module).
     */
    Parser.prototype.parseStatementListItem = function(topLevel /*:boolean*/) /*:object*/ {
        var token = this.token(true)
            , next;

        // ESX proposal (decorators): a decorated class declaration.
        if(token.type === 'punct' && token.value === '@')
            return this.parseDecoratedClass(true, false);

        if(token.type === 'name' && !token.escaped) {
            switch(token.value) {
                case 'function': {
                    return this.parseFunction(true, false, false)
                } break;

                case 'class': {
                    return this.parseClass(true)
                } break;

                case 'const': {
                    return this.parseVariableStatement('const')
                } break;

                case 'let': {
                    if(this.isLetDeclaration())
                        return this.parseVariableStatement('let');
                } break;

                case 'async': {
                    next = this.lookahead();

                    if(next.type === 'name' && next.value === 'function' && !next.escaped && !next.nl)
                        return this.parseAsyncFunctionStatement();
                } break;

                case 'using':
                case 'await': {
                    if(this.isUsingDeclaration())
                        return this.parseUsingStatement();
                } break;

                case 'import': {
                    next = this.lookahead();

                    if(!(next.type === 'punct' && (next.value === '(' || next.value === '.'))) {
                        if(!this.module || !topLevel)
                            this.restartOrFail(token, "'import' declarations are only allowed at the top level of a module");

                        return this.parseImport();
                    }
                } break;

                case 'export': {
                    if(!this.module || !topLevel)
                        this.restartOrFail(token, "'export' declarations are only allowed at the top level of a module");

                    return this.parseExport();
                } break;
            } // :switch token.value
        }

        return this.parseStatement('list');
    };

    /*
     * Parser.prototype.restartOrFail
     * An import/export declaration in Script code: if this is the top level of a
     * Script parsed by goal detection, the file is a Module (GRAMMAR.md §3), so
     * parsing restarts; otherwise it is a SyntaxError.
     */
    Parser.prototype.restartOrFail = function(token /*:object*/, message /*:string*/) /*:void*/ {
        if(!this.module && this.detecting && this.fn.kind === 'script' && this.fn.outer == null)
            throw { restartAsModule: true };

        this.fail(message, token);
    };

    /*
     * Parser.prototype.isLetDeclaration
     * `let` starts a declaration when an identifier, '[' or '{' follows (§14.3.1);
     * otherwise, in sloppy code, it is an identifier.
     */
    Parser.prototype.isLetDeclaration = function() /*:boolean*/ {
        var next = this.lookahead();

        if(next.type === 'punct')
            return next.value === '[' || next.value === '{';

        if(next.type !== 'name')
            return false;

        // `let` followed by a keyword on the next line is an identifier statement
        // (`let \n if (x)`), except for the words a binding may use.
        if(own(KEYWORDS, next.value) && !next.escaped)
            return false;

        return true;
    };

    /*
     * Parser.prototype.isUsingDeclaration
     * `using x` and `await using x`, with no line break between the words and the
     * binding (GRAMMAR.md §6.2). Anything else is an ordinary use of the name.
     */
    Parser.prototype.isUsingDeclaration = function() /*:boolean*/ {
        var token = this.peek()
            , next  = this.lookahead()
            , third;

        if(token.value === 'using')
            return next.type === 'name' && !next.nl && !(next.value === 'in' || next.value === 'of' && !next.escaped) && !own(KEYWORDS, next.value);

        if(!this.inAsync() || next.type !== 'name' || next.value !== 'using' || next.escaped || next.nl)
            return false;

        third = this.lexer.next({ pos: next.end, line: next.endLine, lineStart: next.endLineStart }, false);

        return third.type === 'name' && !third.nl && !own(KEYWORDS, third.value);
    };

    /*
     * Parser.prototype.parseStatement
     * One statement. `context` is 'list' in statement lists, 'body' for the body of
     * if / loops / labels, where declarations are not allowed (Annex B lets a
     * sloppy-mode `if` and label hold a plain function declaration).
     */
    Parser.prototype.parseStatement = function(context /*:string*/) /*:object*/ {
        var token = this.token(true)
            , next;

        if(token.type === 'punct') {
            if(token.value === '{')
                return this.parseBlock();

            if(token.value === ';') {
                this.advance();

                return this.finish(this.begin(token), 'EmptyStatement');
            }
        }

        if(token.type === 'name' && !token.escaped) {
            switch(token.value) {
                case 'var': {
                    return this.parseVariableStatement('var')
                } break;

                case 'if': {
                    return this.parseIf()
                } break;

                case 'for': {
                    return this.parseFor()
                } break;

                case 'while': {
                    return this.parseWhile()
                } break;

                case 'do': {
                    return this.parseDoWhile()
                } break;

                case 'return': {
                    return this.parseReturn()
                } break;

                case 'break':
                case 'continue': {
                    return this.parseJump(token.value)
                } break;

                case 'throw': {
                    return this.parseThrow()
                } break;

                case 'try': {
                    return this.parseTry()
                } break;

                case 'switch': {
                    return this.parseSwitch()
                } break;

                case 'with': {
                    return this.parseWith()
                } break;

                case 'debugger': {
                    this.advance();
                    this.semicolon();

                    return this.finish(this.begin(token), 'DebuggerStatement');
                } break;

                case 'function': {
                    if(context !== 'list')
                        this.fail("A function declaration is not allowed here", token);
                } break;

                case 'class': {
                    this.fail("A class declaration is not allowed here", token)
                } break;

                case 'const': {
                    this.fail("A lexical declaration is not allowed here", token)
                } break;

                case 'let': {
                    next = this.lookahead();

                    // ExpressionStatement lookahead ∉ { let [ } (§14.5).
                    if(next.type === 'punct' && next.value === '[')
                        this.fail("A lexical declaration is not allowed here", token);
                } break;

                case 'import': {
                    next = this.lookahead();

                    if(!(next.type === 'punct' && (next.value === '(' || next.value === '.')))
                        this.fail("'import' declarations are only allowed at the top level of a module", token);
                } break;

                case 'export': {
                    this.fail("'export' declarations are only allowed at the top level of a module", token)
                } break;

                case 'async': {
                    next = this.lookahead();

                    if(next.type === 'name' && next.value === 'function' && !next.nl)
                        this.fail("An async function declaration is not allowed here", token);
                } break;
            } // :switch token.value

            next = this.lookahead();

            if(next.type === 'punct' && next.value === ':' && token.type === 'name')
                return this.parseLabeled();
        } else if(token.type === 'name') {
            next = this.lookahead();

            if(next.type === 'punct' && next.value === ':')
                return this.parseLabeled();
        }

        return this.parseExpressionStatement();
    };

    /*
     * Parser.prototype.parseExpressionStatement
     */
    Parser.prototype.parseExpressionStatement = function() /*:object*/ {
        var token = this.token(true)
            , node  = this.begin(token);

        node.expression = this.parseExpression(false);
        this.semicolon();

        return this.finish(node, 'ExpressionStatement');
    };

    /*
     * Parser.prototype.parseBlock
     */
    Parser.prototype.parseBlock = function() /*:object*/ {
        var token = this.expect('{')
            , node  = this.begin(token);

        node.body = [];
        ++this.blockLevel;

        while(!this.eat('}'))
            node.body.push(this.parseStatementListItem(false));

        --this.blockLevel;

        return this.finish(node, 'BlockStatement');
    };

    /*
     * Parser.prototype.parseVariableStatement
     * var / let / const declarations as a statement.
     */
    Parser.prototype.parseVariableStatement = function(kind /*:string*/) /*:object*/ {
        var token = this.advance()
            , node  = this.parseDeclarations(token, kind, false);

        this.semicolon();

        return this.finish(node, 'VariableDeclaration');
    };

    /*
     * Parser.prototype.parseDeclarations
     * The declarator list after var / let / const / using. `inFor` relaxes the
     * initializer requirement, which the for-statement checks itself.
     */
    Parser.prototype.parseDeclarations = function(token /*:object*/, kind /*:string*/, inFor /*:boolean*/) /*:object*/ {
        var node = this.begin(token)
            , declarator, id;

        if(kind !== 'var')
            this.feature(kind === 'using' || kind === 'await using' ? 'using' : 'let-const', token);

        node.kind = kind;
        node.declarations = [];

        declarators: while(true) {
            declarator = this.begin(this.peek());

            if(kind === 'using' || kind === 'await using') {
                declarator.id = this.identifier(true);
            } else {
                declarator.id = this.parseBindingTarget();
            }

            id = declarator.id;

            if((kind === 'let' || kind === 'const') && id.type === 'Identifier' && id.name === 'let')
                this.fail("'let' cannot be the name of a lexical binding", id);

            declarator.init = null;

            if(this.eat('=')) {
                declarator.init = this.parseAssign(inFor);
            } else if(!inFor) {
                if(kind === 'const' || kind === 'using' || kind === 'await using')
                    this.fail("Missing initializer in " + kind + " declaration", id);

                if(id.type !== 'Identifier')
                    this.fail("Missing initializer in destructuring declaration", id);
            }

            node.declarations.push(this.finish(declarator, 'VariableDeclarator'));

            if(!this.eat(','))
                break declarators;
        }

        return node;
    };

    /*
     * Parser.prototype.parseUsingStatement
     * `using x = …;` and `await using x = …;` (GRAMMAR.md §6.2). Using declarations
     * are not allowed at the top level of a Script.
     */
    Parser.prototype.parseUsingStatement = function() /*:object*/ {
        var token = this.peek()
            , kind  = 'using'
            , node;

        if(this.fn.kind === 'script' && this.fn.outer == null && this.blockLevel === 0)
            this.fail("'using' declarations are not allowed at the top level of a script", token);

        if(token.value === 'await') {
            this.advance();
            kind = 'await using';
        }

        this.advance();
        node = this.parseDeclarations(token, kind, false);
        this.semicolon();

        return this.finish(node, 'VariableDeclaration');
    };

    /*
     * Parser.prototype.parseIf
     */
    Parser.prototype.parseIf = function() /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token);

        this.expect('(');
        node.test = this.parseExpression(false);
        this.expect(')');
        node.consequent = this.parseSubstatement(true);
        node.alternate  = this.eatName('else') ? this.parseSubstatement(true) : null;

        return this.finish(node, 'IfStatement');
    };

    /*
     * Parser.prototype.parseSubstatement
     * The body of an if, a loop or a label. Annex B (§B.3.3) allows a plain
     * function declaration as the body of a sloppy-mode `if` or label.
     */
    Parser.prototype.parseSubstatement = function(annexFunction /*:boolean*/) /*:object*/ {
        var token = this.token(true);

        if(annexFunction && token.type === 'name' && token.value === 'function' && !token.escaped && !this.fn.strict) {
            var declaration = this.parseFunction(true, false, false);

            if(declaration.generator || declaration.async)
                this.fail("A generator or async function declaration is not allowed here", declaration);

            return declaration;
        }

        return this.parseStatement('body');
    };

    /*
     * Parser.prototype.parseLoopBody
     * A loop body, with the loop recorded so `continue` may target it.
     */
    Parser.prototype.parseLoopBody = function() /*:object*/ {
        var body;

        this.fn.labels.push({ name: null, kind: 'loop' });
        body = this.parseStatement('body');
        this.fn.labels.pop();

        return body;
    };

    /*
     * Parser.prototype.parseWhile / parseDoWhile
     */
    Parser.prototype.parseWhile = function() /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token);

        this.expect('(');
        node.test = this.parseExpression(false);
        this.expect(')');
        node.body = this.parseLoopBody();

        return this.finish(node, 'WhileStatement');
    };

    Parser.prototype.parseDoWhile = function() /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token);

        node.body = this.parseLoopBody();
        this.expectName('while');
        this.expect('(');
        node.test = this.parseExpression(false);
        this.expect(')');

        // A semicolon is inserted after do-while even without a line break (§12.10.1).
        this.eat(';');

        return this.finish(node, 'DoWhileStatement');
    };

    /*
     * Parser.prototype.parseFor
     * for(;;), for-in, for-of and for-await-of, with var / let / const / using
     * heads or an assignment target (§14.7.4, §14.7.5).
     */
    Parser.prototype.parseFor = function() /*:object*/ {
        var token   = this.advance()
            , node    = this.begin(token)
            , isAwait = false
            , init    = null
            , head, kind, next, startToken, refs;

        if(this.isName('await')) {
            if(!this.inAsync())
                this.unexpected(this.peek());

            this.feature('async', this.peek());
            this.advance();
            isAwait = true;
        }

        this.expect('(');
        head = this.token(true);

        if(this.is(';')) {
            if(isAwait)
                this.unexpected(head);

            return this.parseForRest(node, null);
        }

        if(head.type === 'name' && !head.escaped) {
            kind = null;

            if(head.value === 'var' || head.value === 'const') {
                kind = head.value;
            } else if(head.value === 'let') {
                next = this.lookahead();

                if((next.type === 'name' && !(next.value === 'in' || next.value === 'of') ) || (next.type === 'punct' && (next.value === '[' || next.value === '{')))
                    kind = 'let';
            } else if((head.value === 'using' || head.value === 'await') && this.isUsingDeclaration()) {
                kind = head.value === 'await' ? 'await using' : 'using';
            }

            if(kind != null) {
                if(kind === 'await using')
                    this.advance();

                this.advance();
                init = this.parseDeclarations(head, kind, true);
                this.finish(init, 'VariableDeclaration');

                if((this.isName('of') || this.isName('in')) && init.declarations.length === 1) {
                    var isOf        = this.isName('of')
                        , declarator  = init.declarations[0];

                    if(declarator.init != null) {
                        // Annex B (§B.3.5): `for (var x = 1 in o)` in sloppy code with a plain name.
                        if(isOf || kind !== 'var' || this.fn.strict || declarator.id.type !== 'Identifier')
                            this.fail("A for-" + (isOf ? "of" : "in") + " loop variable cannot have an initializer", declarator);
                    }

                    if((kind === 'using' || kind === 'await using') && !isOf)
                        this.fail("'using' declarations are not allowed in for-in heads", head);

                    return this.parseForInOf(node, init, isOf, isAwait);
                }

                if(isAwait)
                    this.unexpected(this.peek(), "Expected 'of'");

                checks: for(var index = 0; index < init.declarations.length; ++index) {
                    var item = init.declarations[index];

                    if(item.init == null && (kind === 'const' || kind === 'using' || kind === 'await using' || item.id.type !== 'Identifier'))
                        this.fail("Missing initializer in " + kind + " declaration", item);
                }

                return this.parseForRest(node, init);
            }
        }

        // An expression or an assignment target.
        startToken = head;
        refs = { shorthandAssign: null, trailingComma: null, doubleProto: null };
        init = this.parseExpression(true, refs);

        if(this.isName('of') || this.isName('in')) {
            var isOfLoop = this.isName('of');

            if(isOfLoop && startToken.type === 'name' && !startToken.escaped && (startToken.value === 'let' || (startToken.value === 'async' && init.type === 'Identifier' && init.name === 'async' && !isAwait)))
                this.fail("The left side of a for-of loop may not start with '" + startToken.value + "'", startToken);

            init = this.toAssignable(init, false, true);
            this.checkAssignTarget(init, false);

            return this.parseForInOf(node, init, isOfLoop, isAwait);
        }

        this.checkCover(refs);

        if(isAwait)
            this.unexpected(this.peek(), "Expected 'of'");

        return this.parseForRest(node, init);
    };

    /*
     * Parser.prototype.parseForRest
     * The `; test; update) body` part of a classic for statement.
     */
    Parser.prototype.parseForRest = function(node /*:object*/, init /*:?object*/) /*:object*/ {
        node.init = init;
        this.expect(';');
        node.test = this.is(';') ? null : this.parseExpression(false);
        this.expect(';');
        node.update = this.is(')') ? null : this.parseExpression(false);
        this.expect(')');
        node.body = this.parseLoopBody();

        return this.finish(node, 'ForStatement');
    };

    /*
     * Parser.prototype.parseForInOf
     * The rest of a for-in or for-of loop. A for-of right side is an
     * AssignmentExpression; a for-in right side is an Expression.
     */
    Parser.prototype.parseForInOf = function(node /*:object*/, left /*:object*/, isOf /*:boolean*/, isAwait /*:boolean*/) /*:object*/ {
        this.advance();
        node.left  = left;
        node.right = isOf ? this.parseAssign(false) : this.parseExpression(false);
        this.expect(')');
        node.body  = this.parseLoopBody();

        if(isOf) {
            this.feature('for-of', node);
            node['await'] = isAwait;

            return this.finish(node, 'ForOfStatement');
        }

        return this.finish(node, 'ForInStatement');
    };

    /*
     * Parser.prototype.parseReturn
     */
    Parser.prototype.parseReturn = function() /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token)
            , next;

        if(!this.fn.returnOK)
            this.fail("'return' is only allowed inside a function", token);

        next = this.token(true);
        node.argument = (next.nl || next.type === 'eof' || (next.type === 'punct' && (next.value === ';' || next.value === '}')))
            ? null
            : this.parseExpression(false);
        this.semicolon();

        return this.finish(node, 'ReturnStatement');
    };

    /*
     * Parser.prototype.parseThrow
     * No line break is allowed between `throw` and its expression.
     */
    Parser.prototype.parseThrow = function() /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token)
            , next  = this.token(true);

        if(next.nl)
            this.fail("A line break is not allowed after 'throw'", next);

        node.argument = this.parseExpression(false);
        this.semicolon();

        return this.finish(node, 'ThrowStatement');
    };

    /*
     * Parser.prototype.parseJump
     * break / continue, with an optional label on the same line. A label must name
     * an enclosing statement; `continue` must target a loop (§14.8.1, §14.9.1).
     */
    Parser.prototype.parseJump = function(keyword /*:string*/) /*:object*/ {
        var token  = this.advance()
            , node   = this.begin(token)
            , labels = this.fn.labels
            , next   = this.peek()
            , found  = false;

        node.label = null;

        if(next.type === 'name' && !next.nl && !(own(KEYWORDS, next.value) && !next.escaped))
            node.label = this.identifier(false);

        search: for(var index = labels.length - 1; index >= 0; --index) {
            var entry = labels[index];

            if(node.label == null) {
                if(entry.kind === 'loop' || (keyword === 'break' && entry.kind === 'switch')) {
                    found = true;

                    break search;
                }

                continue search;
            }

            if(entry.name === node.label.name) {
                if(keyword === 'continue' && entry.kind !== 'loop')
                    this.fail("'continue' must target a loop label", node.label);

                found = true;

                break search;
            }
        }

        if(!found)
            this.fail(node.label != null ? "Undefined label '" + node.label.name + "'" : "'" + keyword + "' is not inside a " + (keyword === 'break' ? "loop or switch" : "loop"), token);

        this.semicolon();

        return this.finish(node, keyword === 'break' ? 'BreakStatement' : 'ContinueStatement');
    };

    /*
     * Parser.prototype.parseLabeled
     * `name: statement`. A label applied directly to a loop also lets `continue`
     * target it.
     */
    Parser.prototype.parseLabeled = function() /*:object*/ {
        var token  = this.peek()
            , node   = this.begin(token)
            , labels = this.fn.labels
            , next, kind;

        node.label = this.identifier(false);
        this.expect(':');

        for(var index = 0; index < labels.length; ++index)
            if(labels[index].name === node.label.name)
                this.fail("Label '" + node.label.name + "' is already declared", node.label);

        next = this.token(true);
        kind = (next.type === 'name' && !next.escaped && (next.value === 'for' || next.value === 'while' || next.value === 'do')) ? 'loop' : 'other';

        labels.push({ name: node.label.name, kind: kind });

        if(next.type === 'name' && next.value === 'function' && !next.escaped) {
            if(this.fn.strict)
                this.fail("A labeled function declaration is not allowed in strict mode", next);

            node.body = this.parseSubstatement(true);
        } else {
            // A loop body pushes its own unlabeled entry; nested labels chain to it.
            node.body = this.parseStatement('body');
        }

        labels.pop();

        return this.finish(node, 'LabeledStatement');
    };

    /*
     * Parser.prototype.parseTry
     * try / catch (with an optional binding) / finally.
     */
    Parser.prototype.parseTry = function() /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token)
            , handler;

        node.block     = this.parseBlock();
        node.handler   = null;
        node.finalizer = null;

        if(this.isName('catch')) {
            handler = this.begin(this.advance());
            handler.param = null;

            if(this.eat('(')) {
                handler.param = this.parseBindingTarget();
                this.expect(')');
            } else {
                this.feature('optional-catch', handler);
            }

            handler.body = this.parseBlock();
            node.handler = this.finish(handler, 'CatchClause');
        }

        if(this.eatName('finally'))
            node.finalizer = this.parseBlock();

        if(node.handler == null && node.finalizer == null)
            this.unexpected(this.peek(), "Expected 'catch' or 'finally'");

        return this.finish(node, 'TryStatement');
    };

    /*
     * Parser.prototype.parseSwitch
     */
    Parser.prototype.parseSwitch = function() /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token)
            , sawDefault = false
            , clause, caseToken;

        this.expect('(');
        node.discriminant = this.parseExpression(false);
        this.expect(')');
        this.expect('{');
        node.cases = [];
        this.fn.labels.push({ name: null, kind: 'switch' });
        ++this.blockLevel;

        cases: while(!this.eat('}')) {
            caseToken = this.peek();
            clause    = this.begin(caseToken);

            if(this.eatName('case')) {
                clause.test = this.parseExpression(false);
            } else if(this.eatName('default')) {
                if(sawDefault)
                    this.fail("More than one default clause in a switch", caseToken);

                sawDefault  = true;
                clause.test = null;
            } else {
                this.unexpected(caseToken, "Expected 'case' or 'default'");
            }

            this.expect(':');
            clause.consequent = [];

            consequent: while(!this.is('}') && !this.isName('case') && !this.isName('default')) {
                var item = this.token(true);

                if(item.type === 'name' && !item.escaped && (item.value === 'using' || item.value === 'await') && this.isUsingDeclaration())
                    this.fail("'using' declarations are not allowed directly in a switch case", item);

                clause.consequent.push(this.parseStatementListItem(false));
            }

            node.cases.push(this.finish(clause, 'SwitchCase'));
        }

        --this.blockLevel;
        this.fn.labels.pop();

        return this.finish(node, 'SwitchStatement');
    };

    /*
     * Parser.prototype.parseWith
     * Not allowed in strict code (§14.11.1).
     */
    Parser.prototype.parseWith = function() /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token);

        if(this.fn.strict)
            this.fail("'with' is not allowed in strict mode", token);

        this.expect('(');
        node.object = this.parseExpression(false);
        this.expect(')');
        node.body = this.parseStatement('body');

        return this.finish(node, 'WithStatement');
    };

    // -- Expressions --
    // `noIn` disallows the `in` operator (for-statement heads). `refs` collects
    // positions that are errors in an expression but fine in a destructuring
    // pattern (`{ a = 1 }`, duplicate __proto__), checked once it is known which
    // the text was (§13.2.5.1, §13.15.5.1).

    /*
     * Parser.prototype.newRefs / checkCover
     * A fresh cover-grammar record; raise the first error it holds.
     */
    Parser.prototype.newRefs = function() /*:object*/ {
        return { shorthandAssign: null, doubleProto: null };
    };

    Parser.prototype.checkCover = function(refs /*:object*/) /*:void*/ {
        if(refs.shorthandAssign != null)
            this.fail("Invalid shorthand property initializer", refs.shorthandAssign);

        if(refs.doubleProto != null)
            this.fail("Duplicate __proto__ property in an object literal", refs.doubleProto);
    };

    /*
     * Parser.prototype.parseExpression
     * Expression (§13.16): assignment expressions separated by commas.
     */
    Parser.prototype.parseExpression = function(noIn /*:boolean*/, refs /*:?object*/) /*:object*/ {
        var first = this.parseAssign(noIn, refs)
            , node;

        if(!this.is(','))
            return first;

        node = this.beginAt(first);
        node.expressions = [first];

        while(this.eat(','))
            node.expressions.push(this.parseAssign(noIn, refs));

        return this.finish(node, 'SequenceExpression');
    };

    /*
     * Parser.prototype.parseAssign
     * AssignmentExpression (§13.15), plus yield, arrows (through the cover
     * grammar), the pipe (GRAMMAR.md §6.1), '.=' and '~=' (§6.3, §6.4).
     */
    Parser.prototype.parseAssign = function(noIn /*:boolean*/, refs /*:?object*/) /*:object*/ {
        var token = this.token(true)
            , own_  = refs == null
            , cover = own_ ? this.newRefs() : refs
            , left, operator, node, mark;

        if(this.isName('yield') && this.inGenerator())
            return this.parseYield(noIn);

        mark = { shorthandAssign: cover.shorthandAssign, doubleProto: cover.doubleProto };
        left = this.parseConditional(noIn, cover);

        if(left.type === 'ArrowFunctionExpression' && !left.parenthesized)
            return left;

        operator = this.peek();

        if(operator.type === 'punct' && own(ASSIGNMENT_OPERATORS, operator.value)) {
            if(operator.value === '=') {
                left = this.toAssignable(left, false, true);

                // The text was a pattern, so its cover-grammar positions were fine.
                if(cover.shorthandAssign != null && cover.shorthandAssign.start >= left.start)
                    cover.shorthandAssign = mark.shorthandAssign;

                if(cover.doubleProto != null && cover.doubleProto.start >= left.start)
                    cover.doubleProto = mark.doubleProto;
            } else {
                this.checkSimpleTarget(left, !(operator.value === '&&=' || operator.value === '||=' || operator.value === '??='));

                if(operator.value === '&&=' || operator.value === '||=' || operator.value === '??=')
                    this.feature('logical-assignment', operator);

                if(operator.value === '**=')
                    this.feature('exponent', operator);
            }

            if(own_)
                this.checkCover(cover);

            this.advance();
            node = this.beginAt(left);
            node.operator = operator.value;
            node.left     = left;
            node.right    = this.parseAssign(noIn);

            return this.finish(node, 'AssignmentExpression');
        }

        if(own_)
            this.checkCover(cover);

        if(operator.type === 'punct' && operator.value === '.=')
            return this.parseDotAssign(left, operator);

        if(operator.type === 'punct' && operator.value === '~=')
            return this.parseRawAssign(left, operator);

        if(operator.type === 'punct' && operator.value === '|>')
            return this.parsePipe(left, noIn);

        return left;
    };

    /*
     * Parser.prototype.parsePipe
     * `head |> body |> body …` (GRAMMAR.md §6.1): left-associative, each body a
     * ConditionalExpression that must use its own topic.
     */
    Parser.prototype.parsePipe = function(head /*:object*/, noIn /*:boolean*/) /*:object*/ {
        var node, topic, operator;

        pipes: while(this.is('|>')) {
            operator = this.advance();
            this.feature('pipeline', operator);

            topic = { used: false, depth: this.depth };
            this.topics.push(topic);
            node = this.beginAt(head);
            node.operator = '|>';
            node.left     = head;
            node.right    = this.parseConditional(noIn, null);
            this.topics.pop();

            if(!topic.used)
                this.fail("A pipe body must use the topic '%'", node.right);

            head = this.finish(node, 'BinaryExpression');
        }

        return head;
    };

    /*
     * Parser.prototype.parseDotAssign
     * `target .= tail` (GRAMMAR.md §6.3). The tail is a member/call chain whose
     * innermost object is a DotAssignBase placeholder for the target's value.
     */
    Parser.prototype.parseDotAssign = function(left /*:object*/, operator /*:object*/) /*:object*/ {
        var node = this.beginAt(left)
            , base, first, name;

        this.feature('dot-assign', operator);
        this.checkSimpleTarget(left);
        this.advance();

        base = this.begin(this.peek());
        this.finish(base, 'DotAssignBase');
        base.end = base.start;

        first = this.beginAt(base);
        first.object   = base;
        first.computed = false;
        name = this.peek();

        if(name.type === 'private')
            first.property = this.privateName();
        else if(name.type === 'name')
            first.property = this.identifierName();
        else
            this.unexpected(name, "Expected a member name after '.='");

        this.finish(first, 'MemberExpression');

        node.operator = '.=';
        node.left     = left;
        node.right    = this.parseSubscripts(first, false);

        return this.finish(node, 'AssignmentExpression');
    };

    /*
     * Parser.prototype.parseRawAssign
     * `target ~= "raw text"` (GRAMMAR.md §6.4): an ordinary assignment of a string
     * whose text is exactly what was written.
     */
    Parser.prototype.parseRawAssign = function(left /*:object*/, operator /*:object*/) /*:object*/ {
        var node = this.beginAt(left)
            , token, literal;

        this.feature('raw-assign', operator);
        this.checkSimpleTarget(left);
        this.advance();

        token = this.lexer.readRawString(this.state);
        this.prev  = token;
        this.state = { pos: token.end, line: token.endLine, lineStart: token.endLineStart };
        this.tok   = null;

        literal = this.begin(token);
        literal.value     = token.value;
        literal.raw       = token.raw;
        literal.rawString = true;
        this.finish(literal, 'StringLiteral');

        node.operator = '=';
        node.left     = left;
        node.right    = literal;

        return this.finish(node, 'AssignmentExpression');
    };

    /*
     * Parser.prototype.parseYield
     * `yield`, `yield expr`, `yield* expr` (§15.5). Not allowed in parameters.
     */
    Parser.prototype.parseYield = function(noIn /*:boolean*/) /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token)
            , next;

        if(this.yieldPos === 0)
            this.yieldPos = token.start + 1;

        if(this.fn.inParams)
            this.fail("'yield' is not allowed in parameters", token);

        node.delegate = false;
        node.argument = null;
        next = this.token(true);

        if(!next.nl && next.type === 'punct' && next.value === '*') {
            this.advance();
            node.delegate = true;
            node.argument = this.parseAssign(noIn);
        } else if(!next.nl && this.startsExpression(next)) {
            node.argument = this.parseAssign(noIn);
        }

        return this.finish(node, 'YieldExpression');
    };

    /*
     * Parser.prototype.startsExpression
     * Whether a token can begin an expression (so `yield` takes it as an argument).
     */
    Parser.prototype.startsExpression = function(token /*:object*/) /*:boolean*/ {
        if(token.type === 'eof')
            return false;

        if(token.type !== 'punct')
            return !(token.type === 'name' && !token.escaped && (token.value === 'in' || token.value === 'of' || token.value === 'instanceof'));

        return own(wordSet('( [ { + - ! ~ ++ -- / /= ` % ...'), token.value);
    };

    /*
     * Parser.prototype.parseConditional
     * `test ? consequent : alternate` (§13.14).
     */
    Parser.prototype.parseConditional = function(noIn /*:boolean*/, refs /*:?object*/) /*:object*/ {
        var test = this.parseBinary(noIn, refs)
            , node;

        if(test.type === 'ArrowFunctionExpression' && !test.parenthesized)
            return test;

        if(!this.is('?'))
            return test;

        this.advance();
        node = this.beginAt(test);
        node.test       = test;
        node.consequent = this.parseAssign(false);
        this.expect(':');
        node.alternate  = this.parseAssign(noIn);

        return this.finish(node, 'ConditionalExpression');
    };

    /*
     * Parser.prototype.parseBinary
     * Binary and logical operators by precedence climbing. `#x in o` (§13.10) is
     * handled at the start of an operand.
     */
    Parser.prototype.parseBinary = function(noIn /*:boolean*/, refs /*:?object*/) /*:object*/ {
        var left;

        if(this.peek().type === 'private') {
            left = this.privateName();

            if(!this.isName('in'))
                this.unexpected(this.peek(), "Expected 'in' after a private name");

            return this.parseBinaryRest(left, -1, noIn);
        }

        left = this.parseUnary(refs);

        if(left.type === 'ArrowFunctionExpression' && !left.parenthesized)
            return left;

        return this.parseBinaryRest(left, -1, noIn);
    };

    /*
     * Parser.prototype.binaryOperator
     * The current token as a binary operator, or null.
     */
    Parser.prototype.binaryOperator = function(noIn /*:boolean*/) /*:?string*/ {
        var token = this.peek();

        if(token.type === 'punct' && own(BINARY_PRECEDENCE, token.value))
            return token.value;

        if(token.type === 'name' && !token.escaped && (token.value === 'instanceof' || (token.value === 'in' && !noIn)))
            return token.value;

        return null;
    };

    /*
     * Parser.prototype.parseBinaryRest
     * Folds operators above `minimum` precedence onto `left`. `**` is right-
     * associative and its left operand may not be an unparenthesized unary
     * expression (§13.6); `??` may not be mixed with `||` or `&&` (§13.13).
     */
    Parser.prototype.parseBinaryRest = function(left /*:object*/, minimum /*:number*/, noIn /*:boolean*/) /*:object*/ {
        var operator, precedence, token, right, node, rightStart;

        operators: while(true) {
            operator = this.binaryOperator(noIn);

            if(operator == null)
                break operators;

            precedence = BINARY_PRECEDENCE[operator];

            if(precedence <= minimum)
                break operators;

            token = this.advance();

            if(operator === '**') {
                this.feature('exponent', token);

                if(!left.parenthesized && (left.type === 'UnaryExpression' || left.type === 'AwaitExpression'))
                    this.fail("A unary expression cannot be the left operand of '**'; add parentheses", left);
            }

            if(operator === '??')
                this.feature('nullish', token);

            if(left.type === 'PrivateName' && operator !== 'in')
                this.fail("A private name can only appear before 'in'", left);

            rightStart = this.peek();

            if(rightStart.type === 'private') {
                right = this.privateName();

                if(!this.isName('in'))
                    this.unexpected(this.peek(), "Expected 'in' after a private name");
            } else {
                right = this.parseUnary(null);
            }

            right = this.parseBinaryRest(right, operator === '**' ? precedence - 1 : precedence, noIn);
            node  = this.beginAt(left);
            node.operator = operator;
            node.left     = left;
            node.right    = right;

            if(operator === '||' || operator === '&&' || operator === '??') {
                this.checkCoalesceMix(node);
                left = this.finish(node, 'LogicalExpression');
            } else {
                left = this.finish(node, 'BinaryExpression');
            }
        }

        return left;
    };

    /*
     * Parser.prototype.checkCoalesceMix
     * `a ?? b || c` and friends need parentheses (§13.13 early errors).
     */
    Parser.prototype.checkCoalesceMix = function(node /*:object*/) /*:void*/ {
        var sides = [node.left, node.right];

        for(var index = 0; index < 2; ++index) {
            var side = sides[index];

            if(side.type !== 'LogicalExpression' || side.parenthesized)
                continue;

            if((node.operator === '??') !== (side.operator === '??'))
                this.fail("'??' cannot be mixed with '||' or '&&' without parentheses", side);
        }
    };

    /*
     * Parser.prototype.parseUnary
     * Prefix operators, await, and postfix ++/-- (§13.4, §13.5, §15.8).
     */
    Parser.prototype.parseUnary = function(refs /*:?object*/) /*:object*/ {
        var token = this.token(true)
            , node, argument, next;

        if(token.type === 'name' && token.value === 'await' && !token.escaped && (this.inAsync() || (this.module && this.fn.kind === 'module')))
            return this.parseAwait();

        // ESX proposal (throw expressions, TC39 stage 2): `throw` UnaryExpression
        // is a UnaryExpression; a statement that starts with `throw` stays a
        // ThrowStatement, since the statement parser sees it first.
        if(token.type === 'name' && token.value === 'throw' && !token.escaped) {
            this.feature('throw-expressions', token);
            this.advance();
            node = this.begin(token);
            node.argument = this.parseUnary(null);
            next = this.peek();

            if((next.type === 'punct' || next.type === 'name') && own(THROW_INVALID_AFTER, next.value) && !next.escaped)
                this.fail("A throw expression followed by '" + next.value + "' must be parenthesized", next);

            return this.finish(node, 'ThrowExpression');
        }

        if((token.type === 'punct' && own(wordSet('! ~ + - ++ --'), token.value)) || (token.type === 'name' && !token.escaped && own(wordSet('typeof void delete'), token.value))) {
            this.advance();
            node = this.begin(token);
            argument = this.parseUnary(null);

            if(token.value === '++' || token.value === '--') {
                this.checkSimpleTarget(argument, true);
                node.operator = token.value;
                node.prefix   = true;
                node.argument = argument;

                return this.finish(node, 'UpdateExpression');
            }

            if(token.value === 'delete') {
                if(this.fn.strict && argument.type === 'Identifier')
                    this.fail("Deleting a plain name is not allowed in strict mode", argument);

                if((argument.type === 'MemberExpression' || argument.type === 'OptionalMemberExpression') && argument.property.type === 'PrivateName')
                    this.fail("Private fields cannot be deleted", argument);
            }

            node.operator = token.value;
            node.prefix   = true;
            node.argument = argument;

            return this.finish(node, 'UnaryExpression');
        }

        argument = this.parseSubscriptExpression(refs);

        if(argument.type === 'ArrowFunctionExpression' && !argument.parenthesized)
            return argument;

        next = this.peek();

        if(next.type === 'punct' && (next.value === '++' || next.value === '--') && !next.nl) {
            this.checkSimpleTarget(argument, true);
            this.advance();
            node = this.beginAt(argument);
            node.operator = next.value;
            node.prefix   = false;
            node.argument = argument;

            return this.finish(node, 'UpdateExpression');
        }

        return argument;
    };

    /*
     * Parser.prototype.parseAwait
     * `await expr` (§15.8). Not allowed in parameters; at the top of a Module it
     * is top-level await.
     */
    Parser.prototype.parseAwait = function() /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token);

        if(this.awaitPos === 0)
            this.awaitPos = token.start + 1;

        if(this.fn.inParams)
            this.fail("'await' is not allowed in parameters", token);

        if(this.fn.kind === 'module')
            this.feature('top-level-await', token);
        else
            this.feature('async', token);

        node.argument = this.parseUnary(null);

        return this.finish(node, 'AwaitExpression');
    };

    /*
     * Parser.prototype.parseSubscriptExpression
     * A primary expression followed by member accesses, calls, optional chains and
     * tagged templates.
     */
    Parser.prototype.parseSubscriptExpression = function(refs /*:?object*/) /*:object*/ {
        var base = this.parsePrimary(refs);

        if(base.type === 'ArrowFunctionExpression' && !base.parenthesized)
            return base;

        return this.parseSubscripts(base, false);
    };

    /*
     * Parser.prototype.parseSubscripts
     * The member / call / optional-chain / tagged-template suffixes after `base`
     * (§13.3). Inside an optional chain every link is an Optional* node; the
     * chain ends at the end of the suffixes or at parentheses (GRAMMAR.md §8).
     * `noCalls` stops at the first '(' (the callee of `new`).
     */
    Parser.prototype.parseSubscripts = function(base /*:object*/, noCalls /*:boolean*/) /*:object*/ {
        var chain    = false
            , canAsyncArrow = base.type === 'Identifier' && base.name === 'async' && !base.parenthesized && this.prev.end === base.end && !this.prevEscaped(base)
            , token, node, optional;

        subscripts: while(true) {
            token    = this.peek();
            optional = false;

            if(token.type === 'punct' && token.value === '?.') {
                if(noCalls)
                    this.fail("An optional chain is not allowed in a 'new' callee", token);

                this.feature('optional-chaining', token);
                this.advance();
                chain    = true;
                optional = true;
                token    = this.peek();

                if(token.type === 'punct' && token.value === '(') {
                    node = this.beginAt(base);
                    node.callee    = base;
                    node.arguments = this.parseArguments().list;
                    node.optional  = true;
                    base = this.finish(node, 'OptionalCallExpression');

                    continue subscripts;
                }

                if(token.type === 'punct' && token.value === '[') {
                    base = this.parseComputedMember(base, true, true);

                    continue subscripts;
                }

                if(token.type === 'template')
                    this.fail("A tagged template cannot be part of an optional chain", token);

                base = this.parseDotMember(base, true, true);

                continue subscripts;
            }

            if(token.type === 'punct' && token.value === '.') {
                this.advance();
                base = this.parseDotMember(base, false, chain);

                continue subscripts;
            }

            if(token.type === 'punct' && token.value === '[') {
                base = this.parseComputedMember(base, false, chain);

                continue subscripts;
            }

            if(token.type === 'punct' && token.value === '(' && !noCalls) {
                if(canAsyncArrow && !token.nl)
                    return this.parseAsyncCallOrArrow(base);

                node = this.beginAt(base);
                node.callee    = base;
                node.arguments = this.parseArguments().list;

                if(chain)
                    node.optional = false;

                if(base.type === 'Import')
                    this.fail("Invalid use of 'import'", base);

                base = this.finish(node, chain ? 'OptionalCallExpression' : 'CallExpression');
                canAsyncArrow = false;

                continue subscripts;
            }

            if(token.type === 'template') {
                if(chain)
                    this.fail("A tagged template cannot be part of an optional chain", token);

                node = this.beginAt(base);
                node.tag   = base;
                node.quasi = this.parseTemplate(true);
                base = this.finish(node, 'TaggedTemplateExpression');

                continue subscripts;
            }

            break subscripts;
        } // :subscripts

        return base;
    };

    /*
     * Parser.prototype.prevEscaped
     * Whether the token that produced an Identifier node was written with escapes
     * (an escaped `async` is never the async keyword).
     */
    Parser.prototype.prevEscaped = function(node /*:object*/) /*:boolean*/ {
        return this.source.slice(node.start, node.end) !== node.name;
    };

    /*
     * Parser.prototype.parseDotMember / parseComputedMember
     * `.name`, `.#name`, and `[expression]`.
     */
    Parser.prototype.parseDotMember = function(base /*:object*/, optional /*:boolean*/, chain /*:boolean*/) /*:object*/ {
        var node  = this.beginAt(base)
            , token = this.peek();

        node.object   = base;
        node.computed = false;

        if(token.type === 'private') {
            if(base.type === 'Super')
                this.fail("'super' cannot access a private name", token);

            node.property = this.privateName();
        } else {
            node.property = this.identifierName();
        }

        if(chain)
            node.optional = optional;

        return this.finish(node, chain ? 'OptionalMemberExpression' : 'MemberExpression');
    };

    Parser.prototype.parseComputedMember = function(base /*:object*/, optional /*:boolean*/, chain /*:boolean*/) /*:object*/ {
        var node = this.beginAt(base);

        this.expect('[');
        node.object   = base;
        node.property = this.parseExpression(false);
        node.computed = true;
        this.expect(']');

        if(chain)
            node.optional = optional;

        return this.finish(node, chain ? 'OptionalMemberExpression' : 'MemberExpression');
    };

    /*
     * Parser.prototype.parseArguments
     * `(a, ...b, c,)` — spread and a trailing comma are allowed. Returns the list
     * and, for the async-arrow cover grammar, where the trailing comma was.
     */
    Parser.prototype.parseArguments = function(refs /*:?object*/) /*:object*/ {
        var list  = []
            , trailing = null
            , token, spread;

        this.expect('(');

        args: while(!this.is(')')) {
            if(list.length) {
                this.expect(',');

                if(this.is(')')) {
                    trailing = this.prev;
                    this.feature('trailing-commas', this.prev);

                    break args;
                }
            }

            token = this.token(true);

            if(token.type === 'punct' && token.value === '...') {
                this.advance();
                this.feature('spread', token);
                spread = this.begin(token);
                spread.argument = this.parseAssign(false, refs);
                list.push(this.finish(spread, 'SpreadElement'));

                continue args;
            }

            list.push(this.parseAssign(false, refs));
        }

        this.expect(')');

        return { list: list, trailing: trailing };
    };

    /*
     * Parser.prototype.parseAsyncCallOrArrow
     * `async(…)` is either a call of a function named async or the parameters of
     * an async arrow, decided by a following `=>` on the same line.
     */
    Parser.prototype.parseAsyncCallOrArrow = function(base /*:object*/) /*:object*/ {
        var saved = { yieldPos: this.yieldPos, awaitPos: this.awaitPos, awaitIdentPos: this.awaitIdentPos }
            , refs  = this.newRefs()
            , args, arrow, node;

        this.yieldPos = this.awaitPos = this.awaitIdentPos = 0;
        args  = this.parseArguments(refs);
        arrow = this.peek();

        if(arrow.type === 'punct' && arrow.value === '=>' && !arrow.nl) {
            if(this.awaitPos || this.awaitIdentPos)
                this.fail("'await' is not allowed in async arrow parameters", base);

            if(this.yieldPos && this.inGenerator())
                this.fail("'yield' is not allowed in arrow parameters", base);

            this.yieldPos      = saved.yieldPos;
            this.awaitPos      = saved.awaitPos;
            this.awaitIdentPos = saved.awaitIdentPos;

            return this.parseArrowFunction(base, this.toParams(args.list), true);
        }

        this.checkCover(refs);
        this.yieldPos      = this.yieldPos || saved.yieldPos;
        this.awaitPos      = this.awaitPos || saved.awaitPos;
        this.awaitIdentPos = this.awaitIdentPos || saved.awaitIdentPos;

        node = this.beginAt(base);
        node.callee    = base;
        node.arguments = args.list;

        return this.parseSubscripts(this.finish(node, 'CallExpression'), false);
    };

    /*
     * Parser.prototype.parsePrimary
     * PrimaryExpression (§13.2), plus `new`, `super`, `import`, function, class and
     * arrow starts, and the pipe topic.
     */
    Parser.prototype.parsePrimary = function(refs /*:?object*/) /*:object*/ {
        var token = this.token(true)
            , node, next, third;

        // ESX proposal (decorators): a decorated class expression.
        if(token.type === 'punct' && token.value === '@')
            return this.parseDecoratedClass(false, true);

        switch(token.type) {
            case 'number': {
                return this.parseNumber(token)
            } break;

            case 'bigint': {
                this.advance();
                this.feature('bigint', token);

                if(token.raw.slice(0, 2) === '0_')
                    this.feature('radix-36', token);
                else if(/^0[bBoO]/.test(token.raw))
                    this.feature('binary-octal', token);

                if(token.raw.indexOf('_') >= 0 && token.raw.slice(0, 2) !== '0_')
                    this.feature('numeric-separators', token);

                node = this.begin(token);
                node.value = token.value;
                node.raw   = token.raw;

                return this.finish(node, 'BigIntLiteral');
            } break;

            case 'string': {
                return this.parseString(token)
            } break;

            case 'template': {
                return this.parseTemplate(false)
            } break;

            case 'regex': {
                return this.parseRegex(token)
            } break;

            case 'private': {
                this.unexpected(token)
            } break;

            case 'eof': {
                this.unexpected(token)
            } break;

            case 'punct': {
                switch(token.value) {
                    case '(': {
                        return this.parseParenthesized(refs)
                    } break;

                    case '[': {
                        return this.parseArrayLiteral(refs)
                    } break;

                    case '{': {
                        return this.parseObjectLiteral(refs)
                    } break;

                    case '%': {
                        return this.parseTopic(token)
                    } break;
                } // :switch token.value

                this.unexpected(token);
            } break;
        } // :switch token.type

        // A name.
        if(!token.escaped) {
            switch(token.value) {
                case 'this': {
                    this.advance();

                    return this.finish(this.begin(token), 'ThisExpression');
                } break;

                case 'null': {
                    this.advance();

                    return this.finish(this.begin(token), 'NullLiteral');
                } break;

                case 'true':
                case 'false': {
                    this.advance();
                    node = this.begin(token);
                    node.value = token.value === 'true';

                    return this.finish(node, 'BooleanLiteral');
                } break;

                case 'function': {
                    return this.parseFunction(false, false, false)
                } break;

                case 'class': {
                    return this.parseClass(false)
                } break;

                case 'new': {
                    return this.parseNew()
                } break;

                case 'super': {
                    return this.parseSuper()
                } break;

                case 'import': {
                    return this.parseImportExpression()
                } break;

                case 'async': {
                    next = this.lookahead();

                    if(next.type === 'name' && next.value === 'function' && !next.escaped && !next.nl)
                        return this.parseAsyncFunctionExpression();

                    if(next.type === 'name' && !next.nl && !(own(KEYWORDS, next.value) && !next.escaped)) {
                        third = this.lexer.next({ pos: next.end, line: next.endLine, lineStart: next.endLineStart }, false);

                        if(third.type === 'punct' && third.value === '=>' && !third.nl) {
                            this.advance();
                            node = this.begin(token);
                            this.finish(node, 'Identifier');

                            var saved = this.awaitIdentPos;
                            var param = this.identifierUnder(true, function(parser) {
                                return parser.identifier(true);
                            });

                            return this.parseArrowFunction(node, [param], true);
                        }
                    }
                } break;
            } // :switch token.value
        }

        node = this.identifier(false);
        next = this.peek();

        if(next.type === 'punct' && next.value === '=>' && !next.nl) {
            this.checkIdentifier(node.name, node, true);

            return this.parseArrowFunction(this.beginAt(node), [node], false);
        }

        return node;
    };

    /*
     * Parser.prototype.identifierUnder
     * Runs `read` as if inside an async function, so `await` is reserved while an
     * async arrow's single parameter is read.
     */
    Parser.prototype.identifierUnder = function(isAsync /*:boolean*/, read /*:function*/) /*:object*/ {
        var saved = this.fn.isAsync
            , result;

        this.fn.isAsync = isAsync || saved;
        result = read(this);
        this.fn.isAsync = saved;

        return result;
    };

    /*
     * Parser.prototype.parseNumber / parseString / parseRegex
     * Literals, recording the feature tags their forms use.
     */
    Parser.prototype.parseNumber = function(token /*:object*/) /*:object*/ {
        var node = this.begin(token);

        this.advance();

        if(token.form === 'radix36')
            this.feature('radix-36', token);
        else if(token.form === 'binary' || token.form === 'octal')
            this.feature('binary-octal', token);

        if(token.fraction)
            this.feature('radix-fractions', token);

        if(token.form !== 'radix36' && token.raw.indexOf('_') >= 0)
            this.feature('numeric-separators', token);

        node.value = token.value;
        node.raw   = token.raw;
        node.form  = token.form;

        return this.finish(node, 'NumericLiteral');
    };

    Parser.prototype.parseString = function(token /*:object*/) /*:object*/ {
        var node = this.begin(token);

        this.advance();

        if(token.braced)
            this.feature('unicode-escapes', token);

        node.value = token.value;
        node.raw   = token.raw;
        node.octal = token.octal;

        return this.finish(node, 'StringLiteral');
    };

    Parser.prototype.parseRegex = function(token /*:object*/) /*:object*/ {
        var node   = this.begin(token)
            , parser = this
            , flags  = token.flags
            , info;

        this.advance();
        info = parsePattern(token.pattern, flags, function(message, offset) {
            throw inputError(SyntaxError, "Invalid regular expression: " + message, parser.source, token.start + 1 + offset, token.line, token.column + 1 + offset);
        });

        if(/[uy]/.test(flags))
            this.feature('regex-es2015', token);

        if(flags.indexOf('s') >= 0 || info.features.namedGroups || info.features.lookbehind || info.features.properties)
            this.feature('regex-es2018', token);

        if(flags.indexOf('d') >= 0)
            this.feature('regex-es2022', token);

        if(flags.indexOf('v') >= 0)
            this.feature('regex-es2024', token);

        if(info.features.modifiers || this.hasDuplicateNames(info.names))
            this.feature('regex-es2025', token);

        node.pattern = token.pattern;
        node.flags   = flags;
        node.info    = info;

        return this.finish(node, 'RegExpLiteral');
    };

    /*
     * Parser.prototype.hasDuplicateNames
     * Whether two named groups share a name (allowed since ES2025).
     */
    Parser.prototype.hasDuplicateNames = function(names /*:Array*/) /*:boolean*/ {
        var seen = {};

        for(var index = 0; index < names.length; ++index) {
            if(own(seen, names[index].name))
                return true;

            seen[names[index].name] = true;
        }

        return false;
    };

    /*
     * Parser.prototype.parseTopic
     * The pipe topic `%`, valid only in a pipe body and not inside a function
     * nested in it (GRAMMAR.md §6.1).
     */
    Parser.prototype.parseTopic = function(token /*:object*/) /*:object*/ {
        var topic = this.topics.length ? this.topics[this.topics.length - 1] : null;

        if(topic == null)
            this.fail("The topic '%' is only valid inside a pipe body", token);

        if(topic.depth !== this.depth)
            this.fail("The topic '%' cannot be used inside a function within a pipe body", token);

        topic.used = true;
        this.advance();

        return this.finish(this.begin(token), 'TopicReference');
    };

    /*
     * Parser.prototype.parseTemplate
     * A template literal, reading each continuation after the '}' that closes a
     * substitution. Untagged templates may not contain invalid escapes (§13.2.8.1);
     * in tagged ones the chunk's cooked value is null instead.
     */
    Parser.prototype.parseTemplate = function(tagged /*:boolean*/) /*:object*/ {
        var token = this.token(true)
            , node  = this.begin(token)
            , quasi, brace;

        this.feature('templates', token);
        node.quasis      = [];
        node.expressions = [];

        chunks: while(true) {
            if(token.type !== 'template')
                this.unexpected(token, "Expected a template continuation");

            if(token.braced)
                this.feature('unicode-escapes', token);

            if(!tagged && token.cooked == null)
                throw inputError(SyntaxError, "Invalid escape sequence in a template literal", this.source, token.badEscape, token.line, token.column);

            this.advance();
            quasi = this.begin(token);
            quasi.value = { raw: token.raw, cooked: token.cooked };
            quasi.tail  = token.tail;
            node.quasis.push(this.finish(quasi, 'TemplateElement'));

            if(token.tail)
                break chunks;

            node.expressions.push(this.parseExpression(false));
            brace = this.peek();

            if(brace.type !== 'punct' || brace.value !== '}')
                this.unexpected(brace, "Expected '}' to close a template substitution");

            this.tok      = this.lexer.continueTemplate({ pos: brace.end, line: brace.endLine, lineStart: brace.endLineStart }, brace.start);
            this.tokRegex = false;
            token = this.tok;
        }

        return this.finish(node, 'TemplateLiteral');
    };

    /*
     * Parser.prototype.parseParenthesized
     * `( … )`: a parenthesized expression, or the parameters of an arrow function
     * when `=>` follows on the same line (the cover grammar of §13.2.6).
     */
    Parser.prototype.parseParenthesized = function(refs /*:?object*/) /*:object*/ {
        var open   = this.advance()
            , saved  = { yieldPos: this.yieldPos, awaitPos: this.awaitPos, awaitIdentPos: this.awaitIdentPos }
            , inner  = this.newRefs()
            , items  = []
            , rest   = null
            , trailing = null
            , token, arrow, expression, sequence, start;

        this.yieldPos = this.awaitPos = this.awaitIdentPos = 0;

        items: while(!this.is(')')) {
            if(items.length || rest != null) {
                this.expect(',');

                if(this.is(')')) {
                    trailing = this.prev;

                    break items;
                }
            }

            token = this.token(true);

            if(token.type === 'punct' && token.value === '...') {
                rest = this.parseRestElement(true);

                if(this.is(','))
                    this.fail("A rest parameter must be last", this.peek());

                break items;
            }

            items.push(this.parseAssign(false, inner));
        }

        this.expect(')');
        arrow = this.peek();

        if(arrow.type === 'punct' && arrow.value === '=>' && !arrow.nl) {
            if(this.yieldPos && this.inGenerator())
                this.fail("'yield' is not allowed in arrow parameters", open);

            if(this.awaitPos)
                this.fail("'await' is not allowed in arrow parameters", open);

            this.yieldPos      = saved.yieldPos;
            this.awaitPos      = saved.awaitPos;
            this.awaitIdentPos = saved.awaitIdentPos;

            if(trailing != null)
                this.feature('trailing-commas', trailing);

            var params = this.toParams(items);

            if(rest != null)
                params.push(rest);

            start = this.begin(open);

            return this.parseArrowFunction(start, params, false);
        }

        if(!items.length || rest != null || trailing != null)
            this.unexpected(rest != null ? rest : (trailing != null ? trailing : this.prev));

        this.checkCover(inner);
        this.yieldPos      = this.yieldPos || saved.yieldPos;
        this.awaitPos      = this.awaitPos || saved.awaitPos;
        this.awaitIdentPos = this.awaitIdentPos || saved.awaitIdentPos;

        if(items.length > 1) {
            sequence = this.beginAt(items[0]);
            sequence.expressions = items;
            expression = this.finish(sequence, 'SequenceExpression');
            expression.end = items[items.length - 1].end;
        } else {
            expression = items[0];
        }

        expression.parenthesized = true;
        expression.parenStart    = open.start;

        return expression;
    };

    /*
     * Parser.prototype.parseArrayLiteral
     * `[a, , ...b]`. A trailing comma after a spread is remembered, because it
     * forbids reading the literal as a pattern.
     */
    Parser.prototype.parseArrayLiteral = function(refs /*:?object*/) /*:object*/ {
        var open = this.advance()
            , node = this.begin(open)
            , token, spread;

        node.elements = [];

        elements: while(!this.eat(']')) {
            token = this.token(true);

            if(token.type === 'punct' && token.value === ',') {
                this.advance();
                node.elements.push(null);

                continue elements;
            }

            if(token.type === 'punct' && token.value === '...') {
                this.advance();
                this.feature('spread', token);
                spread = this.begin(token);
                spread.argument = this.parseAssign(false, refs);
                node.elements.push(this.finish(spread, 'SpreadElement'));
            } else {
                node.elements.push(this.parseAssign(false, refs));
            }

            if(this.is(']'))
                continue elements;

            this.expect(',');

            if(this.is(']')) {
                this.feature('trailing-commas', this.prev);

                if(node.elements[node.elements.length - 1].type === 'SpreadElement')
                    node.spreadComma = this.prev;
            }
        }

        // A trailing elision ("[a,,]") is also a JScript hazard (GRAMMAR.md §10).
        if(node.elements.length && node.elements[node.elements.length - 1] === null)
            this.feature('trailing-commas', open);

        return this.finish(node, 'ArrayExpression');
    };

    /*
     * Parser.prototype.parsePropertyName
     * A property name: identifier name, string, number, BigInt, or `[computed]`.
     * Returns { key, computed }.
     */
    Parser.prototype.parsePropertyName = function(allowPrivate /*:boolean*/) /*:object*/ {
        var token = this.token(true)
            , key;

        if(token.type === 'punct' && token.value === '[') {
            this.advance();
            this.feature('object-shorthand', token);
            key = this.parseAssign(false);
            this.expect(']');

            return { key: key, computed: true };
        }

        if(token.type === 'private') {
            if(!allowPrivate)
                this.unexpected(token);

            return { key: this.privateNameDeclaration(), computed: false };
        }

        if(token.type === 'string')
            return { key: this.parseString(token), computed: false };

        if(token.type === 'number')
            return { key: this.parseNumber(token), computed: false };

        if(token.type === 'bigint')
            return { key: this.parsePrimary(null), computed: false };

        if(token.type === 'name')
            return { key: this.identifierName(), computed: false };

        this.unexpected(token, "Expected a property name");
    };

    /*
     * Parser.prototype.privateNameDeclaration
     * A #name being declared by a class element (not a use).
     */
    Parser.prototype.privateNameDeclaration = function() /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token)
            , id    = this.begin(token);

        this.feature('class-fields', token);
        id.name = token.value;
        node.id = this.finish(id, 'Identifier');

        return this.finish(node, 'PrivateName');
    };

    /*
     * Parser.prototype.propertyKeyName
     * The static name of a non-computed key (for constructor / __proto__ checks).
     */
    Parser.prototype.propertyKeyName = function(key /*:object*/) /*:?string*/ {
        if(key.type === 'Identifier')
            return key.name;

        if(key.type === 'StringLiteral')
            return key.value;

        if(key.type === 'NumericLiteral')
            return String(key.value);

        return null;
    };

    /*
     * Parser.prototype.isPropertyNameStart
     * Whether a token can begin a property name (so `get` / `set` / `async` / `*`
     * before it are modifiers rather than the name itself).
     */
    Parser.prototype.isPropertyNameStart = function(token /*:object*/) /*:boolean*/ {
        return token.type === 'name' || token.type === 'string' || token.type === 'number' || token.type === 'bigint' || token.type === 'private' || (token.type === 'punct' && (token.value === '[' || token.value === '*'));
    };

    /*
     * Parser.prototype.parseObjectLiteral
     * `{ … }` with properties, shorthand, methods, accessors and spread (§13.2.5).
     */
    Parser.prototype.parseObjectLiteral = function(refs /*:?object*/) /*:object*/ {
        var open      = this.advance()
            , node      = this.begin(open)
            , sawProto  = false
            , property, token, spread;

        node.properties = [];

        properties: while(!this.eat('}')) {
            if(node.properties.length) {
                this.expect(',');

                if(this.eat('}')) {
                    this.feature('trailing-commas', this.prev);

                    break properties;
                }
            }

            token = this.token(true);

            if(token.type === 'punct' && token.value === '...') {
                this.advance();
                this.feature('object-spread', token);
                spread = this.begin(token);
                spread.argument = this.parseAssign(false, refs);
                node.properties.push(this.finish(spread, 'SpreadElement'));

                continue properties;
            }

            property = this.parseObjectMember(refs);

            if(property.type === 'ObjectProperty' && !property.computed && !property.shorthand && this.propertyKeyName(property.key) === '__proto__') {
                if(sawProto && refs != null && refs.doubleProto == null)
                    refs.doubleProto = property.key;
                else if(sawProto && refs == null)
                    this.fail("Duplicate __proto__ property in an object literal", property.key);

                sawProto = true;
            }

            node.properties.push(property);
        }

        return this.finish(node, 'ObjectExpression');
    };

    /*
     * Parser.prototype.parseObjectMember
     * One property of an object literal.
     */
    Parser.prototype.parseObjectMember = function(refs /*:?object*/) /*:object*/ {
        var token       = this.token(true)
            , node        = this.begin(token)
            , isAsync     = false
            , isGenerator = false
            , kind        = 'init'
            , next, name;

        if(token.type === 'name' && !token.escaped && (token.value === 'get' || token.value === 'set' || token.value === 'async')) {
            next = this.lookahead();

            if(this.isPropertyNameStart(next) && !(token.value === 'async' && next.nl)) {
                this.advance();

                if(token.value === 'async')
                    isAsync = true;
                else
                    kind = token.value;
            }
        }

        if(this.is('*')) {
            if(kind !== 'init')
                this.unexpected(this.peek());

            this.advance();
            isGenerator = true;
        }

        name = this.parsePropertyName(false);
        node.key      = name.key;
        node.computed = name.computed;

        if(kind === 'get' || kind === 'set') {
            this.feature('accessors', token);

            return this.parseMethod(node, kind, false, false, 'ObjectMethod');
        }

        if(this.is('(') || isAsync || isGenerator) {
            this.feature('object-shorthand', token);

            if(isAsync)
                this.feature('async', token);

            if(isGenerator)
                this.feature('generators', token);

            return this.parseMethod(node, 'method', isAsync, isGenerator, 'ObjectMethod');
        }

        node.shorthand = false;

        if(this.eat(':')) {
            node.value = this.parseAssign(false, refs);

            return this.finish(node, 'ObjectProperty');
        }

        // Shorthand `{ a }` and the pattern-only `{ a = 1 }`.
        if(name.computed || name.key.type !== 'Identifier' || this.source.charCodeAt(name.key.start) === 92 && own(KEYWORDS, name.key.name))
            this.unexpected(this.peek());

        this.feature('object-shorthand', token);
        this.checkIdentifier(name.key.name, name.key, false);
        node.shorthand = true;
        node.value     = { type: 'Identifier', name: name.key.name, start: name.key.start, end: name.key.end, line: name.key.line, column: name.key.column };

        if(this.is('=')) {
            var assign = this.advance()
                , pattern = this.beginAt(name.key);

            if(refs != null && refs.shorthandAssign == null)
                refs.shorthandAssign = assign;
            else if(refs == null)
                this.fail("Invalid shorthand property initializer", assign);

            pattern.left  = node.value;
            pattern.right = this.parseAssign(false);
            node.value    = this.finish(pattern, 'AssignmentPattern');
        }

        return this.finish(node, 'ObjectProperty');
    };

    // -- Patterns and assignment targets --

    /*
     * Parser.prototype.toAssignable
     * Reinterprets an expression as an assignment pattern (§13.15.5) or, with
     * `binding`, as a binding pattern (arrow parameters). Parenthesized patterns
     * are never valid; a parenthesized name or member is valid only as an
     * assignment target. With `top`, a plain call is accepted as the whole target
     * and marked `callTarget`: like Node, baseline then throws a ReferenceError
     * after the call runs, instead of rejecting the program.
     */
    Parser.prototype.toAssignable = function(node /*:object*/, binding /*:boolean*/, top /*:?boolean*/) /*:object*/ {
        var index, item;

        if(top && !binding && node.type === 'CallExpression') {
            node.callTarget = true;

            return node;
        }

        switch(node.type) {
            case 'Identifier': {
                if(binding && node.parenthesized)
                    this.fail("Invalid parenthesized binding", node);

                if(this.fn.strict && (node.name === 'eval' || node.name === 'arguments'))
                    this.fail("Cannot assign to '" + node.name + "' in strict mode", node);

                if(binding)
                    this.checkIdentifier(node.name, node, true);

                return node;
            } break;

            case 'MemberExpression': {
                if(binding)
                    this.fail("Invalid binding target", node);

                return node;
            } break;

            // A pattern converted earlier (by an `=` inside arrow parameters) is
            // checked again, now possibly as a binding.
            case 'ObjectPattern':
            case 'ObjectExpression': {
                if(node.parenthesized)
                    this.fail("Invalid parenthesized pattern", node);

                this.feature('destructuring', node);
                node.type = 'ObjectPattern';

                properties: for(index = 0; index < node.properties.length; ++index) {
                    item = node.properties[index];

                    if(item.type === 'SpreadElement' || item.type === 'RestElement') {
                        if(index !== node.properties.length - 1)
                            this.fail("A rest element must be last", item);

                        if(item.argument.type !== 'Identifier' && (binding || item.argument.type !== 'MemberExpression'))
                            this.fail("Invalid rest element", item.argument);

                        item.type = 'RestElement';
                        item.argument = this.toAssignable(item.argument, binding);

                        continue properties;
                    }

                    if(item.type !== 'ObjectProperty')
                        this.fail("Invalid destructuring target", item);

                    item.value = this.toAssignable(item.value, binding);
                }

                return node;
            } break;

            case 'ArrayPattern':
            case 'ArrayExpression': {
                if(node.parenthesized)
                    this.fail("Invalid parenthesized pattern", node);

                this.feature('destructuring', node);
                node.type = 'ArrayPattern';

                elements: for(index = 0; index < node.elements.length; ++index) {
                    item = node.elements[index];

                    if(item == null)
                        continue elements;

                    if(item.type === 'SpreadElement' || item.type === 'RestElement') {
                        if(index !== node.elements.length - 1 || node.spreadComma != null)
                            this.fail("A rest element must be last", item);

                        item.type = 'RestElement';
                        item.argument = this.toAssignable(item.argument, binding);
                        this.feature('rest', item);

                        continue elements;
                    }

                    node.elements[index] = this.toAssignable(item, binding);
                }

                return node;
            } break;

            case 'AssignmentExpression': {
                if(node.operator !== '=' || node.parenthesized)
                    this.fail("Invalid destructuring default", node);

                node.type = 'AssignmentPattern';
                delete node.operator;
                node.left = this.toAssignable(node.left, binding);
                this.feature('defaults', node);

                return node;
            } break;

            case 'AssignmentPattern': {
                node.left = this.toAssignable(node.left, binding);
                this.feature('defaults', node);

                return node;
            } break;

            case 'OptionalMemberExpression':
            case 'OptionalCallExpression': {
                this.fail("An optional chain cannot be an assignment target", node)
            } break;
        } // :switch node.type

        this.fail("Invalid assignment target", node);
    };

    /*
     * Parser.prototype.toParams
     * Arrow parameters from the cover grammar's expressions.
     */
    Parser.prototype.toParams = function(items /*:Array*/) /*:Array*/ {
        var params = [];

        for(var index = 0; index < items.length; ++index) {
            var item = items[index];

            if(item.type === 'SpreadElement') {
                if(index !== items.length - 1)
                    this.fail("A rest parameter must be last", item);

                item.type = 'RestElement';
                item.argument = this.toAssignable(item.argument, true);
                this.feature('rest', item);
                params.push(item);
            } else {
                params.push(this.toAssignable(item, true));
            }
        }

        return params;
    };

    /*
     * Parser.prototype.checkSimpleTarget
     * The target of a compound assignment or ++/--: a name or a member expression
     * (§13.15.1, §13.4.1). Strict code may not assign to eval or arguments.
     */
    Parser.prototype.checkSimpleTarget = function(node /*:object*/, allowCall /*:?boolean*/) /*:void*/ {
        if(node.type === 'Identifier') {
            if(this.fn.strict && (node.name === 'eval' || node.name === 'arguments'))
                this.fail("Cannot assign to '" + node.name + "' in strict mode", node);

            return;
        }

        if(node.type === 'MemberExpression')
            return;

        if(allowCall && node.type === 'CallExpression') {
            node.callTarget = true;

            return;
        }

        if(node.type === 'OptionalMemberExpression' || node.type === 'OptionalCallExpression')
            this.fail("An optional chain cannot be an assignment target", node);

        this.fail("Invalid assignment target", node);
    };

    /*
     * Parser.prototype.checkAssignTarget
     * Validates a pattern produced by toAssignable for a for-in / for-of head.
     */
    Parser.prototype.checkAssignTarget = function(node /*:object*/, binding /*:boolean*/) /*:void*/ {
        if(node.type === 'Identifier' || node.type === 'MemberExpression' || node.type === 'ObjectPattern' || node.type === 'ArrayPattern' || (node.type === 'CallExpression' && node.callTarget))
            return;

        this.fail("Invalid assignment target", node);
    };

    /*
     * Parser.prototype.parseBindingTarget
     * BindingIdentifier or BindingPattern (§14.3.3).
     */
    Parser.prototype.parseBindingTarget = function() /*:object*/ {
        var token = this.peek()
            , node, item, key, value;

        if(token.type === 'punct' && token.value === '[') {
            this.advance();
            this.feature('destructuring', token);
            node = this.begin(token);
            node.elements = [];

            elements: while(!this.eat(']')) {
                if(this.is(',')) {
                    this.advance();
                    node.elements.push(null);

                    continue elements;
                }

                if(this.is('...')) {
                    node.elements.push(this.parseRestElement(false));
                    this.expect(']');

                    break elements;
                }

                node.elements.push(this.parseBindingElement());

                if(!this.is(']'))
                    this.expect(',');
            }

            return this.finish(node, 'ArrayPattern');
        }

        if(token.type === 'punct' && token.value === '{') {
            this.advance();
            this.feature('destructuring', token);
            node = this.begin(token);
            node.properties = [];

            properties: while(!this.eat('}')) {
                if(this.is('...')) {
                    var restToken = this.advance();

                    this.feature('object-spread', restToken);
                    item = this.begin(restToken);
                    item.argument = this.identifier(true);
                    node.properties.push(this.finish(item, 'RestElement'));
                    this.expect('}');

                    break properties;
                }

                item = this.begin(this.peek());
                key  = this.parsePropertyName(false);
                item.key      = key.key;
                item.computed = key.computed;

                if(this.eat(':')) {
                    item.value     = this.parseBindingElement();
                    item.shorthand = false;
                } else {
                    if(key.computed || key.key.type !== 'Identifier')
                        this.unexpected(this.peek(), "Expected ':'");

                    this.checkIdentifier(key.key.name, key.key, true);
                    value = { type: 'Identifier', name: key.key.name, start: key.key.start, end: key.key.end, line: key.key.line, column: key.key.column };

                    if(this.is('=')) {
                        this.advance();
                        this.feature('defaults', this.prev);

                        var pattern = this.beginAt(key.key);

                        pattern.left  = value;
                        pattern.right = this.parseAssign(false);
                        value = this.finish(pattern, 'AssignmentPattern');
                    }

                    item.value     = value;
                    item.shorthand = true;
                }

                node.properties.push(this.finish(item, 'ObjectProperty'));

                if(!this.is('}'))
                    this.expect(',');
            }

            return this.finish(node, 'ObjectPattern');
        }

        return this.identifier(true);
    };

    /*
     * Parser.prototype.parseBindingElement
     * A binding target with an optional default value.
     */
    Parser.prototype.parseBindingElement = function() /*:object*/ {
        var target = this.parseBindingTarget()
            , node;

        if(!this.is('='))
            return target;

        this.advance();
        this.feature('defaults', this.prev);
        node = this.beginAt(target);
        node.left  = target;
        node.right = this.parseAssign(false);

        return this.finish(node, 'AssignmentPattern');
    };

    /*
     * Parser.prototype.parseRestElement
     * `...target` in parameters or an array pattern. With `cover`, the element is
     * read inside a parenthesized cover, before it is known to be a parameter.
     */
    Parser.prototype.parseRestElement = function(cover /*:boolean*/) /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token);

        this.feature('rest', token);
        node.argument = this.parseBindingTarget();

        if(this.is('='))
            this.fail("A rest element cannot have a default value", this.peek());

        return this.finish(node, 'RestElement');
    };

    // -- Functions --

    /*
     * Parser.prototype.parseFunction
     * `function name(params) { body }` as a declaration or expression, plain or
     * generator. `isAsync` is set by the async entry points; `anonymousOK` allows
     * a nameless declaration (`export default function () {}`).
     */
    Parser.prototype.parseFunction = function(isStatement /*:boolean*/, isAsync /*:boolean*/, anonymousOK /*:boolean*/, start /*:?object*/) /*:object*/ {
        var keyword     = this.advance()
            , node        = this.begin(start || keyword)
            , isGenerator = false
            , outerStrict = this.fn.strict
            , id          = null
            , token;

        if(this.eat('*')) {
            isGenerator = true;
            this.feature('generators', this.prev);
        }

        token = this.peek();

        if(token.type === 'name' && !(token.value === '(' )) {
            if(isStatement) {
                // A declaration's name is checked in the enclosing context (§15.2.1).
                id = this.identifier(true);
            } else {
                // An expression's name is checked in the function's own context.
                this.enterFunction('function', isAsync, isGenerator);
                id = this.identifier(true);
                this.exitFunction();
            }
        } else if(isStatement && !anonymousOK) {
            this.unexpected(token, "Expected a function name");
        }

        this.enterFunction('function', isAsync, isGenerator);
        node.id        = id;
        node.generator = isGenerator;
        node.async     = isAsync;
        node.params    = this.parseParams();
        node.body      = this.parseFunctionBody();
        this.validateFunction(node, outerStrict, false);
        this.exitFunction();

        return this.finish(node, isStatement ? 'FunctionDeclaration' : 'FunctionExpression');
    };

    /*
     * Parser.prototype.parseAsyncFunctionStatement / parseAsyncFunctionExpression
     * `async function …`, with no line break after `async`.
     */
    Parser.prototype.parseAsyncFunctionStatement = function() /*:object*/ {
        var start = this.advance();

        this.feature('async', start);

        return this.parseFunction(true, true, false, start);
    };

    Parser.prototype.parseAsyncFunctionExpression = function() /*:object*/ {
        var start = this.advance();

        this.feature('async', start);

        return this.parseFunction(false, true, false, start);
    };

    /*
     * Parser.prototype.parseParams
     * FormalParameters (§15.1): binding elements with defaults, a final rest
     * element, and an optional trailing comma. Records whether they are simple.
     */
    Parser.prototype.parseParams = function() /*:Array*/ {
        var params = []
            , simple = true
            , param;

        this.expect('(');
        this.fn.inParams = true;

        params: while(!this.is(')')) {
            if(this.is('...')) {
                params.push(this.parseRestElement(false));
                simple = false;

                if(this.is(','))
                    this.fail("A rest parameter must be last", this.peek());

                break params;
            }

            param = this.parseBindingElement();

            if(param.type !== 'Identifier')
                simple = false;

            params.push(param);

            if(this.is(')'))
                break params;

            this.expect(',');

            if(this.is(')'))
                this.feature('trailing-commas', this.prev);
        }

        this.expect(')');
        this.fn.inParams     = false;
        this.fn.simpleParams = simple;

        return params;
    };

    /*
     * Parser.prototype.parseFunctionBody
     * `{ FunctionBody }` with its own directive prologue.
     */
    Parser.prototype.parseFunctionBody = function() /*:object*/ {
        var open = this.expect('{')
            , node = this.begin(open);

        node.body = this.parseBody(false, function(parser) {
            return parser.is('}');
        });
        this.expect('}');

        return this.finish(node, 'BlockStatement');
    };

    /*
     * Parser.prototype.validateFunction
     * Early errors that depend on the whole function (§15.1.1, §15.2.1): once the
     * body is known to be strict, its name and parameters must be valid in strict
     * code; duplicate parameter names are allowed only in sloppy functions with
     * simple parameter lists that are not arrows or methods.
     */
    Parser.prototype.validateFunction = function(node /*:object*/, outerStrict /*:boolean*/, unique /*:boolean*/) /*:void*/ {
        var names  = {}
            , strict = this.fn.strict
            , list   = [];

        if(strict && !outerStrict && node.id != null) {
            if(node.id.name === 'eval' || node.id.name === 'arguments' || own(STRICT_RESERVED, node.id.name))
                this.fail("'" + node.id.name + "' is not a valid function name in strict mode", node.id);
        }

        for(var index = 0; index < node.params.length; ++index)
            this.boundNames(node.params[index], list);

        names: for(index = 0; index < list.length; ++index) {
            var id = list[index];

            if(strict) {
                if(id.name === 'eval' || id.name === 'arguments' || own(STRICT_RESERVED, id.name))
                    this.fail("'" + id.name + "' is not a valid parameter name in strict mode", id);
            }

            if(own(names, '$' + id.name) && (strict || unique || !this.fn.simpleParams))
                this.fail("Duplicate parameter name '" + id.name + "'", id);

            names['$' + id.name] = true;
        }
    };

    /*
     * Parser.prototype.boundNames
     * The identifiers a binding pattern declares (§8.2.1 BoundNames).
     */
    Parser.prototype.boundNames = function(node /*:object*/, out /*:Array*/) /*:Array*/ {
        var index;

        if(node == null)
            return out;

        switch(node.type) {
            case 'Identifier': {
                out.push(node)
            } break;

            case 'AssignmentPattern': {
                this.boundNames(node.left, out)
            } break;

            case 'RestElement': {
                this.boundNames(node.argument, out)
            } break;

            case 'ArrayPattern': {
                for(index = 0; index < node.elements.length; ++index)
                    this.boundNames(node.elements[index], out);
            } break;

            case 'ObjectPattern': {
                for(index = 0; index < node.properties.length; ++index)
                    this.boundNames(node.properties[index].type === 'RestElement' ? node.properties[index] : node.properties[index].value, out);
            } break;
        } // :switch node.type

        return out;
    };

    /*
     * Parser.prototype.parseArrowFunction
     * The `=> body` after parameters. Arrow parameters are always unique, and an
     * expression body takes the enclosing `in` restriction.
     */
    Parser.prototype.parseArrowFunction = function(node /*:object*/, params /*:Array*/, isAsync /*:boolean*/) /*:object*/ {
        var outerStrict = this.fn.strict
            , simple      = true
            , arrow;

        this.feature('arrows', node);

        if(isAsync)
            this.feature('async', node);

        arrow = this.expect('=>');

        if(arrow.nl)
            this.fail("A line break is not allowed before '=>'", arrow);

        for(var index = 0; index < params.length; ++index)
            if(params[index].type !== 'Identifier')
                simple = false;

        this.enterFunction('arrow', isAsync, false);
        this.fn.simpleParams = simple;
        node.id        = null;
        node.params    = params;
        node.async     = isAsync;
        node.generator = false;

        if(this.is('{')) {
            node.body       = this.parseFunctionBody();
            node.expression = false;
        } else {
            node.body       = this.parseAssign(false);
            node.expression = true;
        }

        this.validateFunction(node, outerStrict, true);
        this.exitFunction();

        return this.finish(node, 'ArrowFunctionExpression');
    };

    /*
     * Parser.prototype.parseMethod
     * The parameters and body of an object or class method. Getters take no
     * parameters and setters exactly one, never a rest (§15.4.1). `kind` is
     * method / get / set / constructor.
     */
    Parser.prototype.parseMethod = function(node /*:object*/, kind /*:string*/, isAsync /*:boolean*/, isGenerator /*:boolean*/, type /*:string*/) /*:object*/ {
        var outerStrict = this.fn.strict
            , fnKind      = kind === 'get' ? 'getter' : kind === 'set' ? 'setter' : kind === 'constructor' ? 'constructor' : 'method';

        this.enterFunction(fnKind, isAsync, isGenerator);

        if(kind === 'constructor' && this.classDerived)
            this.fn.superCall = true;

        node.kind      = kind;
        node.async     = isAsync;
        node.generator = isGenerator;
        node.id        = null;
        node.params    = this.parseParams();

        if(kind === 'get' && node.params.length)
            this.fail("A getter cannot have parameters", node);

        if(kind === 'set' && (node.params.length !== 1 || node.params[0].type === 'RestElement'))
            this.fail("A setter must have exactly one parameter", node);

        node.body = this.parseFunctionBody();
        this.validateFunction(node, outerStrict, true);
        this.exitFunction();

        return this.finish(node, type);
    };

    // -- Classes --

    /*
     * Parser.prototype.parseClass
     * A class declaration or expression (§15.7). All class code is strict.
     */
    /*
     * Parser.prototype.parseDecorators
     * ESX proposal (decorators, TC39 stage 2.7): `@` before a class or a class
     * element, then a name with `.` accesses and at most one call at the end,
     * or any expression in parentheses. Returns the expressions, in order.
     */
    Parser.prototype.parseDecorators = function() /*:Array*/ {
        var list = []
            , at, expression, node;

        while(this.is('@')) {
            at = this.advance();
            this.feature('decorators', at);

            if(this.is('(')) {
                this.advance();
                expression = this.parseExpression(false, null);
                this.expect(')');
            } else {
                expression = this.identifier(false);

                while(this.is('.')) {
                    this.advance();
                    expression = this.parseDotMember(expression, false, false);
                }

                if(this.is('(')) {
                    node = this.beginAt(expression);
                    node.callee    = expression;
                    node.arguments = this.parseArguments().list;
                    expression = this.finish(node, 'CallExpression');
                }
            }

            list.push(expression);
        }

        return list;
    };

    /*
     * Parser.prototype.parseDecoratedClass
     * Decorators, then the class they decorate (a statement, a default export's
     * class, or an expression). `export` may come before or after them.
     */
    Parser.prototype.parseDecoratedClass = function(isStatement /*:boolean*/, anonymousOK /*:boolean*/) /*:object*/ {
        var decorators = this.parseDecorators()
            , token      = this.peek()
            , node;

        if(isStatement && token.type === 'name' && token.value === 'export' && !token.escaped && this.module) {
            node = this.parseExport();

            if(node.declaration == null || (node.declaration.type !== 'ClassDeclaration' && node.declaration.type !== 'ClassExpression') || node.declaration.decorators.length)
                this.fail("Decorators must be followed by a class", token);

            node.declaration.decorators = decorators;

            return node;
        }

        if(!(token.type === 'name' && token.value === 'class' && !token.escaped))
            this.unexpected(token, "Decorators must be followed by a class");

        node = this.parseClass(isStatement, anonymousOK);
        node.decorators = decorators;

        return node;
    };

    Parser.prototype.parseClass = function(isStatement /*:boolean*/, anonymousOK /*:boolean*/) /*:object*/ {
        var keyword     = this.advance()
            , node        = this.begin(keyword)
            , outerStrict = this.fn.strict
            , token;

        node.decorators = [];
        this.feature('classes', keyword);
        this.fn.strict    = true;
        this.lexer.strict = true;
        this.relex();
        token = this.peek();
        node.id = null;

        if(token.type === 'name' && !(token.value === 'extends' && !token.escaped)) {
            node.id = this.identifier(true);
        } else if(isStatement && !anonymousOK) {
            this.unexpected(token, "Expected a class name");
        }

        node.superClass = null;

        if(this.eatName('extends'))
            node.superClass = this.parseSubscriptExpression(null);

        node.body = this.parseClassBody(node.superClass != null);
        this.fn.strict    = outerStrict;
        this.lexer.strict = outerStrict;

        return this.finish(node, isStatement ? 'ClassDeclaration' : 'ClassExpression');
    };

    /*
     * Parser.prototype.parseClassBody
     * The members of a class. Private names used inside must be declared by this
     * class or an enclosing one (§15.7.1 AllPrivateIdentifiersValid).
     */
    Parser.prototype.parseClassBody = function(derived /*:boolean*/) /*:object*/ {
        var open        = this.expect('{')
            , node        = this.begin(open)
            , scope       = { declared: {}, used: [] }
            , savedDerived = this.classDerived
            , sawConstructor = false
            , member, outer;

        this.privates.push(scope);
        this.classDerived = derived;
        node.body = [];

        members: while(!this.eat('}')) {
            if(this.eat(';'))
                continue members;

            member = this.parseClassMember(scope);

            if(member.type === 'ClassMethod' && member.kind === 'constructor') {
                if(sawConstructor)
                    this.fail("A class may only have one constructor", member);

                sawConstructor = true;
            }

            node.body.push(member);
        }

        this.classDerived = savedDerived;
        this.privates.pop();
        outer = this.privates.length ? this.privates[this.privates.length - 1] : null;

        uses: for(var index = 0; index < scope.used.length; ++index) {
            var use = scope.used[index];

            if(own(scope.declared, '#' + use.value))
                continue uses;

            if(outer == null)
                this.fail("Private name #" + use.value + " is not declared in an enclosing class", use);

            outer.used.push(use);
        }

        return this.finish(node, 'ClassBody');
    };

    /*
     * Parser.prototype.parseClassMember
     * A method, accessor, field, or static block, with its modifiers. Records the
     * private names it declares; a getter and a setter may share a name.
     */
    Parser.prototype.parseClassMember = function(scope /*:object*/) /*:object*/ {
        var decorators  = this.parseDecorators()
            , token       = this.token(true)
            , node        = this.begin(token)
            , isStatic    = false
            , isAsync     = false
            , isGenerator = false
            , kind        = 'method'
            , next, key, name, type;

        node.decorators = decorators;

        if(token.type === 'name' && token.value === 'static' && !token.escaped) {
            next = this.lookahead();

            if(next.type === 'punct' && next.value === '{') {
                if(decorators.length)
                    this.fail("A static block cannot be decorated", token);

                this.advance();

                return this.parseStaticBlock(node);
            }

            if(this.isPropertyNameStart(next)) {
                this.advance();
                isStatic = true;
                token    = this.peek();
            }
        }

        // ESX proposal (decorators): `accessor x = v` declares an auto-accessor,
        // a getter / setter pair over private storage. A line break after
        // `accessor` makes it a field named accessor.
        if(token.type === 'name' && token.value === 'accessor' && !token.escaped) {
            next = this.lookahead();

            if(this.isPropertyNameStart(next) && !next.nl) {
                this.feature('decorators', token);
                this.advance();
                key = this.parsePropertyName(true);
                node.key      = key.key;
                node.computed = key.computed;
                node.isStatic = isStatic;
                name = key.computed ? null : (key.key.type === 'PrivateName' ? null : this.propertyKeyName(key.key));

                if(key.key.type === 'PrivateName' && key.key.id.name === 'constructor')
                    this.fail("'#constructor' is not a valid private name", key.key);

                if(name === 'constructor' || (isStatic && name === 'prototype'))
                    this.fail("An auto-accessor cannot be named '" + name + "'", key.key);

                if(key.key.type === 'PrivateName')
                    this.declarePrivate(scope, key.key, 'field', isStatic);

                node.value = null;

                if(this.eat('=')) {
                    this.enterFunction('field', false, false);
                    node.value = this.parseAssign(false);
                    this.exitFunction();
                }

                this.semicolon();

                return this.finish(node, 'ClassAccessorProperty');
            }
        }

        if(token.type === 'name' && !token.escaped && (token.value === 'get' || token.value === 'set' || token.value === 'async')) {
            next = this.lookahead();

            if(this.isPropertyNameStart(next) && !(token.value === 'async' && next.nl)) {
                this.advance();

                if(token.value === 'async') {
                    isAsync = true;
                    this.feature('async', token);
                } else {
                    kind = token.value;
                    this.feature('accessors', token);
                }
            }
        }

        if(this.is('*')) {
            if(kind !== 'method')
                this.unexpected(this.peek());

            this.advance();
            isGenerator = true;
            this.feature('generators', this.prev);
        }

        key = this.parsePropertyName(true);
        node.key      = key.key;
        node.computed = key.computed;
        node.isStatic = isStatic;
        name = key.computed ? null : (key.key.type === 'PrivateName' ? null : this.propertyKeyName(key.key));

        if(key.key.type === 'PrivateName' && key.key.id.name === 'constructor')
            this.fail("'#constructor' is not a valid private name", key.key);

        if(this.is('(')) {
            if(!isStatic && name === 'constructor') {
                if(kind !== 'method' || isAsync || isGenerator)
                    this.fail("A class constructor cannot be a getter, setter, async, or generator", key.key);

                if(decorators.length)
                    this.fail("A class constructor cannot be decorated", key.key);

                kind = 'constructor';
            }

            if(isStatic && name === 'prototype')
                this.fail("A static method cannot be named 'prototype'", key.key);

            type = key.key.type === 'PrivateName' ? 'ClassPrivateMethod' : 'ClassMethod';

            if(type === 'ClassPrivateMethod')
                this.declarePrivate(scope, key.key, kind, isStatic);

            return this.parseMethod(node, kind, isAsync, isGenerator, type);
        }

        // A field.
        if(kind !== 'method' || isAsync || isGenerator)
            this.unexpected(this.peek(), "Expected '('");

        this.feature('class-fields', token);

        if(name === 'constructor' || (isStatic && name === 'prototype'))
            this.fail("A class field cannot be named '" + name + "'", key.key);

        if(key.key.type === 'PrivateName')
            this.declarePrivate(scope, key.key, 'field', isStatic);

        node.value = null;

        if(this.eat('=')) {
            this.enterFunction('field', false, false);
            node.value = this.parseAssign(false);
            this.exitFunction();
        }

        this.semicolon();

        return this.finish(node, key.key.type === 'PrivateName' ? 'ClassPrivateProperty' : 'ClassProperty');
    };

    /*
     * Parser.prototype.declarePrivate
     * Records a private name; a duplicate is an error unless it completes a
     * getter / setter pair of the same staticness.
     */
    Parser.prototype.declarePrivate = function(scope /*:object*/, key /*:object*/, kind /*:string*/, isStatic /*:boolean*/) /*:void*/ {
        var slot     = '#' + key.id.name
            , previous = own(scope.declared, slot) ? scope.declared[slot] : null;

        if(previous != null) {
            if(!((previous.kind === 'get' && kind === 'set') || (previous.kind === 'set' && kind === 'get')) || previous.isStatic !== isStatic || previous.paired)
                this.fail("Private name #" + key.id.name + " is already declared", key);

            previous.paired = true;

            return;
        }

        scope.declared[slot] = { kind: kind, isStatic: isStatic, paired: false };
    };

    /*
     * Parser.prototype.parseStaticBlock
     * `static { … }` (§15.7.1): its own function-like context where `await`,
     * `arguments` and `return` are not allowed.
     */
    Parser.prototype.parseStaticBlock = function(node /*:object*/) /*:object*/ {
        this.feature('class-fields', node);
        this.expect('{');
        this.enterFunction('static', false, false);
        node.body = [];

        while(!this.eat('}'))
            node.body.push(this.parseStatementListItem(false));

        this.exitFunction();

        return this.finish(node, 'StaticBlock');
    };

    // -- new, super, import --

    /*
     * Parser.prototype.parseNew
     * `new Callee(args)`, `new Callee`, and `new.target` (§13.3.5, §13.3.12).
     */
    Parser.prototype.parseNew = function() /*:object*/ {
        var keyword = this.advance()
            , node    = this.begin(keyword)
            , meta, token, callee;

        if(this.eat('.')) {
            token = this.peek();

            if(token.type !== 'name' || token.value !== 'target' || token.escaped)
                this.unexpected(token, "Expected 'target'");

            if(!this.fn.newTarget)
                this.fail("'new.target' is only allowed inside functions", keyword);

            this.advance();
            meta = this.begin(keyword);
            meta.name = 'new';
            node.meta = this.finish(meta, 'Identifier');
            node.property = this.finish(this.begin(token), 'Identifier');
            node.property.name = 'target';

            return this.finish(node, 'MetaProperty');
        }

        token = this.token(true);

        if(token.type === 'name' && token.value === 'import' && !token.escaped)
            this.fail("Cannot use 'new' with import()", token);

        callee = this.parseSubscripts(this.parsePrimary(null), true);

        if(callee.type === 'ArrowFunctionExpression' && !callee.parenthesized)
            this.fail("An arrow function cannot be the callee of 'new'", callee);

        node.callee    = callee;
        node.arguments = this.is('(') ? this.parseArguments().list : [];

        return this.finish(node, 'NewExpression');
    };

    /*
     * Parser.prototype.parseSuper
     * `super(…)` in derived constructors, `super.x` / `super[x]` in methods (§13.3.7).
     */
    Parser.prototype.parseSuper = function() /*:object*/ {
        var token = this.advance()
            , node  = this.begin(token)
            , next  = this.peek();

        if(next.type === 'punct' && next.value === '(') {
            if(!this.fn.superCall)
                this.fail("'super()' is only allowed in a derived class constructor", token);
        } else if(next.type === 'punct' && (next.value === '.' || next.value === '[')) {
            if(!this.fn.superProp)
                this.fail("'super' property access is only allowed in methods", token);
        } else {
            this.unexpected(next, "Expected '(', '.' or '[' after 'super'");
        }

        return this.finish(node, 'Super');
    };

    /*
     * Parser.prototype.parseImportExpression
     * `import(specifier, options?)` and `import.meta` (§13.3.10, §13.3.12).
     */
    Parser.prototype.parseImportExpression = function() /*:object*/ {
        var keyword = this.advance()
            , node    = this.begin(keyword)
            , token;

        this.feature('modules', keyword);

        if(this.eat('.')) {
            token = this.peek();

            if(token.type !== 'name' || token.value !== 'meta' || token.escaped)
                this.unexpected(token, "Expected 'meta'");

            if(!this.module)
                this.fail("'import.meta' is only allowed in a module", keyword);

            this.advance();
            node.meta = this.finish(this.begin(keyword), 'Identifier');
            node.meta.name = 'import';
            node.property = this.finish(this.begin(token), 'Identifier');
            node.property.name = 'meta';

            return this.finish(node, 'MetaProperty');
        }

        this.expect('(');
        node.source  = this.parseAssign(false);
        node.options = null;

        if(this.eat(',') && !this.is(')')) {
            node.options = this.parseAssign(false);
            this.feature('import-attributes', node.options);
            this.eat(',');
        }

        this.expect(')');

        return this.finish(node, 'ImportExpression');
    };

    // -- Modules --

    /*
     * Parser.prototype.parseModuleSource
     * The `from "specifier"` string and optional `with { … }` attributes.
     */
    Parser.prototype.parseModuleSource = function(node /*:object*/) /*:void*/ {
        var token = this.peek()
            , seen  = {}
            , key, value, attribute;

        if(token.type !== 'string')
            this.unexpected(token, "Expected a module specifier string");

        node.source     = this.parseString(token);
        node.attributes = [];

        if(this.isName('with') && !this.peek().nl) {
            this.feature('import-attributes', this.advance());
            this.expect('{');

            attributes: while(!this.eat('}')) {
                attribute = this.begin(this.peek());
                key = this.peek().type === 'string' ? this.parseString(this.peek()) : this.identifierName();
                this.expect(':');
                token = this.peek();

                if(token.type !== 'string')
                    this.unexpected(token, "Expected a string attribute value");

                value = this.parseString(token);

                if(own(seen, '$' + this.propertyKeyName(key)))
                    this.fail("Duplicate import attribute", key);

                seen['$' + this.propertyKeyName(key)] = true;
                attribute.key   = key;
                attribute.value = value;
                node.attributes.push(this.finish(attribute, 'ImportAttribute'));

                if(!this.is('}'))
                    this.expect(',');
            }
        }
    };

    /*
     * Parser.prototype.parseModuleExportName
     * An IdentifierName or a string (§16.2.2 ModuleExportName).
     */
    Parser.prototype.parseModuleExportName = function() /*:object*/ {
        var token = this.peek();

        if(token.type === 'string')
            return this.parseString(token);

        return this.identifierName();
    };

    /*
     * Parser.prototype.parseImport
     * ImportDeclaration (§16.2.2).
     */
    Parser.prototype.parseImport = function() /*:object*/ {
        var keyword = this.advance()
            , node    = this.begin(keyword)
            , token, specifier;

        this.feature('modules', keyword);
        this.moduleSyntax = true;
        node.specifiers = [];
        token = this.peek();

        if(token.type !== 'string') {
            if(token.type === 'name' && !(token.value === 'from' && this.lookahead().type === 'string')) {
                specifier = this.begin(token);
                specifier.local = this.identifier(true);
                node.specifiers.push(this.finish(specifier, 'ImportDefaultSpecifier'));

                if(!this.eat(','))
                    token = null;
            }

            if(token != null && this.is('*')) {
                specifier = this.begin(this.advance());
                this.expectName('as');
                specifier.local = this.identifier(true);
                node.specifiers.push(this.finish(specifier, 'ImportNamespaceSpecifier'));
            } else if(token != null && this.is('{')) {
                this.advance();

                named: while(!this.eat('}')) {
                    specifier = this.begin(this.peek());
                    specifier.imported = this.parseModuleExportName();

                    if(this.eatName('as')) {
                        specifier.local = this.identifier(true);
                    } else {
                        if(specifier.imported.type !== 'Identifier')
                            this.fail("A string import name needs 'as'", specifier.imported);

                        this.checkIdentifier(specifier.imported.name, specifier.imported, true);
                        specifier.local = { type: 'Identifier', name: specifier.imported.name, start: specifier.imported.start, end: specifier.imported.end, line: specifier.imported.line, column: specifier.imported.column };
                    }

                    node.specifiers.push(this.finish(specifier, 'ImportSpecifier'));

                    if(!this.is('}'))
                        this.expect(',');
                }
            } else if(token != null) {
                this.unexpected(this.peek());
            }

            this.expectName('from');
        }

        this.parseModuleSource(node);
        this.semicolon();

        return this.finish(node, 'ImportDeclaration');
    };

    /*
     * Parser.prototype.recordExport
     * Exported names must be unique (§16.2.1.1).
     */
    Parser.prototype.recordExport = function(name /*:string*/, at /*:object*/) /*:void*/ {
        if(own(this.exported, '$' + name))
            this.fail("Duplicate export '" + name + "'", at);

        this.exported['$' + name] = true;
    };

    /*
     * Parser.prototype.parseExport
     * ExportDeclaration (§16.2.3): default, star, named lists, and declarations.
     */
    Parser.prototype.parseExport = function() /*:object*/ {
        var keyword = this.advance()
            , node    = this.begin(keyword)
            , token, next, specifier, declaration;

        this.feature('modules', keyword);
        this.moduleSyntax = true;

        if(this.eatName('default')) {
            this.recordExport('default', keyword);
            token = this.token(true);

            if(token.type === 'name' && token.value === 'function' && !token.escaped) {
                declaration = this.parseFunction(true, false, true);
            } else if(token.type === 'name' && token.value === 'class' && !token.escaped) {
                declaration = this.parseClass(true, true);
            } else if(token.type === 'name' && token.value === 'async' && !token.escaped && (next = this.lookahead()).type === 'name' && next.value === 'function' && !next.nl) {
                var start = this.advance();

                declaration = this.parseFunction(true, true, true, start);
            } else {
                declaration = this.parseAssign(false);
                this.semicolon();
            }

            node.declaration = declaration;

            return this.finish(node, 'ExportDefaultDeclaration');
        }

        if(this.is('*')) {
            this.advance();
            node.exported = null;

            if(this.eatName('as')) {
                node.exported = this.parseModuleExportName();
                this.recordExport(this.propertyKeyName(node.exported), node.exported);
            }

            this.expectName('from');
            this.parseModuleSource(node);
            this.semicolon();

            return this.finish(node, 'ExportAllDeclaration');
        }

        if(this.is('{')) {
            this.advance();
            node.specifiers  = [];
            node.declaration = null;

            named: while(!this.eat('}')) {
                specifier = this.begin(this.peek());
                specifier.local    = this.parseModuleExportName();
                specifier.exported = this.eatName('as') ? this.parseModuleExportName() : specifier.local;
                this.recordExport(this.propertyKeyName(specifier.exported), specifier.exported);
                node.specifiers.push(this.finish(specifier, 'ExportSpecifier'));

                if(!this.is('}'))
                    this.expect(',');
            }

            node.source = null;

            if(this.isName('from')) {
                this.advance();
                this.parseModuleSource(node);
            } else {
                // Without `from`, each local name must be a plain identifier reference.
                for(var index = 0; index < node.specifiers.length; ++index) {
                    var local = node.specifiers[index].local;

                    if(local.type !== 'Identifier')
                        this.fail("A string export name needs 'from'", local);

                    this.checkIdentifier(local.name, local, false);
                }
            }

            this.semicolon();

            return this.finish(node, 'ExportNamedDeclaration');
        }

        node.specifiers = [];
        node.source     = null;
        token = this.token(true);
        declaration = this.parseStatementListItem(false);

        if(!(declaration.type === 'VariableDeclaration' || declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassDeclaration'))
            this.unexpected(token, "Expected a declaration after 'export'");

        if(declaration.type === 'VariableDeclaration' && (declaration.kind === 'using' || declaration.kind === 'await using'))
            this.fail("'using' declarations cannot be exported", declaration);

        var names = declaration.type === 'VariableDeclaration' ? [] : [declaration.id];

        if(declaration.type === 'VariableDeclaration')
            for(var item = 0; item < declaration.declarations.length; ++item)
                this.boundNames(declaration.declarations[item].id, names);

        for(var position = 0; position < names.length; ++position)
            this.recordExport(names[position].name, names[position]);

        node.declaration = declaration;

        return this.finish(node, 'ExportNamedDeclaration');
    };

    /*
     * parse
     * Parses a whole program. Unless the caller chose the Module goal, the file is
     * read as a Script; if that meets a top-level import or export declaration (or
     * a "use module" flag), it is read again as a Module (GRAMMAR.md §3).
     *
     * Input:  source  — the program text
     *         options — { module: bool, use: object, ban: object }
     * Output: Program node
     */
    function parse(source /*:string*/, options /*:object*/) /*:object*/ {
        var parser;

        if(!options.module) {
            parser = new Parser(source, options);
            parser.detecting = true;

            try {
                return parser.parseProgram();
            } catch(error) {
                if(error == null || error.restartAsModule !== true)
                    throw error;
            }
        }

        parser = new Parser(source, { module: true, use: options.use, ban: options.ban });

        return parser.parseProgram();
    }

    // ================================================================
    // 5. Scope Analysis
    // ================================================================
    // Resolves every identifier to the binding it names (ECMA-262 §9.1
    // Environment Records), raises the early errors that need whole scopes
    // (duplicate declarations, §14.2.1.1 and §15.2.1), and records what lowering
    // needs: which names each function sees, which bindings closures capture, and
    // which lexical bindings live inside loops.

    /*
     * Scope
     * kind: program, function, block, catch, class, for, switch, with.
     * `fn` is the nearest program or function scope: where `var` lands in ES3.
     */
    function Scope(kind /*:string*/, node /*:object*/, parent /*:?Scope*/) {
        this.kind     = kind;
        this.node     = node;
        this.parent   = parent;
        this.fn       = (kind === 'function' || kind === 'program') ? this : parent.fn;
        this.bindings = {};
        this.loop     = parent != null && (parent.loop || (kind === 'for'));
        this.loopNode = kind === 'for' ? node : (parent != null ? parent.loopNode : null);
    }

    /*
     * Binding
     * One declared name. `kind` is var, function, param, let, const, class,
     * class-name (the inner, immutable name of a class), catch, import, using.
     */
    function Binding(name /*:string*/, kind /*:string*/, scope /*:Scope*/, node /*:object*/) {
        this.name       = name;
        this.kind       = kind;
        this.scope      = scope;
        this.node       = node;
        this.references = [];
        this.writes     = 0;
        this.captured   = false;
        this.loopCaptured = false;
        this.output     = name;
    }

    Binding.prototype.isLexical = function() /*:boolean*/ {
        return this.kind === 'let' || this.kind === 'const' || this.kind === 'class' || this.kind === 'class-name' || this.kind === 'using';
    };

    // The fields of each node type that hold child nodes, in evaluation order.
    // Fields named here are walked; everything else is data.
    var CHILDREN = {
        'Program': ['body']
        , 'ExpressionStatement': ['expression']
        , 'BlockStatement': ['body']
        , 'StaticBlock': ['body']
        , 'EmptyStatement': []
        , 'DebuggerStatement': []
        , 'WithStatement': ['object', 'body']
        , 'ReturnStatement': ['argument']
        , 'LabeledStatement': ['body']
        , 'BreakStatement': []
        , 'ContinueStatement': []
        , 'IfStatement': ['test', 'consequent', 'alternate']
        , 'SwitchStatement': ['discriminant', 'cases']
        , 'SwitchCase': ['test', 'consequent']
        , 'ThrowStatement': ['argument']
        , 'TryStatement': ['block', 'handler', 'finalizer']
        , 'CatchClause': ['param', 'body']
        , 'WhileStatement': ['test', 'body']
        , 'DoWhileStatement': ['body', 'test']
        , 'ForStatement': ['init', 'test', 'update', 'body']
        , 'ForInStatement': ['left', 'right', 'body']
        , 'ForOfStatement': ['left', 'right', 'body']
        , 'FunctionDeclaration': ['id', 'params', 'body']
        , 'FunctionExpression': ['id', 'params', 'body']
        , 'ArrowFunctionExpression': ['params', 'body']
        , 'VariableDeclaration': ['declarations']
        , 'VariableDeclarator': ['id', 'init']
        , 'ClassDeclaration': ['decorators', 'id', 'superClass', 'body']
        , 'ClassExpression': ['decorators', 'id', 'superClass', 'body']
        , 'ClassBody': ['body']
        , 'ClassMethod': ['decorators', 'key', 'params', 'body']
        , 'ClassPrivateMethod': ['decorators', 'key', 'params', 'body']
        , 'ClassProperty': ['decorators', 'key', 'value']
        , 'ClassPrivateProperty': ['decorators', 'key', 'value']
        , 'ClassAccessorProperty': ['decorators', 'key', 'value']
        , 'ImportDeclaration': ['specifiers', 'source']
        , 'ImportSpecifier': ['imported', 'local']
        , 'ImportDefaultSpecifier': ['local']
        , 'ImportNamespaceSpecifier': ['local']
        , 'ExportNamedDeclaration': ['declaration', 'specifiers', 'source']
        , 'ExportSpecifier': ['local', 'exported']
        , 'ExportDefaultDeclaration': ['declaration']
        , 'ExportAllDeclaration': ['exported', 'source']
        , 'Identifier': []
        , 'PrivateName': []
        , 'ThisExpression': []
        , 'Super': []
        , 'NullLiteral': []
        , 'BooleanLiteral': []
        , 'NumericLiteral': []
        , 'BigIntLiteral': []
        , 'StringLiteral': []
        , 'RegExpLiteral': []
        , 'TemplateLiteral': ['quasis', 'expressions']
        , 'TemplateElement': []
        , 'TaggedTemplateExpression': ['tag', 'quasi']
        , 'ArrayExpression': ['elements']
        , 'ObjectExpression': ['properties']
        , 'ObjectProperty': ['key', 'value']
        , 'ObjectMethod': ['key', 'params', 'body']
        , 'SpreadElement': ['argument']
        , 'RestElement': ['argument']
        , 'ArrayPattern': ['elements']
        , 'ObjectPattern': ['properties']
        , 'AssignmentPattern': ['left', 'right']
        , 'UnaryExpression': ['argument']
        , 'ThrowExpression': ['argument']
        , 'UpdateExpression': ['argument']
        , 'BinaryExpression': ['left', 'right']
        , 'LogicalExpression': ['left', 'right']
        , 'AssignmentExpression': ['left', 'right']
        , 'ConditionalExpression': ['test', 'consequent', 'alternate']
        , 'CallExpression': ['callee', 'arguments']
        , 'OptionalCallExpression': ['callee', 'arguments']
        , 'NewExpression': ['callee', 'arguments']
        , 'MemberExpression': ['object', 'property']
        , 'OptionalMemberExpression': ['object', 'property']
        , 'SequenceExpression': ['expressions']
        , 'YieldExpression': ['argument']
        , 'AwaitExpression': ['argument']
        , 'MetaProperty': []
        , 'ImportExpression': ['source', 'options']
        , 'TopicReference': []
        , 'DotAssignBase': []
        , 'ImportAttribute': []
    };

    /*
     * Analyzer
     * Builds the scope tree for a Program and resolves every reference.
     *
     * Output (on nodes):
     *   Identifier.binding     — the Binding a reference or declaration names
     *                            (null for a global or undeclared name)
     *   function nodes .scope  — the function's Scope, with .usesThis,
     *                            .usesArguments, .usesNewTarget, .hasDirectEval
     *   block-like nodes .scope
     * Output (returned): { program, names } — `names`, every identifier name in
     *   the file, for the name service.
     */
    function Analyzer(program /*:object*/, source /*:string*/) {
        this.program = program;
        this.source  = source;
        this.names   = {};
        this.scope   = null;
        this.pending = [];
    }

    /*
     * Analyzer.prototype.fail
     * An early error found during analysis.
     */
    Analyzer.prototype.fail = function(message /*:string*/, node /*:object*/) /*:void*/ {
        throw inputError(SyntaxError, message, this.source, node.start, node.line, node.column);
    };

    /*
     * Analyzer.prototype.enter / leave
     */
    Analyzer.prototype.enter = function(kind /*:string*/, node /*:object*/) /*:Scope*/ {
        var scope = new Scope(kind, node, this.scope);

        node.scope = scope;
        this.scope = scope;

        return scope;
    };

    Analyzer.prototype.leave = function() /*:void*/ {
        this.scope = this.scope.parent;
    };

    /*
     * Analyzer.prototype.isLexicalKind
     * Whether a declaration kind is lexically scoped in `scope`. A function
     * declaration is lexical in a block and at the top of a Module, and var-like
     * at the top of a Script or function (§14.2.2, §16.2.1.2).
     */
    Analyzer.prototype.isLexicalKind = function(kind /*:string*/, scope /*:Scope*/) /*:boolean*/ {
        if(kind === 'function')
            return !(scope.kind === 'function' || (scope.kind === 'program' && !scope.isModule));

        return kind === 'let' || kind === 'const' || kind === 'class' || kind === 'using' || kind === 'import' || kind === 'class-name';
    };

    /*
     * Analyzer.prototype.declare
     * Adds a binding to `scope`. A lexical name may not be declared twice in one
     * scope, nor alongside a var-like name (§14.2.1.1, §15.2.1, §16.1.1) — except
     * that sloppy code may repeat a plain block function (§B.3.2.4). Repeated
     * var-like declarations share one binding.
     */
    Analyzer.prototype.declare = function(scope /*:Scope*/, id /*:object*/, kind /*:string*/, blockFunction /*:?boolean*/) /*:Binding*/ {
        var key      = '$' + id.name
            , existing = own(scope.bindings, key) ? scope.bindings[key] : null
            , lexical  = this.isLexicalKind(kind, scope)
            , binding;

        this.names[id.name] = true;

        if(existing != null) {
            if(lexical || existing.lexical) {
                if(!(blockFunction && existing.blockFunction && !scope.fn.strict))
                    this.fail("'" + id.name + "' has already been declared", id);
            }

            if(kind === 'function') {
                existing.kind = 'function';
                existing.node = id;
            }

            id.binding = existing;

            return existing;
        }

        binding = new Binding(id.name, kind, scope, id);
        binding.lexical       = lexical;
        binding.blockFunction = !!blockFunction;
        scope.bindings[key]   = binding;
        id.binding            = binding;

        return binding;
    };

    /*
     * Analyzer.prototype.checkVarCrossing
     * A var declared anywhere inside a block may not share a name with one of the
     * block's lexical declarations (§14.2.1.1: LexicallyDeclaredNames and
     * VarDeclaredNames of the same StatementList must be disjoint).
     */
    Analyzer.prototype.checkVarCrossing = function(list /*:Array*/, scope /*:Scope*/) /*:void*/ {
        var names = [];

        for(var index = 0; index < list.length; ++index)
            varNamesOf(list[index], names);

        for(var position = 0; position < names.length; ++position) {
            var key = '$' + names[position].name;

            if(own(scope.bindings, key) && scope.bindings[key].lexical)
                this.fail("'" + names[position].name + "' has already been declared", names[position]);
        }
    };

    /*
     * Analyzer.prototype.lookup
     * The binding a name resolves to from `scope`, or null for a global.
     */
    Analyzer.prototype.lookup = function(scope /*:Scope*/, name /*:string*/) /*:?Binding*/ {
        var key = '$' + name;

        while(scope != null) {
            if(own(scope.bindings, key))
                return scope.bindings[key];

            scope = scope.parent;
        }

        return null;
    };

    /*
     * Analyzer.prototype.analyze
     * Runs the analysis over the whole program.
     */
    Analyzer.prototype.analyze = function() /*:object*/ {
        var program = this.program
            , scope   = this.enter('program', program);

        scope.strict = program.strict;
        scope.isModule = program.sourceType === 'module';
        this.hoist(program.body, scope, scope);
        this.walkList(program.body);
        this.leave();
        this.resolvePending();

        return { program: program, names: this.names, scope: scope };
    };

    /*
     * Analyzer.prototype.hoist
     * Declares the names a statement list introduces, before any of it runs:
     * var and function declarations go to `fnScope`, lexical declarations to
     * `blockScope` (§9.1.1 FunctionDeclarationInstantiation, §14.2.3
     * BlockDeclarationInstantiation).
     */
    Analyzer.prototype.hoist = function(list /*:Array*/, blockScope /*:Scope*/, fnScope /*:Scope*/) /*:void*/ {
        for(var index = 0; index < list.length; ++index)
            this.hoistStatement(list[index], blockScope, fnScope, true);

        // Vars inside this block were already declared on the function; check they
        // do not cross one of this block's lexical names.
        if(blockScope !== fnScope)
            this.checkVarCrossing(list, blockScope);
    };

    /*
     * Analyzer.prototype.hoistStatement
     * Declarations made by one statement. `top` is true for statements directly
     * in the list (lexical declarations count only there); var declarations are
     * found at any depth inside nested statements, but not inside functions.
     */
    Analyzer.prototype.hoistStatement = function(node /*:object*/, blockScope /*:Scope*/, fnScope /*:Scope*/, top /*:boolean*/) /*:void*/ {
        var index, names;

        if(node == null)
            return;

        switch(node.type) {
            case 'VariableDeclaration': {
                if(node.kind === 'var') {
                    for(index = 0; index < node.declarations.length; ++index) {
                        names = boundNamesOf(node.declarations[index].id, []);

                        for(var position = 0; position < names.length; ++position)
                            this.declare(fnScope, names[position], 'var');
                    }
                } else if(top) {
                    for(index = 0; index < node.declarations.length; ++index) {
                        names = boundNamesOf(node.declarations[index].id, []);

                        for(var item = 0; item < names.length; ++item)
                            this.declare(blockScope, names[item], node.kind === 'await using' ? 'using' : node.kind);
                    }
                }
            } break;

            case 'FunctionDeclaration': {
                if(!top)
                    break;

                if(blockScope === fnScope) {
                    this.declare(fnScope, node.id, 'function');
                } else {
                    var binding = this.declare(blockScope, node.id, 'function', !node.generator && !node.async);

                    binding.declaration   = node;
                    node.blockScope       = blockScope;

                    // Annex B §B.3.2.1: in sloppy code a block function is also a var
                    // of the function, unless that would clash with a lexical name.
                    if(!blockScope.fn.strict && !node.generator && !node.async)
                        this.pending.push({ node: node, scope: blockScope });
                }
            } break;

            case 'ClassDeclaration': {
                if(top)
                    this.declare(blockScope, node.id, 'class');
            } break;

            case 'ImportDeclaration': {
                for(index = 0; index < node.specifiers.length; ++index)
                    this.declare(blockScope, node.specifiers[index].local, 'import');
            } break;

            case 'ExportNamedDeclaration':
            case 'ExportDefaultDeclaration': {
                if(node.declaration != null && node.declaration.id != null && (node.declaration.type === 'FunctionDeclaration' || node.declaration.type === 'ClassDeclaration' || node.declaration.type === 'VariableDeclaration'))
                    this.hoistStatement(node.declaration, blockScope, fnScope, true);
                else if(node.declaration != null && node.declaration.type === 'VariableDeclaration')
                    this.hoistStatement(node.declaration, blockScope, fnScope, true);
            } break;

            case 'IfStatement': {
                this.hoistStatement(node.consequent, blockScope, fnScope, false);
                this.hoistStatement(node.alternate, blockScope, fnScope, false);

                // Annex B §B.3.3: `if (x) function f() {}` acts as if braced.
                if(node.consequent.type === 'FunctionDeclaration')
                    this.pending.push({ node: node.consequent, scope: null });

                if(node.alternate != null && node.alternate.type === 'FunctionDeclaration')
                    this.pending.push({ node: node.alternate, scope: null });
            } break;

            case 'LabeledStatement': {
                this.hoistStatement(node.body, blockScope, fnScope, top);
            } break;

            case 'BlockStatement': {
                for(index = 0; index < node.body.length; ++index)
                    this.hoistStatement(node.body[index], blockScope, fnScope, false);
            } break;

            case 'WhileStatement':
            case 'DoWhileStatement':
            case 'WithStatement': {
                this.hoistStatement(node.body, blockScope, fnScope, false)
            } break;

            case 'ForStatement': {
                this.hoistStatement(node.init, blockScope, fnScope, false);
                this.hoistStatement(node.body, blockScope, fnScope, false);
            } break;

            case 'ForInStatement':
            case 'ForOfStatement': {
                this.hoistStatement(node.left, blockScope, fnScope, false);
                this.hoistStatement(node.body, blockScope, fnScope, false);
            } break;

            case 'SwitchStatement': {
                for(index = 0; index < node.cases.length; ++index)
                    for(var statement = 0; statement < node.cases[index].consequent.length; ++statement)
                        this.hoistStatement(node.cases[index].consequent[statement], blockScope, fnScope, false);
            } break;

            case 'TryStatement': {
                this.hoistStatement(node.block, blockScope, fnScope, false);

                if(node.handler != null)
                    this.hoistStatement(node.handler.body, blockScope, fnScope, false);

                this.hoistStatement(node.finalizer, blockScope, fnScope, false);
            } break;
        } // :switch node.type
    };

    /*
     * Analyzer.prototype.resolvePending
     * Annex B block functions (§B.3.2.1): each becomes a var of its function too,
     * unless a lexical declaration of the same name sits between the block and the
     * function, or the function has a parameter list it would clash with.
     */
    Analyzer.prototype.resolvePending = function() /*:void*/ {
        pending: for(var index = 0; index < this.pending.length; ++index) {
            var entry = this.pending[index]
                , node  = entry.node
                , scope = node.blockScope != null ? node.blockScope.parent : null
                , fnScope = node.blockScope != null ? node.blockScope.fn : null
                , key   = '$' + node.id.name;

            if(scope == null)
                continue pending;

            clash: while(scope != null && scope !== fnScope.parent) {
                if(own(scope.bindings, key) && scope.bindings[key].isLexical())
                    continue pending;

                if(scope === fnScope)
                    break clash;

                scope = scope.parent;
            }

            // A var binding only Annex B functions make records them, so eval code
            // can leave them unhoisted (§B.3.2.3, Interpreter.prototype.evalCode).
            if(!own(fnScope.bindings, key)) {
                fnScope.bindings[key] = new Binding(node.id.name, 'var', fnScope, node.id);
                fnScope.bindings[key].annexBNodes = [];
            }

            node.annexB = fnScope.bindings[key];

            if(node.annexB.annexBNodes != null)
                node.annexB.annexBNodes.push(node);
        }
    };

    /*
     * Analyzer.prototype.walkList / walk
     * Visits nodes in evaluation order, opening scopes and resolving references.
     */
    Analyzer.prototype.walkList = function(list /*:Array*/) /*:void*/ {
        for(var index = 0; index < list.length; ++index)
            this.walk(list[index]);
    };

    Analyzer.prototype.walk = function(node /*:?object*/) /*:void*/ {
        var scope, fields, index;

        if(node == null)
            return;

        switch(node.type) {
            case 'Identifier': {
                this.reference(node, false)
            } break;

            case 'FunctionDeclaration':
            case 'FunctionExpression':
            case 'ArrowFunctionExpression':
            case 'ObjectMethod':
            case 'ClassMethod':
            case 'ClassPrivateMethod': {
                this.walkFunction(node)
            } break;

            case 'BlockStatement':
            case 'StaticBlock': {
                if(node.type === 'StaticBlock') {
                    scope = this.enter('function', node);
                    scope.strict = true;
                    scope.isStaticBlock = true;
                    this.hoist(node.body, scope, scope);
                } else {
                    scope = this.enter('block', node);
                    this.hoist(node.body, scope, scope.fn);
                }

                this.walkList(node.body);
                this.leave();
            } break;

            case 'SwitchStatement': {
                this.walk(node.discriminant);
                scope = this.enter('switch', node);

                for(index = 0; index < node.cases.length; ++index)
                    this.hoist(node.cases[index].consequent, scope, scope.fn);

                for(index = 0; index < node.cases.length; ++index) {
                    this.walk(node.cases[index].test);
                    this.walkList(node.cases[index].consequent);
                }

                this.leave();
            } break;

            case 'ForStatement':
            case 'ForInStatement':
            case 'ForOfStatement': {
                this.walkFor(node)
            } break;

            case 'WhileStatement':
            case 'DoWhileStatement': {
                scope = this.enter('for', node);
                this.walk(node.test);
                this.walk(node.body);
                this.leave();
            } break;

            case 'CatchClause': {
                scope = this.enter('catch', node);

                if(node.param != null) {
                    var names = boundNamesOf(node.param, []);

                    for(index = 0; index < names.length; ++index)
                        this.declare(scope, names[index], 'catch');

                    this.walkPattern(node.param);
                }

                // The catch body's own lexical names may not repeat the parameter's.
                var body = this.enter('block', node.body);

                this.hoist(node.body.body, body, body.fn);

                for(var key in body.bindings)
                    if(own(body.bindings, key) && own(scope.bindings, key) && body.bindings[key].lexical)
                        this.fail("'" + body.bindings[key].name + "' has already been declared", body.bindings[key].node);

                // Annex B §B.3.4 lets a var repeat the catch parameter only when the
                // parameter is a plain name.
                if(node.param != null && node.param.type !== 'Identifier') {
                    var crossing = varNamesOf(node.body, []);

                    for(index = 0; index < crossing.length; ++index)
                        if(own(scope.bindings, '$' + crossing[index].name))
                            this.fail("'" + crossing[index].name + "' has already been declared", crossing[index]);
                }

                this.walkList(node.body.body);
                this.leave();
                this.leave();
            } break;

            case 'ClassDeclaration':
            case 'ClassExpression': {
                this.walkClass(node)
            } break;

            case 'VariableDeclarator': {
                this.walkPattern(node.id);
                this.walk(node.init);
            } break;

            case 'MemberExpression':
            case 'OptionalMemberExpression': {
                this.walk(node.object);

                if(node.computed)
                    this.walk(node.property);
            } break;

            case 'ObjectProperty': {
                if(node.computed)
                    this.walk(node.key);

                this.walk(node.value);
            } break;

            case 'ClassProperty':
            case 'ClassPrivateProperty':
            case 'ClassAccessorProperty': {
                if(node.computed)
                    this.walk(node.key);
            } break;

            case 'LabeledStatement': {
                this.walk(node.body)
            } break;

            case 'BreakStatement':
            case 'ContinueStatement': {
            } break;

            case 'ThisExpression': {
                this.markThis('usesThis')
            } break;

            case 'MetaProperty': {
                if(node.meta.name === 'new')
                    this.markThis('usesNewTarget');
            } break;

            case 'Super': {
                this.markThis('usesSuper')
            } break;

            case 'AssignmentExpression': {
                this.walkPattern(node.left);
                this.walk(node.right);
            } break;

            case 'UpdateExpression': {
                this.walk(node.argument);
                this.markWrite(node.argument);
            } break;

            case 'CallExpression': {
                // A direct eval (§13.3.6.1) needs the caller's scope at run time.
                if(node.callee.type === 'Identifier' && node.callee.name === 'eval' && this.lookup(this.scope, 'eval') == null)
                    this.markThis('hasDirectEval');

                this.walk(node.callee);
                this.walkList(node.arguments);
            } break;

            case 'WithStatement': {
                this.walk(node.object);
                scope = this.enter('with', node);
                this.walk(node.body);
                this.leave();
            } break;

            case 'ImportSpecifier':
            case 'ImportDefaultSpecifier':
            case 'ImportNamespaceSpecifier': {
            } break;

            case 'ExportSpecifier': {
                if(this.program.sourceType === 'module' && node.local.type === 'Identifier' && !this.exportSource)
                    this.reference(node.local, false);
            } break;

            case 'ExportNamedDeclaration': {
                this.exportSource = node.source != null;
                this.walk(node.declaration);
                this.walkList(node.specifiers);
                this.exportSource = false;
            } break;

            case 'ExportAllDeclaration':
            case 'ImportDeclaration': {
            } break;

            default: {
                fields = CHILDREN[node.type];

                if(fields == null)
                    throw internalError("scope analysis met an unknown node type: " + node.type);

                fields: for(index = 0; index < fields.length; ++index) {
                    var child = node[fields[index]];

                    if(child == null)
                        continue fields;

                    if(isArray(child))
                        this.walkList(child);
                    else
                        this.walk(child);
                }
            } break;
        } // :switch node.type
    };

    /*
     * Analyzer.prototype.markThis
     * Records a this / arguments / new.target / super / eval use on the nearest
     * function that has its own `this` (arrows and class fields inherit it).
     */
    Analyzer.prototype.markThis = function(flag /*:string*/) /*:void*/ {
        var scope = this.scope.fn;

        while(scope.node.type === 'ArrowFunctionExpression' && scope.parent != null) {
            scope[flag] = true;
            scope = scope.parent.fn;
        }

        scope[flag] = true;
    };

    /*
     * Analyzer.prototype.reference
     * Resolves one identifier reference and records how it is used.
     */
    Analyzer.prototype.reference = function(node /*:object*/, write /*:boolean*/) /*:void*/ {
        var binding = this.lookup(this.scope, node.name)
            , scope   = this.scope;

        this.names[node.name] = true;
        node.binding = binding;
        node.scopeAt = scope;

        if(node.name === 'arguments' && binding == null)
            this.markThis('usesArguments');

        if(binding == null)
            return;

        binding.references.push(node);

        if(write)
            ++binding.writes;

        if(scope.fn !== binding.scope.fn) {
            binding.captured = true;

            // Captured inside a loop that also contains the binding's scope: each
            // iteration needs its own copy (§14.7.4.4 CreatePerIterationEnvironment).
            if(binding.scope.loop && binding.isLexical())
                binding.loopCaptured = true;

            if(binding.kind === 'let' || binding.kind === 'const' || binding.kind === 'catch')
                if(binding.scope.loop)
                    binding.loopCaptured = true;
        }
    };

    /*
     * Analyzer.prototype.markWrite
     * Records an assignment to a plain name.
     */
    Analyzer.prototype.markWrite = function(target /*:object*/) /*:void*/ {
        if(target.type === 'Identifier' && target.binding != null)
            ++target.binding.writes;
    };

    /*
     * Analyzer.prototype.walkPattern
     * A binding or assignment target: names in it are written, defaults and
     * computed keys are evaluated.
     */
    Analyzer.prototype.walkPattern = function(node /*:?object*/) /*:void*/ {
        var index;

        if(node == null)
            return;

        switch(node.type) {
            case 'Identifier': {
                this.reference(node, true)
            } break;

            case 'ArrayPattern': {
                for(index = 0; index < node.elements.length; ++index)
                    this.walkPattern(node.elements[index]);
            } break;

            case 'ObjectPattern': {
                for(index = 0; index < node.properties.length; ++index) {
                    var property = node.properties[index];

                    if(property.type === 'RestElement') {
                        this.walkPattern(property.argument);
                    } else {
                        if(property.computed)
                            this.walk(property.key);

                        this.walkPattern(property.value);
                    }
                }
            } break;

            case 'AssignmentPattern': {
                this.walkPattern(node.left);
                this.walk(node.right);
            } break;

            case 'RestElement': {
                this.walkPattern(node.argument)
            } break;

            default: {
                this.walk(node)
            } break;
        } // :switch node.type
    };

    /*
     * Analyzer.prototype.walkFunction
     * A function: its own scope holds parameters, `arguments`, and the body's
     * declarations. The scope records whether the function is strict.
     */
    Analyzer.prototype.walkFunction = function(node /*:object*/) /*:void*/ {
        var scope, names, index, body;

        if(node.type === 'ClassMethod' || node.type === 'ClassPrivateMethod' || node.type === 'ObjectMethod') {
            if(node.computed)
                this.walk(node.key);
        }

        if(node.type === 'FunctionExpression' && node.id != null) {
            // A named function expression sees its own name in a scope of its own.
            scope = this.enter('block', { type: 'FunctionName' });
            this.declare(scope, node.id, 'const');
            node.nameScope = scope;
        }

        scope = this.enter('function', node);
        body  = node.body;
        scope.strict = this.isStrictFunction(node, scope.parent);
        scope.isArrow = node.type === 'ArrowFunctionExpression';

        names = [];

        for(index = 0; index < node.params.length; ++index)
            boundNamesOf(node.params[index], names);

        for(index = 0; index < names.length; ++index)
            this.declare(scope, names[index], 'param');

        scope.hasSimpleParams = true;

        for(index = 0; index < node.params.length; ++index)
            if(node.params[index].type !== 'Identifier')
                scope.hasSimpleParams = false;

        if(body.type === 'BlockStatement')
            this.hoist(body.body, scope, scope);

        for(index = 0; index < node.params.length; ++index)
            this.walkPattern(node.params[index]);

        if(body.type === 'BlockStatement')
            this.walkList(body.body);
        else
            this.walk(body);

        this.leave();

        if(node.nameScope != null)
            this.leave();

        if(node.type === 'FunctionDeclaration' && node.id != null)
            this.names[node.id.name] = true;
    };

    /*
     * Analyzer.prototype.isStrictFunction
     * Whether a function's code is strict: inherited, or its own "use strict".
     */
    Analyzer.prototype.isStrictFunction = function(node /*:object*/, outer /*:Scope*/) /*:boolean*/ {
        var body = node.body;

        if(outer != null && outer.fn.strict)
            return true;

        if(node.type === 'ClassMethod' || node.type === 'ClassPrivateMethod')
            return true;

        if(body.type !== 'BlockStatement')
            return false;

        for(var index = 0; index < body.body.length; ++index) {
            var statement = body.body[index];

            if(statement.directive == null)
                return false;

            if(statement.directive === 'use strict')
                return true;
        }

        return false;
    };

    /*
     * Analyzer.prototype.walkFor
     * for / for-in / for-of: a `let` or `const` head gets its own scope, inside
     * the loop, so each iteration can have its own copy of it.
     */
    Analyzer.prototype.walkFor = function(node /*:object*/) /*:void*/ {
        var head  = node.type === 'ForStatement' ? node.init : node.left
            , scope = this.enter('for', node)
            , names, index;

        if(head != null && head.type === 'VariableDeclaration' && head.kind !== 'var') {
            for(index = 0; index < head.declarations.length; ++index) {
                names = boundNamesOf(head.declarations[index].id, []);

                for(var position = 0; position < names.length; ++position)
                    this.declare(scope, names[position], head.kind === 'await using' ? 'using' : head.kind);
            }

            this.checkVarCrossing([node.body], scope);
        }

        if(node.type === 'ForStatement') {
            this.walk(node.init);
            this.walk(node.test);
            this.walk(node.update);
        } else {
            // The right side is evaluated in a scope where the head's names are in
            // their temporal dead zone (§14.7.5.6 ForIn/OfHeadEvaluation).
            this.walk(node.right);

            if(head.type === 'VariableDeclaration')
                this.walk(head);
            else
                this.walkPattern(head);
        }

        this.walk(node.body);
        this.leave();
    };

    /*
     * Analyzer.prototype.walkClass
     * A class: its name is visible inside as an immutable binding (§15.7.14);
     * the heritage expression is evaluated inside that scope too.
     */
    Analyzer.prototype.walkClass = function(node /*:object*/) /*:void*/ {
        var scope;

        // Class decorators are evaluated before the class scope exists; element
        // decorators inside it, like computed keys (ESX proposal, decorators).
        this.walkList(node.decorators || []);
        scope = this.enter('class', node);
        scope.strict = true;

        if(node.id != null)
            this.declare(scope, { type: 'Identifier', name: node.id.name, start: node.id.start, end: node.id.end, line: node.id.line, column: node.id.column }, 'class-name');

        this.walk(node.superClass);

        members: for(var index = 0; index < node.body.body.length; ++index) {
            var member = node.body.body[index];

            this.walkList(member.decorators || []);

            if(member.type === 'ClassProperty' || member.type === 'ClassPrivateProperty' || member.type === 'ClassAccessorProperty') {
                if(member.computed)
                    this.walk(member.key);

                // A field initializer runs like a method body: its own `this`.
                var fieldScope = this.enter('function', member);

                fieldScope.strict = true;
                fieldScope.isField = true;
                this.walk(member.value);
                this.leave();

                continue members;
            }

            this.walk(member);
        }

        this.leave();
    };

    /*
     * boundNamesOf
     * The identifiers a binding pattern declares (§8.2.1 BoundNames).
     */
    function boundNamesOf(node /*:?object*/, out /*:Array*/) /*:Array*/ {
        var index;

        if(node == null)
            return out;

        switch(node.type) {
            case 'Identifier': {
                out.push(node)
            } break;

            case 'AssignmentPattern': {
                boundNamesOf(node.left, out)
            } break;

            case 'RestElement': {
                boundNamesOf(node.argument, out)
            } break;

            case 'ArrayPattern': {
                for(index = 0; index < node.elements.length; ++index)
                    boundNamesOf(node.elements[index], out);
            } break;

            case 'ObjectPattern': {
                for(index = 0; index < node.properties.length; ++index)
                    boundNamesOf(node.properties[index].type === 'RestElement' ? node.properties[index] : node.properties[index].value, out);
            } break;

            case 'VariableDeclaration': {
                for(index = 0; index < node.declarations.length; ++index)
                    boundNamesOf(node.declarations[index].id, out);
            } break;
        } // :switch node.type

        return out;
    }

    /*
     * varNamesOf
     * The names `var` declares inside a statement, at any depth but not inside
     * nested functions (§8.2.6 VarDeclaredNames, without function declarations).
     */
    function varNamesOf(node /*:?object*/, out /*:Array*/) /*:Array*/ {
        var index;

        if(node == null)
            return out;

        switch(node.type) {
            case 'VariableDeclaration': {
                if(node.kind === 'var')
                    boundNamesOf(node, out);
            } break;

            case 'BlockStatement': {
                for(index = 0; index < node.body.length; ++index)
                    varNamesOf(node.body[index], out);
            } break;

            case 'IfStatement': {
                varNamesOf(node.consequent, out);
                varNamesOf(node.alternate, out);
            } break;

            case 'LabeledStatement':
            case 'WhileStatement':
            case 'DoWhileStatement':
            case 'WithStatement': {
                varNamesOf(node.body, out)
            } break;

            case 'ForStatement': {
                varNamesOf(node.init, out);
                varNamesOf(node.body, out);
            } break;

            case 'ForInStatement':
            case 'ForOfStatement': {
                varNamesOf(node.left, out);
                varNamesOf(node.body, out);
            } break;

            case 'SwitchStatement': {
                for(index = 0; index < node.cases.length; ++index)
                    for(var statement = 0; statement < node.cases[index].consequent.length; ++statement)
                        varNamesOf(node.cases[index].consequent[statement], out);
            } break;

            case 'TryStatement': {
                varNamesOf(node.block, out);

                if(node.handler != null)
                    varNamesOf(node.handler.body, out);

                varNamesOf(node.finalizer, out);
            } break;

            case 'ExportNamedDeclaration': {
                varNamesOf(node.declaration, out)
            } break;
        } // :switch node.type

        return out;
    }

    /*
     * analyze
     * Scope analysis for a parsed program (CONTRACT.md §3: its errors are input
     * errors, raised before lowering).
     */
    function analyze(program /*:object*/, source /*:string*/) /*:object*/ {
        var result = new Analyzer(program, source).analyze();

        // A Module's exported local names must be declared (§16.2.1.1).
        if(program.sourceType === 'module')
            checkExports(program, source);

        return result;
    }

    /*
     * checkExports
     * Every `export { name }` without `from` must name a declared binding.
     */
    function checkExports(program /*:object*/, source /*:string*/) /*:void*/ {
        var scope = program.scope;

        for(var index = 0; index < program.body.length; ++index) {
            var statement = program.body[index];

            if(statement.type !== 'ExportNamedDeclaration' || statement.source != null || statement.declaration != null)
                continue;

            for(var item = 0; item < statement.specifiers.length; ++item) {
                var local = statement.specifiers[item].local;

                if(!own(scope.bindings, '$' + local.name))
                    throw inputError(SyntaxError, "Export '" + local.name + "' is not defined", source, local.start, local.line, local.column);
            }
        }
    }

    // ================================================================
    // 6. Lowering Passes
    // ================================================================
    // Lowering turns the ESX tree into an ES3 tree (STYLEGUIDE.md, Stage Rules).
    // The desugaring pass below handles every ESX node type except the bodies of
    // generator and async functions, which keep YieldExpression nodes for the
    // state-machine pass (6b). Each rule's header names its ID (R-…), and
    // PROOF.md argues the rule preserves meaning (CONTRACT.md §2, T2).

    // ---- 6a. ES3 tree builders ----

    function esId(name /*:string*/) /*:object*/ {
        return { type: 'Identifier', name: name };
    }

    function esString(value /*:string*/) /*:object*/ {
        return { type: 'StringLiteral', value: value };
    }

    function esNumber(value /*:number*/) /*:object*/ {
        return { type: 'NumericLiteral', value: value, raw: null };
    }

    function esBoolean(value /*:boolean*/) /*:object*/ {
        return { type: 'BooleanLiteral', value: value };
    }

    function esUndefined() /*:object*/ {
        return { type: 'UnaryExpression', operator: 'void', prefix: true, argument: esNumber(0) };
    }

    function esNull() /*:object*/ {
        return { type: 'NullLiteral' };
    }

    /*
     * esMember
     * `object.name` for a name, `object[key]` for an expression key.
     */
    function esMember(object /*:object*/, key /*:any*/) /*:object*/ {
        if(typeof key === 'string')
            return { type: 'MemberExpression', object: object, property: esId(key), computed: false };

        return { type: 'MemberExpression', object: object, property: key, computed: true };
    }

    function esCall(callee /*:object*/, args /*:Array*/) /*:object*/ {
        return { type: 'CallExpression', callee: callee, arguments: args };
    }

    function esNew(callee /*:object*/, args /*:Array*/) /*:object*/ {
        return { type: 'NewExpression', callee: callee, arguments: args };
    }

    function esAssign(left /*:object*/, right /*:object*/, operator /*:?string*/) /*:object*/ {
        return { type: 'AssignmentExpression', operator: operator || '=', left: left, right: right };
    }

    /*
     * esSequence
     * A comma expression, flattened; a single item is returned as it is.
     */
    function esSequence(list /*:Array*/) /*:object*/ {
        var flat = [];

        for(var index = 0; index < list.length; ++index) {
            if(list[index] == null)
                continue;

            if(list[index].type === 'SequenceExpression' && !list[index].parenthesized)
                flat.push.apply(flat, list[index].expressions);
            else
                flat.push(list[index]);
        }

        return flat.length === 1 ? flat[0] : { type: 'SequenceExpression', expressions: flat };
    }

    function esConditional(test /*:object*/, consequent /*:object*/, alternate /*:object*/) /*:object*/ {
        return { type: 'ConditionalExpression', test: test, consequent: consequent, alternate: alternate };
    }

    function esBinary(operator /*:string*/, left /*:object*/, right /*:object*/) /*:object*/ {
        return { type: operator === '&&' || operator === '||' ? 'LogicalExpression' : 'BinaryExpression', operator: operator, left: left, right: right };
    }

    function esUnary(operator /*:string*/, argument /*:object*/) /*:object*/ {
        return { type: 'UnaryExpression', operator: operator, prefix: true, argument: argument };
    }

    function esStatement(expression /*:object*/, at /*:?object*/) /*:object*/ {
        return place({ type: 'ExpressionStatement', expression: expression }, at);
    }

    function esReturn(argument /*:?object*/, at /*:?object*/) /*:object*/ {
        return place({ type: 'ReturnStatement', argument: argument }, at);
    }

    function esThrow(argument /*:object*/, at /*:?object*/) /*:object*/ {
        return place({ type: 'ThrowStatement', argument: argument }, at);
    }

    function esBlock(body /*:Array*/, at /*:?object*/) /*:object*/ {
        return place({ type: 'BlockStatement', body: body }, at);
    }

    function esIf(test /*:object*/, consequent /*:object*/, alternate /*:?object*/, at /*:?object*/) /*:object*/ {
        return place({ type: 'IfStatement', test: test, consequent: consequent, alternate: alternate || null }, at);
    }

    function esVar(declarations /*:Array*/, at /*:?object*/) /*:object*/ {
        return place({ type: 'VariableDeclaration', kind: 'var', declarations: declarations }, at);
    }

    function esDeclarator(name /*:string*/, init /*:?object*/) /*:object*/ {
        return { type: 'VariableDeclarator', id: esId(name), init: init || null };
    }

    function esFunction(params /*:Array*/, body /*:Array*/, id /*:?string*/) /*:object*/ {
        var names = [];

        for(var index = 0; index < params.length; ++index)
            names.push(typeof params[index] === 'string' ? esId(params[index]) : params[index]);

        return { type: 'FunctionExpression', id: id != null ? esId(id) : null, params: names, body: esBlock(body), generator: false, async: false };
    }

    /*
     * place
     * Copies a source node's position onto a statement built for it, so the
     * printer puts the statement on the original line (synthetic statements stay
     * on the current line).
     */
    function place(node /*:object*/, at /*:?object*/) /*:object*/ {
        if(at != null && at.start != null) {
            node.start = at.start;
            node.end   = at.end;
            node.line  = at.line;
        } else {
            node.synthetic = true;
        }

        return node;
    }

    // ---- 6b. Lowerer ----

    /*
     * Lowerer
     * The desugaring pass. One instance lowers one Program.
     *
     * Input:  analysis — the result of analyze()
     *         source   — the program text
     *         flags    — the program's effective flags { use, ban }
     */
    function Lowerer(analysis /*:object*/, source /*:string*/, flags /*:object*/) {
        this.program = analysis.program;
        this.source  = source;
        this.names   = analysis.names;
        this.flags   = flags;
        this.prefix  = this.choosePrefix();
        this.fn      = null;
        this.counter = 0;
        this.used    = {};
        this.renamed = {};
    }

    /*
     * Lowerer.prototype.choosePrefix
     * The name service's prefix: the shortest "bl" + "$"… that no identifier in
     * the file starts with, so no generated name can collide with a user name.
     */
    Lowerer.prototype.choosePrefix = function() /*:string*/ {
        var prefix = 'bl$';

        search: while(true) {
            for(var name in this.names)
                if(own(this.names, name) && name.slice(0, prefix.length) === prefix) {
                    prefix += '$';

                    continue search;
                }

            return prefix;
        }
    };

    /*
     * Lowerer.prototype.fresh
     * A generated name with a role, unique in the file.
     */
    Lowerer.prototype.fresh = function(role /*:string*/) /*:string*/ {
        return this.prefix + role + (++this.counter);
    };

    /*
     * Lowerer.prototype.runtime
     * A reference to a runtime helper: `bl$.name` (section 9).
     */
    Lowerer.prototype.runtime = function(name /*:string*/) /*:object*/ {
        this.used[name] = true;

        return esMember(esId(this.prefix), name);
    };

    /*
     * Lowerer.prototype.call
     * `bl$.name(args)`.
     */
    Lowerer.prototype.call = function(name /*:string*/, args /*:Array*/) /*:object*/ {
        return esCall(this.runtime(name), args);
    };

    /*
     * Lowerer.prototype.enterFunction
     * Starts lowering a function body: a fresh set of temps and hoisted names.
     * `scope` is the analysis Scope of the function (or the program).
     */
    Lowerer.prototype.enterFunction = function(scope /*:object*/, isArrow /*:boolean*/) /*:object*/ {
        var fn = {
            outer: this.fn
            , scope: scope
            , isArrow: isArrow
            , temps: []
            , live: 0
            , vars: []
            , varSeen: {}
            , prologue: []
            , strict: scope != null && !!scope.strict
            , thisName: null
            , argumentsName: null
            , newTargetName: null
            , home: isArrow ? null : this.home
            , ctorInfo: null
        };

        this.fn = fn;

        return fn;
    };

    Lowerer.prototype.exitFunction = function() /*:void*/ {
        this.fn = this.fn.outer;
    };

    /*
     * Lowerer.prototype.temp / release
     * Every temporary is used at exactly one place in the output, so no two uses
     * can ever overlap: a temp is assigned and then read within one expression,
     * and that expression cannot run again in the same function activation before
     * the read (STYLEGUIDE.md, Evaluation order). All are declared on the
     * function's first line. `release` is kept so call sites stay balanced.
     */
    Lowerer.prototype.temp = function() /*:string*/ {
        var fn   = this.fn
            , name = this.prefix + 't' + fn.temps.length;

        fn.temps.push(name);

        return name;
    };

    Lowerer.prototype.release = function(count /*:number*/) /*:void*/ {
    };

    /*
     * Lowerer.prototype.hoistVar
     * Declares a var on the current function's first line (once).
     */
    Lowerer.prototype.hoistVar = function(name /*:string*/) /*:void*/ {
        if(own(this.fn.varSeen, '$' + name))
            return;

        this.fn.varSeen['$' + name] = true;
        this.fn.vars.push(name);
    };

    /*
     * Lowerer.prototype.nonArrow
     * The nearest enclosing function context that has its own `this`.
     */
    Lowerer.prototype.nonArrow = function() /*:object*/ {
        var fn = this.fn;

        while(fn.isArrow && fn.outer != null)
            fn = fn.outer;

        return fn;
    };

    /*
     * Lowerer.prototype.functionPrologue
     * The var declarations a lowered function starts with: hoisted names, temps,
     * and the this / arguments aliases its arrows use. One line, before the body.
     */
    Lowerer.prototype.functionPrologue = function(fn /*:object*/) /*:Array*/ {
        var declarations = []
            , index;

        for(index = 0; index < fn.vars.length; ++index)
            declarations.push(esDeclarator(fn.vars[index], null));

        for(index = 0; index < fn.temps.length; ++index)
            declarations.push(esDeclarator(fn.temps[index], null));

        if(fn.thisName != null && !(fn.ctorInfo != null && fn.ctorInfo.derived))
            declarations.push(esDeclarator(fn.thisName, fn.strict && !fn.thisPlain && fn.scope != null && fn.scope.node.type !== 'Program' ? this.strictThis() : { type: 'ThisExpression' }));

        if(fn.argumentsName != null)
            declarations.push(esDeclarator(fn.argumentsName, fn.strict ? this.call('unlinkedArguments', [esId('arguments')]) : esId('arguments')));

        return declarations.length ? [esVar(declarations)].concat(fn.prologue) : fn.prologue;
    };

    /*
     * Lowerer.prototype.strictThis
     * R-STRICT-1: in strict code a plain call's `this` is undefined, but JScript
     * passes the global object. `this` is read as undefined when it is the global
     * object (CONTRACT.md D13 covers an explicit `f.call(globalThis)`).
     */
    Lowerer.prototype.strictThis = function() /*:object*/ {
        return this.call('strictThis', [{ type: 'ThisExpression' }]);
    };

    // ---- 6c. Program ----

    /*
     * Lowerer.prototype.lowerProgram
     * The whole program: its statements, then the prelude (runtime aliases and
     * the program's temps) on line 1.
     */
    Lowerer.prototype.lowerProgram = function() /*:object*/ {
        var program = this.program
            , fn      = this.enterFunction(program.scope, false)
            , body    = []
            , prelude, globals;

        fn.strict = !!program.strict;
        this.prepareScope(program.scope);
        this.enterFunctionBody(program.scope, body, program.body);

        // Imports are bound before any code is lowered, so a function declared
        // above an import reads it through its namespace (§16.2.1.6.4).
        for(var item = 0; item < program.body.length; ++item)
            if(program.body[item].type === 'ImportDeclaration')
                this.moduleStatement(program.body[item], body);

        this.statements(program.body, body);
        prelude = [esDeclarator(this.prefix, esId('baseline'))];
        prelude.push(esDeclarator(this.prefix + 'A', esMember(esId(this.prefix), 'Accessor')));
        prelude.push(esDeclarator(this.prefix + 'H', esMember(esId(this.prefix), 'HOST')));
        prelude.push(esDeclarator(this.prefix + 'C', esMember(esMember(esId('Function'), 'prototype'), 'call')));

        for(var index = 0; index < fn.temps.length; ++index)
            prelude.push(esDeclarator(fn.temps[index], null));

        globals = this.globalNames();

        for(index = 0; index < fn.vars.length; ++index)
            if(!own(globals.seen, '$' + fn.vars[index]))
                prelude.push(esDeclarator(fn.vars[index], null));

        // R-GLOBAL-1: under "use global-scope", the Script's own names are made
        // properties of the global object before anything runs, rather than
        // vars of the code around it (CreateGlobalVarBinding, §9.1.1.4.17).
        if(globals.names.length)
            fn.prologue.unshift(esStatement(this.call('declareGlobals', [{ type: 'ArrayExpression', elements: globals.names }])));

        if(fn.thisName != null)
            prelude.push(esDeclarator(fn.thisName, { type: 'ThisExpression' }));

        this.exitFunction();

        return { type: 'Program', body: [esVar(prelude)].concat(fn.prologue, body), comments: program.comments, prefix: this.prefix };
    };

    /*
     * Lowerer.prototype.isGlobalBinding / globalNames
     * Under "use global-scope", the bindings a Script declares at its top level
     * (var, function, and the lexical ones, which compiled code keeps as globals
     * anyway, CONTRACT.md D22) are properties of the global object. globalNames
     * lists them as string literals, with a `seen` set of their output names.
     */
    Lowerer.prototype.isGlobalBinding = function(binding /*:object*/) /*:boolean*/ {
        return !!this.flags.use['global-scope'] && this.program.sourceType !== 'module' && binding.scope === this.program.scope;
    };

    Lowerer.prototype.globalNames = function() /*:object*/ {
        var bindings = this.program.scope.bindings
            , result   = { names: [], seen: {} };

        for(var key in bindings) {
            if(own(bindings, key) && this.isGlobalBinding(bindings[key])) {
                result.names.push(esString(bindings[key].output));
                result.seen['$' + bindings[key].output] = true;
            }
        }

        return result;
    };

    /*
     * Lowerer.prototype.prepareScope
     * Gives each binding declared directly in `scope` its output name. A lexical
     * binding becomes a var of its function, so it is renamed when its name is
     * already taken there (R-BLOCK-1).
     */
    Lowerer.prototype.prepareScope = function(scope /*:object*/) /*:void*/ {
        for(var key in scope.bindings) {
            if(!own(scope.bindings, key))
                continue;

            var binding = scope.bindings[key];

            if(binding.prepared)
                continue;

            binding.prepared = true;

            if(scope.kind !== 'function' && scope.kind !== 'program' && (binding.lexical || binding.kind === 'catch' || binding.kind === 'let' || binding.kind === 'const' || binding.kind === 'class' || binding.kind === 'using' || binding.blockFunction))
                binding.output = this.blockName(binding);
        }
    };

    /*
     * Lowerer.prototype.blockName
     * R-BLOCK-1: the var name a block-scoped binding gets in its function. Its
     * own name is kept when no other binding of that name is declared in the
     * function or referenced inside it; otherwise it gets a fresh name.
     */
    Lowerer.prototype.blockName = function(binding /*:object*/) /*:string*/ {
        var fnScope = binding.scope.fn
            , key     = '$' + binding.name
            , taken   = fnScope.taken;

        if(taken == null)
            taken = fnScope.taken = this.namesSeenIn(fnScope);

        if(!own(taken.claimed, key) && taken.counts[key] <= 1) {
            taken.claimed[key] = true;

            return binding.name;
        }

        taken.claimed[key] = true;

        return binding.name + '$' + (++this.counter);
    };

    /*
     * Lowerer.prototype.namesSeenIn
     * For a function scope: how many distinct bindings of each name are declared
     * in it or referenced from inside it (including from nested functions).
     */
    Lowerer.prototype.namesSeenIn = function(fnScope /*:object*/) /*:object*/ {
        var counts = {}
            , seen   = {}
            , self   = this;

        /*
         * visit
         * Counts the bindings declared in `scope` and every scope inside it that
         * still belongs to the same ES3 function.
         */
        function visit(scope /*:object*/) /*:void*/ {
            for(var key in scope.bindings) {
                if(!own(scope.bindings, key))
                    continue;

                var binding = scope.bindings[key];

                if(binding.uid == null)
                    binding.uid = ++self.counter;

                if(own(seen, key + '#' + binding.uid))
                    continue;

                seen[key + '#' + binding.uid] = true;
                counts[key] = (counts[key] || 0) + 1;
            }
        }

        this.walkScopes(this.program.scope, function(scope) {
            if(scope.fn === fnScope)
                visit(scope);
        });

        // References from inside this function to bindings outside it, and to
        // globals, also claim their names.
        this.walkReferences(fnScope, function(node) {
            var key   = '$' + node.name
                , label = node.binding == null ? 'global' : node.binding.uid;

            if(node.binding != null && node.binding.scope.fn === fnScope)
                return;

            if(node.binding != null && node.binding.uid == null)
                node.binding.uid = ++self.counter;

            label = node.binding == null ? 'global' : node.binding.uid;

            if(own(seen, key + '#' + label))
                return;

            seen[key + '#' + label] = true;
            counts[key] = (counts[key] || 0) + 1;
        });

        return { counts: counts, claimed: {} };
    };

    /*
     * Lowerer.prototype.walkScopes
     * Calls `visit` for every scope in the tree.
     */
    Lowerer.prototype.walkScopes = function(root /*:object*/, visit /*:function*/) /*:void*/ {
        var stack = [root];

        if(this.allScopes == null)
            this.allScopes = this.collectScopes();

        for(var index = 0; index < this.allScopes.length; ++index)
            visit(this.allScopes[index]);
    };

    /*
     * Lowerer.prototype.collectScopes
     * Every Scope in the program, found from the nodes that carry one.
     */
    Lowerer.prototype.collectScopes = function() /*:Array*/ {
        var out  = []
            , seen = [];

        this.eachNode(this.program, function(node) {
            if(node.scope != null && indexOf(seen, node.scope) < 0) {
                seen.push(node.scope);
                out.push(node.scope);
            }

            if(node.nameScope != null && indexOf(seen, node.nameScope) < 0) {
                seen.push(node.nameScope);
                out.push(node.nameScope);
            }
        });

        return out;
    };

    /*
     * Lowerer.prototype.walkReferences
     * Calls `visit` for every resolved or global identifier reference made inside
     * the subtree of a function scope's node.
     */
    Lowerer.prototype.walkReferences = function(fnScope /*:object*/, visit /*:function*/) /*:void*/ {
        if(fnScope.references == null) {
            var list = [];

            this.eachNode(fnScope.node, function(node) {
                if(node.type === 'Identifier' && node.scopeAt != null)
                    list.push(node);
            });

            fnScope.references = list;
        }

        for(var index = 0; index < fnScope.references.length; ++index)
            visit(fnScope.references[index]);
    };

    /*
     * Lowerer.prototype.eachNode
     * Visits every node of a subtree (fields in CHILDREN, plus class members).
     */
    Lowerer.prototype.eachNode = function(root /*:object*/, visit /*:function*/) /*:void*/ {
        var stack = [root]
            , node, fields, child;

        nodes: while(stack.length) {
            node = stack.pop();

            if(node == null || typeof node !== 'object')
                continue nodes;

            visit(node);
            fields = CHILDREN[node.type];

            if(fields == null)
                continue nodes;

            fields: for(var index = 0; index < fields.length; ++index) {
                child = node[fields[index]];

                if(child == null)
                    continue fields;

                if(isArray(child)) {
                    for(var item = child.length - 1; item >= 0; --item)
                        stack.push(child[item]);
                } else {
                    stack.push(child);
                }
            }
        }
    };

    // ---- 6d. Names ----

    /*
     * Lowerer.prototype.reference
     * R-NAME-1: a name read. A binding renamed by R-BLOCK-1 is read by its new
     * name; a lexical binding read where it may not be initialized yet is checked
     * against the TDZ sentinel (R-TDZ-1); a per-iteration binding is read from its
     * environment object (R-LOOP-1); `arguments` inside an arrow is the enclosing
     * function's (R-ARROW-2).
     */
    Lowerer.prototype.reference = function(node /*:object*/) /*:object*/ {
        var binding = node.binding
            , target;

        if(binding != null && binding.importFrom != null)
            return this.importRead(binding);

        if(binding == null) {
            // R-STRICT-2: a strict function's arguments object is not linked to its
            // parameters (§10.4.4.6), so it reads from an unlinked copy.
            if(node.name === 'arguments' && (this.fn.isArrow || this.nonArrow().strict) && this.nonArrow().scope != null && this.nonArrow().scope.node.type !== 'Program')
                return esId(this.argumentsAlias());

            if(node.name === 'undefined')
                return esId('undefined');

            return esId(node.name);
        }

        target = this.bindingTarget(binding);

        if(binding.isLexical() && this.needsTDZCheck(binding, node)) {
            var name = this.temp();

            this.release(1);

            return esConditional(esBinary('===', esAssign(esId(name), target), this.runtime('UNINIT')), this.call('tdz', [esString(binding.name)]), esId(name));
        }

        return target;
    };

    /*
     * Lowerer.prototype.bindingTarget
     * Where a binding lives in the output: its var, or a property of its
     * per-iteration environment object.
     */
    Lowerer.prototype.bindingTarget = function(binding /*:object*/) /*:object*/ {
        if(binding.env != null)
            return esMember(esId(binding.env), binding.output);

        return esId(binding.output);
    };

    /*
     * Lowerer.prototype.argumentsAlias
     * R-ARROW-2: the enclosing function's `arguments`, aliased for arrows.
     */
    Lowerer.prototype.argumentsAlias = function() /*:string*/ {
        var fn = this.nonArrow();

        if(fn.argumentsName == null)
            fn.argumentsName = this.fresh('arguments');

        return fn.argumentsName;
    };

    /*
     * Lowerer.prototype.thisValue
     * R-ARROW-1: `this` inside an arrow is the enclosing function's; in strict
     * functions R-STRICT-1 applies.
     */
    Lowerer.prototype.thisValue = function() /*:object*/ {
        var fn = this.nonArrow()
            , temp;

        // In a derived constructor, `this` is uninitialized until super() (R-CLASS-3).
        if(fn.ctorInfo != null && fn.ctorInfo.derived) {
            temp = this.temp();

            return esConditional(esBinary('===', esAssign(esId(temp), esId(fn.ctorInfo.thisName)), this.runtime('UNINIT')), this.call('thisTDZ', []), esId(temp));
        }

        if(fn.kind === 'field' || fn.kind === 'static' || fn.kind === 'method' || fn.kind === 'getter' || fn.kind === 'setter' || fn.kind === 'constructor')
            return fn === this.fn ? { type: 'ThisExpression' } : this.aliasThis(fn);

        if(fn !== this.fn || (fn.strict && fn.scope != null && fn.scope.node.type !== 'Program')) {
            if(fn.thisName == null)
                fn.thisName = this.fresh('this');

            return esId(fn.thisName);
        }

        return { type: 'ThisExpression' };
    };

    /*
     * Lowerer.prototype.aliasThis
     * An arrow's alias for the `this` of an enclosing method or class body.
     */
    Lowerer.prototype.aliasThis = function(fn /*:object*/) /*:object*/ {
        if(fn.thisName == null)
            fn.thisName = this.fresh('this');

        fn.thisPlain = true;

        return esId(fn.thisName);
    };

    /*
     * Lowerer.prototype.needsTDZCheck
     * R-TDZ-1: whether a read of a lexical binding can run before the binding is
     * initialized. It cannot when the read is in the same function as the
     * declaration, after the declaration's end, and the declaration is not in a
     * switch case that the read's case could skip; or when it is inside a closure
     * created (not hoisted) after the declaration's end.
     */
    Lowerer.prototype.needsTDZCheck = function(binding /*:object*/, node /*:object*/) /*:boolean*/ {
        var declared = binding.declarationEnd
            , readScope = node.scopeAt;

        if(binding.kind === 'class-name')
            return node.start < binding.scope.node.body.start;

        if(declared == null)
            declared = binding.declarationEnd = this.declarationEnd(binding);

        if(node.start < declared)
            return true;

        if(binding.scope.kind === 'switch')
            return true;

        // Inside a closure: safe only when no function on the way from the read up
        // to the binding's function is a hoisted declaration created earlier. A
        // declaration is created where the scope holding it starts, so it can be
        // called before a later binding is initialized.
        for(var scope = readScope.fn; scope != null && scope !== binding.scope.fn; scope = scope.parent != null ? scope.parent.fn : null) {
            if(scope.node.type === 'FunctionDeclaration' && (scope.parent == null || scope.parent.node.start == null || scope.parent.node.start < declared))
                return true;

            if(scope.node.type === 'FunctionDeclaration' && (scope.parent == null || scope.parent.loop))
                return true;

            if(scope.node.start < declared)
                return true;
        }

        return false;
    };

    /*
     * Lowerer.prototype.declarationEnd
     * Where a lexical binding becomes initialized: the end of its declarator (or
     * class declaration).
     */
    Lowerer.prototype.declarationEnd = function(binding /*:object*/) /*:number*/ {
        var node = binding.declarationNode;

        return node != null ? node.end : binding.node.end;
    };

    // ---- 6e. Statements ----

    /*
     * Lowerer.prototype.statements
     * Lowers a statement list into `out`. Function declarations come first, as in
     * ES3 they are created on entry anyway; a sloppy block function that also
     * names a var (Annex B) copies itself to that var where it was declared.
     */
    Lowerer.prototype.statements = function(list /*:Array*/, out /*:Array*/) /*:void*/ {
        for(var index = 0; index < list.length; ++index)
            this.statement(list[index], out);
    };

    /*
     * Lowerer.prototype.statement
     * One statement into zero or more ES3 statements.
     */
    Lowerer.prototype.statement = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var lowered;

        switch(node.type) {
            case 'ExpressionStatement': {
                out.push(esStatement(this.expression(node.expression, false), node))
            } break;

            case 'EmptyStatement': {
                out.push(place({ type: 'EmptyStatement' }, node))
            } break;

            case 'DebuggerStatement': {
                out.push(place({ type: 'DebuggerStatement' }, node))
            } break;

            case 'VariableDeclaration': {
                this.declaration(node, out)
            } break;

            case 'FunctionDeclaration': {
                this.functionDeclaration(node, out)
            } break;

            case 'ClassDeclaration': {
                this.classDeclaration(node, out)
            } break;

            case 'BlockStatement': {
                out.push(this.block(node))
            } break;

            case 'ReturnStatement': {
                lowered = node.argument != null ? this.expression(node.argument, true) : null;

                // R-CLASS-3: a derived constructor returns its `this` unless it
                // returns an object (§10.2.2 [[Construct]] steps 10-12).
                if(this.fn.ctorInfo != null && this.fn.ctorInfo.derived)
                    lowered = this.call('derivedReturn', [lowered != null ? lowered : esUndefined(), esId(this.fn.ctorInfo.thisName)]);

                out.push(esReturn(lowered, node));
            } break;

            case 'ThrowStatement': {
                out.push(esThrow(this.expression(node.argument, true), node))
            } break;

            case 'BreakStatement':
            case 'ContinueStatement': {
                out.push(place({ type: node.type, label: node.label != null ? esId(node.label.name) : null }, node))
            } break;

            case 'IfStatement': {
                out.push(esIf(this.expression(node.test, true), this.substatement(node.consequent), node.alternate != null ? this.substatement(node.alternate) : null, node))
            } break;

            case 'LabeledStatement': {
                lowered = [];
                this.statement(node.body, lowered);
                out.push(place({ type: 'LabeledStatement', label: esId(node.label.name), body: lowered.length === 1 ? lowered[0] : esBlock(lowered) }, node));
            } break;

            case 'WhileStatement': {
                out.push(this.loop(node, function(self) {
                    return place({ type: 'WhileStatement', test: self.expression(node.test, true), body: self.loopBody(node.body, node) }, node);
                }))
            } break;

            case 'DoWhileStatement': {
                out.push(this.loop(node, function(self) {
                    var body = self.loopBody(node.body, node);

                    return place({ type: 'DoWhileStatement', body: body, test: self.expression(node.test, true) }, node);
                }))
            } break;

            case 'ForStatement': {
                this.forStatement(node, out)
            } break;

            case 'ForInStatement': {
                this.forInStatement(node, out)
            } break;

            case 'ForOfStatement': {
                this.forOfStatement(node, out)
            } break;

            case 'SwitchStatement': {
                this.switchStatement(node, out)
            } break;

            case 'TryStatement': {
                this.tryStatement(node, out)
            } break;

            case 'WithStatement': {
                throw internalError("a 'with' statement reached lowering; checkSupported refuses it")
            } break;

            case 'ImportDeclaration': {
                // Bound by lowerProgram before anything else (bindImports).
            } break;

            case 'ExportNamedDeclaration':
            case 'ExportDefaultDeclaration':
            case 'ExportAllDeclaration': {
                this.moduleStatement(node, out)
            } break;

            default: {
                throw internalError("lowering met an unknown statement: " + node.type);
            } break;
        } // :switch node.type
    };

    /*
     * Lowerer.prototype.substatement
     * The body of an if / label: one ES3 statement (a block when lowering made
     * several, or when it is a declaration Annex B allows there).
     */
    Lowerer.prototype.substatement = function(node /*:object*/) /*:object*/ {
        var out = [];

        if(node.type === 'FunctionDeclaration')
            node = { type: 'BlockStatement', body: [node], start: node.start, end: node.end, line: node.line, column: node.column, scope: null, annexIf: true };

        this.statement(node, out);

        return out.length === 1 ? out[0] : esBlock(out, node);
    };

    /*
     * Lowerer.prototype.block
     * R-BLOCK-2: a block's lexical bindings become vars of the function, their
     * TDZ sentinels set on entry; its function declarations are created first.
     */
    Lowerer.prototype.block = function(node /*:object*/) /*:object*/ {
        var out   = []
            , scope = node.scope;

        if(scope != null)
            this.enterBlock(scope, out, node.body);
        else if(node.annexIf)
            this.hoistFunctions(node.body, out);

        var self = this
            , list = this.withoutHoisted(node.body);

        out.push.apply(out, this.usingBlock(list, function() {
            var inner = [];

            self.statements(list, inner);

            return inner;
        }));

        return esBlock(out, node);
    };

    /*
     * Lowerer.prototype.enterBlock
     * The entry work of a block scope: output names for its bindings, TDZ
     * sentinels, a fresh per-iteration environment where closures capture them
     * (R-LOOP-1), and its function declarations (R-BLOCK-3).
     */
    Lowerer.prototype.enterBlock = function(scope /*:object*/, out /*:Array*/, list /*:Array*/) /*:void*/ {
        var env = null
            , properties = [];

        this.prepareScope(scope);

        for(var key in scope.bindings) {
            if(!own(scope.bindings, key))
                continue;

            var binding = scope.bindings[key];

            if(binding.loopCaptured && (binding.isLexical() || binding.kind === 'catch')) {
                if(env == null) {
                    env = this.fresh('env');
                    this.hoistVar(env);
                }

                binding.env = env;
                properties.push({ type: 'ObjectProperty', key: esId(binding.output), value: binding.isLexical() ? this.runtime('UNINIT') : esUndefined(), computed: false, shorthand: false });
            } else if(binding.isLexical()) {
                this.hoistVar(binding.output);

                if(this.anyTDZ(binding))
                    out.push(esStatement(esAssign(esId(binding.output), this.runtime('UNINIT'))));
                else if(binding.scope.loop || binding.kind === 'let')
                    out.push(esStatement(esAssign(esId(binding.output), esUndefined())));
            } else if(binding.blockFunction) {
                this.hoistVar(binding.output);
            }
        }

        if(env != null) {
            out.push(esStatement(esAssign(esId(env), { type: 'ObjectExpression', properties: properties })));
            scope.env = env;
        }

        this.hoistFunctions(list, out);
    };

    /*
     * Lowerer.prototype.anyTDZ
     * Whether any read of a lexical binding needs the TDZ check.
     */
    Lowerer.prototype.anyTDZ = function(binding /*:object*/) /*:boolean*/ {
        for(var index = 0; index < binding.references.length; ++index)
            if(this.needsTDZCheck(binding, binding.references[index]))
                return true;

        return false;
    };

    /*
     * Lowerer.prototype.hoistFunctions
     * R-BLOCK-3: function declarations in a block are created when the block is
     * entered (§14.2.3), as assignments of function expressions — JScript would
     * otherwise hoist them out of the block (block-function-hoist).
     */
    Lowerer.prototype.hoistFunctions = function(list /*:Array*/, out /*:Array*/) /*:void*/ {
        for(var index = 0; index < list.length; ++index) {
            var node = list[index];

            if(node.type === 'FunctionDeclaration') {
                var binding = node.id.binding
                    , value   = this.named(this.functionValue(node, binding), node.id.name);

                out.push(esStatement(esAssign(this.bindingTarget(binding), value), node));
            }
        }
    };

    /*
     * Lowerer.prototype.withoutHoisted
     * A block's statements minus the function declarations hoistFunctions made.
     * An Annex B block function still copies itself to its function's var at the
     * point of its declaration (§B.3.2.1).
     */
    Lowerer.prototype.withoutHoisted = function(list /*:Array*/) /*:Array*/ {
        var out = [];

        for(var index = 0; index < list.length; ++index) {
            var node = list[index];

            if(node.type !== 'FunctionDeclaration') {
                out.push(node);
            } else if(node.annexB != null) {
                out.push({ type: 'ExpressionStatement', expression: { type: 'AnnexBCopy', from: node.id.binding, to: node.annexB }, start: node.start, end: node.end, line: node.line, column: node.column });
            }
        }

        return out;
    };

    /*
     * Lowerer.prototype.declaration
     * var / let / const / using declarations. Lexical names were hoisted on block
     * entry; here each declarator initializes its target (R-DECL-1). `let x;`
     * with no initializer sets undefined, ending the TDZ.
     */
    Lowerer.prototype.declaration = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var expressions = []
            , index, declarator, value;

        if(node.kind === 'using' || node.kind === 'await using') {
            this.usingDeclaration(node, out);

            return;
        }

        for(index = 0; index < node.declarations.length; ++index) {
            declarator = node.declarations[index];

            if(node.kind !== 'var' && declarator.id.type === 'Identifier')
                declarator.id.binding.declarationNode = declarator;

            if(declarator.init == null) {
                if(node.kind === 'var')
                    continue;

                value = esUndefined();
            } else {
                value = this.namedValue(declarator.init, declarator.id);
            }

            if(node.kind !== 'var')
                this.markDeclared(declarator.id, declarator);

            expressions.push(this.bindPattern(declarator.id, value, node.kind !== 'var'));
        }

        if(node.kind === 'var') {
            for(index = 0; index < node.declarations.length; ++index) {
                var names = boundNamesOf(node.declarations[index].id, []);

                for(var item = 0; item < names.length; ++item)
                    if(names[item].binding != null && names[item].binding.env == null)
                        this.declareVar(names[item].binding);
            }
        }

        if(expressions.length)
            out.push(esStatement(esSequence(expressions), node));
    };

    /*
     * Lowerer.prototype.declareVar
     * A `var` binding is declared once on its function's first line.
     */
    Lowerer.prototype.declareVar = function(binding /*:object*/) /*:void*/ {
        if(binding.kind === 'param' || binding.scope.fn !== this.fn.scope)
            return;

        this.hoistVar(binding.output);
    };

    /*
     * Lowerer.prototype.markDeclared
     * Records each lexical name's declarator for the TDZ rule.
     */
    Lowerer.prototype.markDeclared = function(pattern /*:object*/, declarator /*:object*/) /*:void*/ {
        var names = boundNamesOf(pattern, []);

        for(var index = 0; index < names.length; ++index)
            if(names[index].binding != null)
                names[index].binding.declarationNode = declarator;
    };

    /*
     * Lowerer.prototype.namedValue
     * An initializer; an anonymous function or class gets the name of the
     * binding or property key it is stored under (§8.4 NamedEvaluation,
     * IsAnonymousFunctionDefinition looks through parentheses), so `.name`
     * matches. `id` is an identifier, a literal key, or a { type: 'Name' }.
     */
    Lowerer.prototype.namedValue = function(init /*:object*/, id /*:object*/) /*:object*/ {
        var name = id.type === 'Identifier' || id.type === 'Name' ? id.name : id.type === 'StringLiteral' ? id.value : id.type === 'NumericLiteral' ? numberKey(id.value) : null;

        if(name != null && isAnonymousFunction(init))
            return this.expression(init, true, name);

        return this.expression(init, true);
    };

    /*
     * isAnonymousFunction
     * IsAnonymousFunctionDefinition (§8.4.3): a function, arrow or class
     * expression without a name of its own.
     */
    function isAnonymousFunction(node /*:object*/) /*:boolean*/ {
        return node.type === 'ArrowFunctionExpression' || ((node.type === 'FunctionExpression' || node.type === 'ClassExpression') && node.id == null);
    }

    // ---- 6f. Loops, switch, try ----

    /*
     * Lowerer.prototype.loop
     * Builds a loop statement inside its loop scope (R-LOOP-1 envs for the head
     * are set up by the specific loop forms).
     */
    Lowerer.prototype.loop = function(node /*:object*/, build /*:function*/) /*:object*/ {
        if(node.scope != null)
            this.prepareScope(node.scope);

        return build(this);
    };

    /*
     * Lowerer.prototype.loopBody
     * A loop body as one ES3 statement, with `label` (from an enclosing labeled
     * statement) moved onto the inner loop by the caller.
     */
    Lowerer.prototype.loopBody = function(node /*:object*/, loop /*:object*/) /*:object*/ {
        var out = [];

        this.statement(node, out);

        return out.length === 1 ? out[0] : esBlock(out, node);
    };

    /*
     * Lowerer.prototype.headEnv
     * R-LOOP-1: when a closure captures a `let` of a loop head, the head's
     * bindings live in an environment object; returns its name, or null.
     */
    Lowerer.prototype.headEnv = function(scope /*:object*/) /*:?string*/ {
        var env = null;

        for(var key in scope.bindings) {
            if(!own(scope.bindings, key) || !scope.bindings[key].loopCaptured)
                continue;

            if(env == null) {
                env = this.fresh('env');
                this.hoistVar(env);
            }

            scope.bindings[key].env = env;
        }

        return env;
    };

    /*
     * Lowerer.prototype.envCopy
     * `env = { a: env.a, … }` — CreatePerIterationEnvironment (§14.7.4.4).
     */
    Lowerer.prototype.envCopy = function(scope /*:object*/, env /*:string*/) /*:object*/ {
        var properties = [];

        for(var key in scope.bindings)
            if(own(scope.bindings, key) && scope.bindings[key].env === env)
                properties.push({ type: 'ObjectProperty', key: esId(scope.bindings[key].output), value: esMember(esId(env), scope.bindings[key].output), computed: false, shorthand: false });

        return esAssign(esId(env), { type: 'ObjectExpression', properties: properties });
    };

    /*
     * Lowerer.prototype.envFresh
     * `env = { a: UNINIT, … }` — a new environment for the head's bindings.
     */
    Lowerer.prototype.envFresh = function(scope /*:object*/, env /*:string*/) /*:object*/ {
        var properties = [];

        for(var key in scope.bindings)
            if(own(scope.bindings, key) && scope.bindings[key].env === env)
                properties.push({ type: 'ObjectProperty', key: esId(scope.bindings[key].output), value: this.runtime('UNINIT'), computed: false, shorthand: false });

        return esAssign(esId(env), { type: 'ObjectExpression', properties: properties });
    };

    /*
     * Lowerer.prototype.forStatement
     * R-FOR-1: `for (init; test; update) body`. A lexical head becomes vars; when
     * closures capture it, each iteration copies its environment before the
     * update, as the spec does.
     */
    Lowerer.prototype.forStatement = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var scope = node.scope
            , init  = null
            , update, env, head;

        this.prepareScope(scope);
        env  = this.headEnv(scope);
        head = [];

        if(node.init != null && node.init.type === 'VariableDeclaration') {
            if(node.init.kind !== 'var') {
                this.declareLexicalHead(scope, env);

                if(env != null)
                    head.push(this.envFresh(scope, env));
            }

            var lowered = [];

            this.declaration(node.init, lowered);

            if(lowered.length)
                head.push(lowered[0].expression);

            if(env != null)
                head.push(this.envCopy(scope, env));
        } else if(node.init != null) {
            head.push(this.expression(node.init, false));
        }

        init   = head.length ? esSequence(head) : null;
        update = node.update != null ? this.expression(node.update, false) : null;

        if(env != null)
            update = esSequence([this.envCopy(scope, env), update]);

        out.push(place({
            type: 'ForStatement'
            , init: init
            , test: node.test != null ? this.expression(node.test, true) : null
            , update: update
            , body: this.labeled(node, this.loopBody(node.body, node))
        }, node));
    };

    /*
     * Lowerer.prototype.declareLexicalHead
     * Hoists the vars of a lexical loop head that has no environment object.
     */
    Lowerer.prototype.declareLexicalHead = function(scope /*:object*/, env /*:?string*/) /*:void*/ {
        for(var key in scope.bindings)
            if(own(scope.bindings, key) && scope.bindings[key].env == null)
                this.hoistVar(scope.bindings[key].output);
    };

    /*
     * Lowerer.prototype.labeled
     * Placeholder hook: labels are applied by the LabeledStatement case.
     */
    Lowerer.prototype.labeled = function(node /*:object*/, body /*:object*/) /*:object*/ {
        return body;
    };

    /*
     * Lowerer.prototype.forHeadAssign
     * The per-iteration assignment of a for-in / for-of head from `value`: a new
     * declaration (with a fresh environment when captured) or an assignment to
     * an existing target.
     */
    Lowerer.prototype.forHeadAssign = function(node /*:object*/, value /*:object*/, env /*:?string*/) /*:object*/ {
        var left = node.left
            , list = [];

        if(left.type === 'VariableDeclaration') {
            var declarator = left.declarations[0];

            if(left.kind !== 'var') {
                this.markDeclared(declarator.id, declarator);

                if(env != null)
                    list.push(this.envFresh(node.scope, env));
            }

            list.push(this.bindPattern(declarator.id, value, left.kind !== 'var'));

            if(left.kind === 'var') {
                var names = boundNamesOf(declarator.id, []);

                for(var index = 0; index < names.length; ++index)
                    if(names[index].binding != null)
                        this.declareVar(names[index].binding);
            }
        } else {
            list.push(this.assignPattern(left, value));
        }

        return esSequence(list);
    };

    /*
     * Lowerer.prototype.forInStatement
     * R-FOR-2: for-in walks the runtime's key list (spec order, enumerable keys
     * only, CONTRACT.md D2) and skips keys deleted during the loop (§14.7.5.9).
     */
    Lowerer.prototype.forInStatement = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var scope = node.scope
            , keys, index, env, body, object;

        this.prepareScope(scope);
        env    = this.headEnv(scope);
        this.declareLexicalHead(scope, env);
        keys   = this.fresh('keys');
        index  = this.fresh('i');
        object = this.fresh('object');
        this.hoistVar(keys);
        this.hoistVar(index);
        this.hoistVar(object);

        out.push(esStatement(esSequence([
            esAssign(esId(object), this.expression(node.right, true))
            , esAssign(esId(keys), this.call('forInKeys', [esId(object)]))
        ]), node));

        body = [];
        body.push(esIf(esUnary('!', this.call('hasKey', [esId(object), esMember(esId(keys), esId(index))])), place({ type: 'ContinueStatement', label: null }, null)));
        body.push(esStatement(this.forHeadAssign(node, esMember(esId(keys), esId(index)), env)));
        body.push(this.loopBody(node.body, node));

        out.push(place({
            type: 'ForStatement'
            , init: esAssign(esId(index), esNumber(0))
            , test: esBinary('<', esId(index), esMember(esId(keys), 'length'))
            , update: { type: 'UpdateExpression', operator: '++', prefix: true, argument: esId(index) }
            , body: esBlock(body)
        }, node));
    };

    /*
     * Lowerer.prototype.forOfStatement
     * R-FOR-3: for-of runs the iterator protocol (§14.7.5.6, §7.4). The iterator
     * is closed when the loop exits early (break, return, an outer continue) and
     * on a throw from the body, but not when next() itself throws.
     */
    Lowerer.prototype.forOfStatement = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var scope    = node.scope
            , iterator = this.fresh('iterator')
            , error    = this.fresh('error')
            , label    = node.loopLabel
            , env, body, loop;

        if(node['await'])
            return this.forAwaitStatement(node, out);

        this.prepareScope(scope);
        env = this.headEnv(scope);
        this.declareLexicalHead(scope, env);
        this.hoistVar(iterator);

        body = [esStatement(this.forHeadAssign(node, esMember(esId(iterator), 'value'), env)), this.loopBody(node.body, node)];
        loop = place({ type: 'WhileStatement', test: esCall(esMember(esId(iterator), 'step'), []), body: esBlock(body) }, node);

        if(label != null)
            loop = { type: 'LabeledStatement', label: esId(label), body: loop };

        out.push(esStatement(esAssign(esId(iterator), this.call('iterator', [this.expression(node.right, true)])), node));
        out.push({
            type: 'TryStatement'
            , block: esBlock([loop])
            , handler: { type: 'CatchClause', param: esId(error), body: esBlock([esStatement(esCall(esMember(esId(iterator), 'abort'), [])), esThrow(esId(error))]) }
            , finalizer: esBlock([esStatement(esCall(esMember(esId(iterator), 'close'), []))])
            , synthetic: true
        });
    };

    /*
     * Lowerer.prototype.switchStatement
     * R-SWITCH-1: the case clauses share one block scope, entered before the
     * discriminant's cases are tested.
     */
    Lowerer.prototype.switchStatement = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var cases = []
            , entry = []
            , all   = [];

        for(var index = 0; index < node.cases.length; ++index)
            all.push.apply(all, node.cases[index].consequent);

        var discriminant = this.expression(node.discriminant, true);

        this.enterBlock(node.scope, entry, all);
        out.push.apply(out, entry);

        clauses: for(index = 0; index < node.cases.length; ++index) {
            var clause     = node.cases[index]
                , consequent = [];

            this.statements(this.withoutHoisted(clause.consequent), consequent);
            cases.push(place({ type: 'SwitchCase', test: clause.test != null ? this.expression(clause.test, true) : null, consequent: consequent }, clause));
        }

        out.push(place({ type: 'SwitchStatement', discriminant: discriminant, cases: cases }, node));
    };

    /*
     * Lowerer.prototype.tryStatement
     * R-TRY-1: ES3 needs a catch parameter, so an omitted one gets a fresh name;
     * a pattern parameter is destructured at the start of the catch body. The
     * parameter keeps its renamed output name, since JScript would otherwise leak
     * it into the enclosing function (catch-param-leak).
     */
    Lowerer.prototype.tryStatement = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var handler = null
            , param, body, scope;

        if(node.handler != null) {
            scope = node.handler.scope;
            this.prepareScope(scope);
            body  = [];
            param = this.fresh('error');

            if(node.handler.param != null && node.handler.param.type === 'Identifier' && node.handler.param.binding.env == null && !node.handler.param.binding.loopCaptured) {
                param = node.handler.param.binding.output;
            } else if(node.handler.param != null) {
                this.enterBlock(scope, body, []);
                body.push(esStatement(this.bindPattern(node.handler.param, esId(param), true)));
            }

            var inner = this.block(node.handler.body);

            body.push.apply(body, inner.body);
            handler = { type: 'CatchClause', param: esId(param), body: esBlock(body, node.handler.body) };
        }

        out.push(place({
            type: 'TryStatement'
            , block: this.block(node.block)
            , handler: handler
            , finalizer: node.finalizer != null ? this.block(node.finalizer) : null
        }, node));
    };

    // ---- 6g. Functions ----

    /*
     * Lowerer.prototype.functionDeclaration
     * A declaration at the top of a function or program stays a declaration
     * (R-FN-1); one in a block was already created by hoistFunctions (R-BLOCK-3).
     */
    Lowerer.prototype.functionDeclaration = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var binding = node.id.binding
            , value;

        if(binding.blockFunction || binding.env != null) {
            out.push(esStatement(esAssign(this.bindingTarget(binding), this.named(this.functionValue(node, binding), node.id.name)), node));

            return;
        }

        value = this.functionValue(node, binding);

        // Under "use global-scope" a Script's own function is a property of the
        // global object, assigned on entry (CreateGlobalFunctionBinding, §9.1.1.4.18).
        if(value.type !== 'FunctionExpression' || node.generator || node.async || this.isGlobalBinding(binding)) {
            if(!this.isGlobalBinding(binding))
                this.hoistVar(binding.output);

            this.fn.prologue.push(esStatement(esAssign(esId(binding.output), this.named(value, node.id.name))));

            return;
        }

        // The declaration is hoisted natively; its name is set on entry.
        this.fn.prologue.push(esStatement(this.named(esId(binding.output), node.id.name)));
        out.push(place({ type: 'FunctionDeclaration', id: esId(binding.output), params: value.params, body: value.body, generator: false, async: false }, node));
    };

    /*
     * Lowerer.prototype.named
     * SetFunctionName for a lowered function value (runtime.named).
     */
    Lowerer.prototype.named = function(value /*:object*/, name /*:string*/) /*:object*/ {
        return this.call('named', [value, esString(name)]);
    };

    /*
     * Lowerer.prototype.functionValue
     * R-FN-2: any function (declaration, expression, arrow, method) as an ES3
     * function expression. Parameters with defaults, rest, or patterns are read
     * from `arguments` in the body, so `.length` stays the spec's count of
     * parameters before the first default or rest (§15.1.5). Arrows are marked
     * non-constructible (R-ARROW-3); generators and async functions are handed to
     * the state-machine pass (6h) through runtime wrappers.
     */
    Lowerer.prototype.functionValue = function(node /*:object*/, binding /*:?object*/, kind /*:?string*/) /*:object*/ {
        var scope   = node.scope
            , isArrow = node.type === 'ArrowFunctionExpression'
            , fn      = this.enterFunction(scope, isArrow)
            , params  = []
            , body    = []
            , prologue = []
            , simple  = true
            , index, param, value, result;

        fn.node = node;
        fn.kind = kind || (isArrow ? 'arrow' : 'function');

        if(kind === 'constructor' && this.ctorInfo != null) {
            fn.ctorInfo = this.ctorInfo;
            fn.strict   = true;

            if(fn.ctorInfo.derived)
                fn.thisName = null;
        }

        if(kind === 'method' || kind === 'getter' || kind === 'setter' || kind === 'constructor')
            fn.strict = true;

        this.prepareScope(scope);

        params: for(index = 0; index < node.params.length; ++index) {
            param = node.params[index];

            if(simple && param.type === 'Identifier') {
                params.push(esId(param.binding.output));

                continue params;
            }

            simple = false;

            // Parameters after the first default or rest are read from `arguments`.
            if(param.type === 'RestElement') {
                value = this.call('rest', [esId('arguments'), esNumber(index)]);
                prologue.push(esStatement(this.bindPattern(param.argument, value, true)));

                continue params;
            }

            if(param.type === 'AssignmentPattern' || params.length !== index) {
                value = esConditional(esBinary('<', esNumber(index), esMember(esId('arguments'), 'length')), esMember(esId('arguments'), esNumber(index)), esUndefined());
                prologue.push(esStatement(this.bindPattern(param, value, true)));

                continue params;
            }

            // A pattern without a default still counts toward `.length`.
            var name = this.fresh('param');

            params.push(esId(name));
            prologue.push(esStatement(this.bindPattern(param, esId(name), true)));
        }

        this.declareParamNames(node);

        if(node.body.type === 'BlockStatement') {
            this.enterFunctionBody(scope, body, node.body.body);

            // Declarations at the top of a function stay where they are
            // (functionDeclaration, R-FN-1); only a block's are hoisted.
            var self = this
                , list = node.body.body;

            body.push.apply(body, this.usingBlock(list, function() {
                var inner = [];

                self.statements(list, inner);

                return inner;
            }));
        } else {
            body.push(esReturn(this.expression(node.body, true), node.body));
        }

        // R-CLASS-3: a class constructor checks `new`, then (base class) adds its
        // fields; a derived constructor starts with `this` uninitialized and ends
        // by returning it, which throws if super() never ran.
        if(fn.ctorInfo != null) {
            var info = fn.ctorInfo
                , check = esStatement(this.call('classCheck', [{ type: 'ThisExpression' }, esId(info.ctorName)]));

            if(info.derived) {
                prologue.unshift(esVar([esDeclarator(info.thisName, this.runtime('UNINIT'))]));
                body.push(esReturn(this.call('derivedReturn', [esUndefined(), esId(info.thisName)])));
            } else {
                prologue.unshift(esStatement(this.call('initFields', [{ type: 'ThisExpression' }, esId(info.fieldsName)])));
            }

            prologue.unshift(check);
        }

        var head = this.functionPrologue(fn).concat(prologue);

        result = esFunction(params, head.concat(body));
        result.prologueLength = head.length;
        result.body.start = node.body.start;
        result.body.end   = node.body.end;
        result.body.line  = node.body.line;
        this.exitFunction();

        if(node.generator || node.async)
            result = this.wrapCoroutine(result, node);

        if(isArrow)
            result = this.call('arrow', [result]);
        else if(kind === 'method' || kind === 'getter' || kind === 'setter')
            result = this.call('method', [result]);

        return this.captureEnvs(result, node);
    };

    /*
     * Lowerer.prototype.declareParamNames
     * Parameters declared by patterns become vars of the function.
     */
    Lowerer.prototype.declareParamNames = function(node /*:object*/) /*:void*/ {
        var simple = true;

        for(var index = 0; index < node.params.length; ++index) {
            var param = node.params[index];

            if(simple && param.type === 'Identifier')
                continue;

            simple = false;

            var names = boundNamesOf(param, []);

            for(var item = 0; item < names.length; ++item)
                if(names[item].binding.env == null)
                    this.hoistVar(names[item].binding.output);
        }
    };

    /*
     * Lowerer.prototype.enterFunctionBody
     * The function scope's own lexical bindings (TDZ sentinels, environments) and
     * its function declarations, at the top of the body.
     */
    Lowerer.prototype.enterFunctionBody = function(scope /*:object*/, out /*:Array*/, list /*:Array*/) /*:void*/ {
        for(var key in scope.bindings) {
            if(!own(scope.bindings, key))
                continue;

            var binding = scope.bindings[key];

            if(binding.isLexical()) {
                this.hoistVar(binding.output);

                if(this.anyTDZ(binding))
                    out.push(esStatement(esAssign(esId(binding.output), this.runtime('UNINIT'))));
            } else if(binding.kind === 'var') {
                // Every var is declared, including the one an Annex B block
                // function declares with no var statement of its own (§B.3.2.1).
                this.hoistVar(binding.output);
            }
        }

        // Function declarations at the top of a function stay declarations; those
        // not nested in blocks are handled where they appear.
    };

    /*
     * Lowerer.prototype.captureEnvs
     * R-LOOP-1: a closure created inside a loop that reads per-iteration bindings
     * captures the current environment objects, by being created inside an
     * immediately-called function that receives them.
     */
    Lowerer.prototype.captureEnvs = function(result /*:object*/, node /*:object*/) /*:object*/ {
        var envs = []
            , seen = {};

        this.eachNode(node, function(inner) {
            if(inner.type === 'Identifier' && inner.binding != null && inner.binding.env != null && !own(seen, inner.binding.env) && inner.binding.scope.fn !== node.scope) {
                seen[inner.binding.env] = true;
                envs.push(inner.binding.env);
            }
        });

        if(!envs.length)
            return result;

        return esCall(esFunction(envs, [esReturn(result)]), (function() {
            var args = [];

            for(var index = 0; index < envs.length; ++index)
                args.push(esId(envs[index]));

            return args;
        })());
    };

    /*
     * Lowerer.prototype.wrapCoroutine
     * Marks a lowered generator or async function for the state-machine pass.
     */
    Lowerer.prototype.wrapCoroutine = function(result /*:object*/, node /*:object*/) /*:object*/ {
        result.generator = !!node.generator;
        result.async     = !!node.async;

        return result;
    };

    // ---- 6h. Patterns ----

    /*
     * Lowerer.prototype.bindPattern
     * R-PAT-1: initializes a binding pattern from `value` (an ES3 expression that
     * may be evaluated once). Returns one expression.
     */
    Lowerer.prototype.bindPattern = function(pattern /*:object*/, value /*:object*/, declaring /*:boolean*/) /*:object*/ {
        return this.pattern(pattern, value, true, declaring);
    };

    /*
     * Lowerer.prototype.assignPattern
     * R-PAT-2: assigns a pattern from `value` (assignment targets may be members).
     */
    Lowerer.prototype.assignPattern = function(pattern /*:object*/, value /*:object*/) /*:object*/ {
        return this.pattern(pattern, value, false, false);
    };

    /*
     * Lowerer.prototype.pattern
     * The shared work of R-PAT-1 / R-PAT-2:
     *   name      → store (const and TDZ rules apply to assignments)
     *   member    → property-layer write
     *   a = d     → `(t = value) === undefined ? d : t`, then the target
     *   { … }     → RequireObjectCoercible, then each key in order, rest last
     *   [ … ]     → the iterator protocol, closed when not exhausted (§8.6.2)
     */
    Lowerer.prototype.pattern = function(pattern /*:object*/, value /*:object*/, binding /*:boolean*/, declaring /*:boolean*/) /*:object*/ {
        var list = []
            , index, temp, element, property, key, keys, rest, iterator;

        switch(pattern.type) {
            case 'Identifier': {
                return this.storeName(pattern, value, declaring)
            } break;

            case 'MemberExpression': {
                return this.memberWrite(pattern, value, true)
            } break;

            case 'AssignmentPattern': {
                temp = this.temp();
                list.push(esConditional(
                    esBinary('===', esAssign(esId(temp), value), esUndefined())
                    , this.pattern(pattern.left, this.defaultValue(pattern), binding, declaring)
                    , this.pattern(pattern.left, esId(temp), binding, declaring)
                ));
                this.release(1);

                return esSequence(list);
            } break;

            case 'ObjectPattern': {
                temp = this.temp();
                list.push(esAssign(esId(temp), this.call('coercible', [value])));
                keys = [];

                properties: for(index = 0; index < pattern.properties.length; ++index) {
                    property = pattern.properties[index];

                    if(property.type === 'RestElement') {
                        rest = this.call('objectRest', [esId(temp), { type: 'ArrayExpression', elements: keys }]);
                        list.push(this.pattern(property.argument, rest, binding, declaring));

                        continue properties;
                    }

                    if(property.computed) {
                        var keyTemp = this.temp();

                        list.push(esAssign(esId(keyTemp), this.call('toKey', [this.expression(property.key, true)])));
                        key = esId(keyTemp);
                        keys.push(esId(keyTemp));
                        list.push(this.pattern(property.value, this.memberRead(esId(temp), key, true), binding, declaring));
                        this.release(1);

                        continue properties;
                    }

                    key = this.propertyName(property.key);
                    keys.push(esString(key));
                    list.push(this.pattern(property.value, this.memberRead(esId(temp), key, false), binding, declaring));
                }

                list.push(esId(temp));
                this.release(1);

                return esSequence(list);
            } break;

            case 'ArrayPattern': {
                iterator = this.temp();
                list.push(esAssign(esId(iterator), this.call('iterator', [value])));

                elements: for(index = 0; index < pattern.elements.length; ++index) {
                    element = pattern.elements[index];

                    if(element == null) {
                        list.push(esCall(esMember(esId(iterator), 'step'), []));

                        continue elements;
                    }

                    if(element.type === 'RestElement') {
                        list.push(this.pattern(element.argument, esCall(esMember(esId(iterator), 'rest'), []), binding, declaring));

                        continue elements;
                    }

                    list.push(this.pattern(element, esConditional(esCall(esMember(esId(iterator), 'step'), []), esMember(esId(iterator), 'value'), esUndefined()), binding, declaring));
                }

                list.push(esCall(esMember(esId(iterator), 'close'), []));
                this.release(1);

                return esSequence(list);
            } break;

            case 'RestElement': {
                return this.pattern(pattern.argument, value, binding, declaring)
            } break;

            case 'CallExpression': {
                // Node's behavior for `f() = …` (GRAMMAR.md §8): call, then throw.
                return esSequence([this.expression(pattern, true), this.call('invalidTarget', [])]);
            } break;
        } // :switch pattern.type

        return esSequence([this.expression(pattern, true), this.call('invalidTarget', [])]);
    };

    /*
     * Lowerer.prototype.defaultValue
     * The default of `name = default`, named after the binding when anonymous.
     */
    Lowerer.prototype.defaultValue = function(pattern /*:object*/) /*:object*/ {
        return this.namedValue(pattern.right, pattern.left);
    };

    /*
     * Lowerer.prototype.propertyName
     * The string key of a non-computed property name.
     */
    Lowerer.prototype.propertyName = function(key /*:object*/) /*:string*/ {
        if(key.type === 'Identifier')
            return key.name;

        if(key.type === 'StringLiteral')
            return key.value;

        if(key.type === 'NumericLiteral')
            return numberKey(key.value);

        if(key.type === 'BigIntLiteral')
            return key.value;

        throw internalError("unexpected property key " + key.type);
    };

    /*
     * Lowerer.prototype.storeName
     * R-NAME-2: writes a name. A const (or the inner class name) throws TypeError
     * after the value is evaluated (§9.1.1.1.5); a TDZ name throws ReferenceError;
     * in strict code an undeclared global throws ReferenceError (§6.2.5.6).
     */
    Lowerer.prototype.storeName = function(id /*:object*/, value /*:object*/, declaring /*:boolean*/) /*:object*/ {
        var binding = id.binding;

        if(binding == null) {
            if(this.fn.strict)
                return this.call('setGlobal', [esString(id.name), value]);

            return esAssign(esId(id.name), value);
        }

        // An import is immutable too (§16.2.1.6.2 CreateImportBinding).
        if(!declaring && (binding.kind === 'const' || binding.kind === 'class-name' || binding.kind === 'using' || binding.kind === 'import'))
            return esSequence([value, this.call('constWrite', [esString(binding.name)])]);

        // The value is evaluated first; only then does the uninitialized binding
        // throw (§13.15.2 step 1.e). Nothing but its declaration can initialize it.
        if(!declaring && binding.isLexical() && this.needsTDZCheck(binding, id))
            return esConditional(esBinary('===', this.bindingTarget(binding), this.runtime('UNINIT')), esSequence([value, this.call('tdz', [esString(binding.name)])]), esAssign(this.bindingTarget(binding), value));

        return esAssign(this.bindingTarget(binding), value);
    };

    /*
     * numberKey
     * The property key a numeric literal key names (§7.1.12.1 Number::toString).
     */
    function numberKey(value /*:number*/) /*:string*/ {
        return String(value);
    }

    // ---- 6i. The property layer ----

    /*
     * Lowerer.prototype.memberRead
     * R-PROP-1: reads `object[key]` through the property layer (CONTRACT.md §8).
     * `object` is an ES3 expression; `key` is a string or an ES3 key expression.
     *   (t1 = object) instanceof Object
     *       ? ((t2 = t1[key]) instanceof bl$A ? t2.read(t1) : t2)
     *       : t1[key]
     * Host objects and primitives take the native path; a computed read on a
     * string goes through bl$.stringIndex (JScript's s[i] is undefined).
     */
    Lowerer.prototype.memberRead = function(object /*:object*/, key /*:any*/, computed /*:boolean*/) /*:object*/ {
        var target, value, keyTemp = null, access, native, result;

        // R-PROP-4: JScript's RegExp.prototype holds global, ignoreCase,
        // multiline and source read-only, so an engine RegExp cannot have them
        // as properties; a read of those names asks the runtime.
        if(!computed && own(REGEX_FIELDS, key))
            return this.call('regexField', [object, esString(key)]);

        target = this.temp();
        value  = this.temp();

        if(computed && !this.isSimpleKey(key)) {
            keyTemp = this.temp();
            access  = esId(keyTemp);
        } else {
            access = computed ? key : key;
        }

        native = computed
            ? esConditional(esBinary('==', esUnary('typeof', esId(target)), esString('string')), this.call('stringIndex', [esId(target), access]), esMember(esId(target), access))
            : esMember(esId(target), access);

        result = esSequence([
            esAssign(esId(target), object)
            , keyTemp != null ? esAssign(esId(keyTemp), key) : null
            , esConditional(
                esBinary('instanceof', esId(target), esId('Object'))
                , esConditional(
                    esBinary('instanceof', esAssign(esId(value), esMember(esId(target), access)), esId(this.prefix + 'A'))
                    , esCall(esMember(esId(value), 'read'), [esId(target)])
                    , esId(value)
                )
                , native
            )
        ]);

        this.release(keyTemp != null ? 3 : 2);

        return result;
    };

    /*
     * Lowerer.prototype.isSimpleKey
     * A key expression that is safe to evaluate more than once in the output
     * text (only one copy runs): a literal or a temp.
     */
    Lowerer.prototype.isSimpleKey = function(key /*:object*/) /*:boolean*/ {
        return key.type === 'StringLiteral' || key.type === 'NumericLiteral' || (key.type === 'Identifier' && key.name.slice(0, this.prefix.length) === this.prefix);
    };

    /*
     * Lowerer.prototype.memberParts
     * The lowered object and key of an ESX MemberExpression.
     */
    Lowerer.prototype.memberParts = function(node /*:object*/) /*:object*/ {
        if(node.property.type === 'PrivateName')
            return { object: this.expression(node.object, true), key: null, computed: false, privateName: node.property };

        if(node.computed)
            return { object: this.expression(node.object, true), key: this.expression(node.property, true), computed: true };

        return { object: this.expression(node.object, true), key: node.property.name, computed: false };
    };

    /*
     * Lowerer.prototype.memberWrite
     * R-PROP-2: `object[key] = value` through the property layer. The object, the
     * key and then the value are evaluated once, in that order; an accessor's
     * setter is called with the object as `this` (strict code throws when there is
     * none); otherwise the write is native. The expression's value is `value`.
     */
    Lowerer.prototype.memberWrite = function(node /*:object*/, value /*:object*/, used /*:boolean*/) /*:object*/ {
        var parts, target, key, stored, marker, access, list;

        if(node.object.type === 'Super')
            return this.superWrite(node, value);

        parts = this.memberParts(node);

        if(parts.privateName != null)
            return this.call('privSet', [parts.object, this.privateKey(parts.privateName), value]);

        target = this.temp();
        list   = [esAssign(esId(target), parts.object)];

        if(parts.computed) {
            key = this.temp();
            list.push(esAssign(esId(key), parts.key));
            access = esId(key);
        } else {
            access = parts.key;
        }

        stored = this.temp();
        marker = this.temp();
        list.push(esAssign(esId(stored), value));
        list.push(esConditional(
            esBinary('&&', esBinary('instanceof', esId(target), esId('Object')), esBinary('instanceof', esAssign(esId(marker), esMember(esId(target), access)), esId(this.prefix + 'A')))
            , esCall(esMember(esId(marker), 'write'), [esId(target), esId(stored), esBoolean(this.fn.strict)])
            , esAssign(esMember(esId(target), access), esId(stored))
        ));

        if(used)
            list.push(esId(stored));

        this.release(parts.computed ? 4 : 3);

        return esSequence(list);
    };

    /*
     * Lowerer.prototype.methodCall
     * R-PROP-3: `object.m(args)`. The method is read once through the property
     * layer before the arguments are evaluated, and called with the object as
     * `this` through Function.prototype.call, so the callee is exactly the value
     * read (§13.3.6.2). A host object (COM) is called natively instead: its
     * methods can only be invoked directly (com-guard.js).
     */
    Lowerer.prototype.methodCall = function(callee /*:object*/, args /*:Array*/) /*:object*/ {
        var parts, target, method, marker, access, list, lowered, native, key;

        if(callee.object.type === 'Super')
            return esCall(esMember(esId(this.prefix + 'C'), 'call'), [this.superRead(callee)].concat([this.thisValue()], this.argumentList(args)));

        parts = this.memberParts(callee);

        if(parts.privateName != null) {
            target = this.temp();
            lowered = esSequence([
                esAssign(esId(target), parts.object)
                , esCall(esMember(esId(this.prefix + 'C'), 'call'), [this.call('privGet', [esId(target), this.privateKey(parts.privateName)]), esId(target)].concat(this.argumentList(args)))
            ]);
            this.release(1);

            return lowered;
        }

        if(this.hasSpread(args))
            return this.spreadMethodCall(parts, args);

        target = this.temp();
        method = this.temp();
        marker = this.temp();
        list   = [esAssign(esId(target), parts.object)];

        if(parts.computed) {
            key = this.temp();
            list.push(esAssign(esId(key), parts.key));
            access = esId(key);
        } else {
            access = parts.key;
        }

        list.push(esAssign(esId(method), esConditional(
            esBinary('instanceof', esId(target), esId('Object'))
            , esConditional(esBinary('instanceof', esAssign(esId(marker), esMember(esId(target), access)), esId(this.prefix + 'A')), esCall(esMember(esId(marker), 'read'), [esId(target)]), esId(marker))
            , esId(this.prefix + 'H')
        )));

        lowered = this.argumentsOnce(args);
        list.push.apply(list, lowered.setup);
        native = esCall(esMember(esId(target), access), lowered.values);
        list.push(esConditional(
            esBinary('===', esId(method), esId(this.prefix + 'H'))
            , native
            , esCall(esMember(esId(this.prefix + 'C'), 'call'), [esId(method), esId(target)].concat(lowered.values))
        ));

        this.release(lowered.temps + (parts.computed ? 4 : 3));

        return esSequence(list);
    };

    /*
     * Lowerer.prototype.argumentsOnce
     * Lowered arguments that may appear in two branches of the output: simple
     * ones are used as they are; others are evaluated into temps first, in order,
     * so the text never grows with nesting.
     */
    Lowerer.prototype.argumentsOnce = function(args /*:Array*/) /*:object*/ {
        var setup  = []
            , values = []
            , temps  = 0
            , all    = true
            , lowered = [];

        for(var index = 0; index < args.length; ++index) {
            lowered.push(this.expression(args[index], true));

            if(!this.isCheap(lowered[index]))
                all = false;
        }

        if(all)
            return { setup: setup, values: lowered, temps: 0 };

        for(index = 0; index < lowered.length; ++index) {
            var name = this.temp();

            ++temps;
            setup.push(esAssign(esId(name), lowered[index]));
            values.push(esId(name));
        }

        return { setup: setup, values: values, temps: temps };
    };

    /*
     * Lowerer.prototype.isCheap
     * An ES3 expression small enough and free enough of effects to copy into both
     * branches of a guard: literals, names, `this`.
     */
    Lowerer.prototype.isCheap = function(node /*:object*/) /*:boolean*/ {
        return node.type === 'Identifier' || node.type === 'StringLiteral' || node.type === 'NumericLiteral' || node.type === 'BooleanLiteral' || node.type === 'NullLiteral' || node.type === 'ThisExpression' || (node.type === 'UnaryExpression' && node.operator === 'void');
    };

    /*
     * Lowerer.prototype.hasSpread
     */
    Lowerer.prototype.hasSpread = function(args /*:Array*/) /*:boolean*/ {
        for(var index = 0; index < args.length; ++index)
            if(args[index] != null && args[index].type === 'SpreadElement')
                return true;

        return false;
    };

    /*
     * Lowerer.prototype.argumentList
     * Lowered arguments without spread.
     */
    Lowerer.prototype.argumentList = function(args /*:Array*/) /*:Array*/ {
        var out = [];

        for(var index = 0; index < args.length; ++index)
            out.push(this.expression(args[index], true));

        return out;
    };

    /*
     * Lowerer.prototype.spreadArray
     * R-SPREAD-1: an argument or element list with spread, as one array built in
     * order: plain items are pushed, spread items iterated (§13.2.4.1).
     */
    Lowerer.prototype.spreadArray = function(items /*:Array*/) /*:object*/ {
        var array = this.temp()
            , list  = [esAssign(esId(array), { type: 'ArrayExpression', elements: [] })];

        for(var index = 0; index < items.length; ++index) {
            var item = items[index];

            if(item == null)
                list.push({ type: 'UpdateExpression', operator: '++', prefix: false, argument: esMember(esId(array), 'length') });
            else if(item.type === 'SpreadElement')
                list.push(this.call('spreadInto', [esId(array), this.expression(item.argument, true)]));
            else
                list.push(esCall(esMember(esId(array), 'push'), [this.expression(item, true)]));
        }

        list.push(esId(array));
        this.release(1);

        return esSequence(list);
    };

    /*
     * Lowerer.prototype.spreadMethodCall
     * `object.m(...args)`: the method read, then the argument array, then
     * Function.prototype.apply (or a host call for COM objects).
     */
    Lowerer.prototype.spreadMethodCall = function(parts /*:object*/, args /*:Array*/) /*:object*/ {
        var target = this.temp()
            , method = this.temp()
            , key    = parts.computed ? this.temp() : null
            , result;

        result = esSequence([
            esAssign(esId(target), parts.object)
            , key != null ? esAssign(esId(key), parts.key) : null
            , esAssign(esId(method), esConditional(esBinary('instanceof', esId(target), esId('Object')), this.memberRead(esId(target), key != null ? esId(key) : parts.key, parts.computed), esId(this.prefix + 'H')))
            , this.call('applyMethod', [esId(method), esId(target), key != null ? esId(key) : esString(parts.key), this.spreadArray(args)])
        ]);

        this.release(key != null ? 3 : 2);

        return result;
    };

    // ---- 6j. Expressions ----

    /*
     * Lowerer.prototype.expression
     * One ESX expression as an ES3 expression. `used` is false when the value is
     * discarded; `name` is the binding name for NamedEvaluation of anonymous
     * functions and classes.
     */
    Lowerer.prototype.expression = function(node /*:object*/, used /*:boolean*/, name /*:?string*/) /*:object*/ {
        var temp, list, index;

        switch(node.type) {
            case 'Identifier': {
                return this.reference(node)
            } break;

            case 'ThisExpression': {
                return this.thisValue()
            } break;

            case 'NullLiteral': {
                return esNull()
            } break;

            case 'BooleanLiteral': {
                return esBoolean(node.value)
            } break;

            case 'NumericLiteral': {
                return { type: 'NumericLiteral', value: node.value, raw: node.form === 'legacy-octal' && !this.fn.strict ? node.raw : (node.raw != null && node.raw.indexOf('_') < 0 && /^(0[xX][0-9a-fA-F]+|[0-9.eE+-]+)$/.test(node.raw) ? node.raw : null) }
            } break;

            case 'StringLiteral': {
                return { type: 'StringLiteral', value: node.value, raw: node.raw, rawString: node.rawString }
            } break;

            case 'BigIntLiteral': {
                // R-BIGINT-1: BigInt values are interned runtime objects (CONTRACT.md D5).
                return this.call('bigint', [esString(node.value)])
            } break;

            case 'RegExpLiteral': {
                return this.regexLiteral(node)
            } break;

            case 'TemplateLiteral': {
                return this.templateLiteral(node)
            } break;

            case 'TaggedTemplateExpression': {
                return this.taggedTemplate(node)
            } break;

            case 'ArrayExpression': {
                return this.arrayLiteral(node)
            } break;

            case 'ObjectExpression': {
                return this.objectLiteral(node)
            } break;

            case 'FunctionExpression':
            case 'ArrowFunctionExpression': {
                return this.functionExpression(node, name)
            } break;

            case 'ClassExpression': {
                return this.classValue(node, name)
            } break;

            case 'SequenceExpression': {
                list = [];

                for(index = 0; index < node.expressions.length; ++index)
                    list.push(this.expression(node.expressions[index], index === node.expressions.length - 1 ? used : false));

                return esSequence(list);
            } break;

            case 'UnaryExpression': {
                return this.unary(node)
            } break;

            // R-THROW-1 (proposal): `throw x` as an expression is a runtime call
            // that throws its argument.
            case 'ThrowExpression': {
                return this.call('raise', [this.expression(node.argument, true)])
            } break;

            case 'UpdateExpression': {
                return this.update(node, used)
            } break;

            case 'BinaryExpression': {
                return this.binary(node)
            } break;

            case 'LogicalExpression': {
                return this.logical(node)
            } break;

            case 'ConditionalExpression': {
                return esConditional(this.expression(node.test, true), this.expression(node.consequent, used), this.expression(node.alternate, used))
            } break;

            case 'AssignmentExpression': {
                return this.assignment(node, used)
            } break;

            case 'MemberExpression': {
                if(node.object.type === 'Super')
                    return this.superRead(node);

                if(node.property.type === 'PrivateName')
                    return this.call('privGet', [this.expression(node.object, true), this.privateKey(node.property)]);

                var parts = this.memberParts(node);

                return this.memberRead(parts.object, parts.key, parts.computed);
            } break;

            case 'OptionalMemberExpression':
            case 'OptionalCallExpression': {
                return this.optionalChain(node)
            } break;

            case 'CallExpression': {
                return this.callExpression(node)
            } break;

            case 'NewExpression': {
                return this.newExpression(node)
            } break;

            case 'YieldExpression': {
                return { type: 'YieldExpression', argument: node.argument != null ? this.expression(node.argument, true) : null, delegate: node.delegate }
            } break;

            case 'AwaitExpression': {
                return { type: 'AwaitExpression', argument: this.expression(node.argument, true) }
            } break;

            case 'MetaProperty': {
                return this.metaProperty(node)
            } break;

            case 'ImportExpression': {
                return this.call('importDynamic', [this.expression(node.source, true)])
            } break;

            case 'TopicReference': {
                return esId(this.topic)
            } break;

            case 'AnnexBCopy': {
                return esAssign(esId(node.to.output), this.bindingTarget(node.from))
            } break;

            case 'LoweredValue':
            case 'LoweredArgument': {
                return node.value
            } break;

            case 'DotAssignBase': {
                return this.dotBase
            } break;
        } // :switch node.type

        throw internalError("lowering met an unknown expression: " + node.type);
    };

    /*
     * Lowerer.prototype.functionExpression
     * R-FN-3: a function or arrow expression. A named function expression's name
     * is visible only inside it; JScript would leak it (nfe-leak), so when the
     * body uses the name, the function is created inside a small wrapper that
     * declares it.
     */
    Lowerer.prototype.functionExpression = function(node /*:object*/, name /*:?string*/) /*:object*/ {
        var value, binding;

        if(node.type === 'FunctionExpression' && node.id != null) {
            binding = node.id.binding;
            this.prepareScope(node.nameScope);

            if(binding != null && binding.references.length) {
                binding.output = this.fresh('self');

                return esCall(esFunction([], [esVar([esDeclarator(binding.output, this.named(this.functionValue(node, binding), node.id.name))]), esReturn(esId(binding.output))]), []);
            }

            return this.named(this.functionValue(node, binding), node.id.name);
        }

        // An anonymous function is named where NamedEvaluation applies, and has
        // the own name "" elsewhere (§15.2.5 InstantiateOrdinaryFunctionExpression
        // step 1). Arrows, generators and async functions get "" from the
        // runtime wrapper that makes them; only a plain function needs a call.
        value = this.functionValue(node, null);

        if(name != null)
            return this.named(value, name);

        return value.type === 'FunctionExpression' ? this.named(value, '') : value;
    };

    /*
     * Lowerer.prototype.regexLiteral
     * R-REGEX-1: a pattern JScript runs as the spec does (regexNative) is emitted
     * as written. R-REGEX-2: any other becomes runtime.regex(pattern, flags),
     * an engine RegExp, made anew at each evaluation as a literal is.
     */
    Lowerer.prototype.regexLiteral = function(node /*:object*/) /*:object*/ {
        if(regexProgram(node.pattern, node.flags).native)
            return { type: 'RegExpLiteral', pattern: node.pattern, flags: node.flags };

        return this.call('regex', [esString(node.pattern), esString(node.flags)]);
    };

    /*
     * checkRegexLiteral
     * The feature check of a regular expression literal: its program is built
     * now, so what the matcher cannot run yet (property escapes, strings in
     * v-flag classes) is an UnsupportedError, and a v-flag class's syntax error a
     * SyntaxError, at the literal (CONTRACT.md §5). baseline.eval checks the same.
     */
    function checkRegexLiteral(node /*:object*/, source /*:string*/) /*:void*/ {
        try {
            regexProgram(node.pattern, node.flags);
        } catch(error) {
            if(error instanceof UnsupportedError || error instanceof SyntaxError)
                throw inputError(error instanceof UnsupportedError ? UnsupportedError : SyntaxError, error.message, source, node.start, node.line, node.column);

            throw error;
        }
    }

    /*
     * Lowerer.prototype.templateLiteral
     * R-TPL-1: `a${x}b` is "a" + ToString(x) + "b" — ToString, not the `+`
     * operator's ToPrimitive with no hint (§13.2.8.6).
     */
    Lowerer.prototype.templateLiteral = function(node /*:object*/) /*:object*/ {
        var result = esString(node.quasis[0].value.cooked);

        for(var index = 0; index < node.expressions.length; ++index) {
            result = esBinary('+', result, this.call('toString', [this.expression(node.expressions[index], true)]));

            if(node.quasis[index + 1].value.cooked.length)
                result = esBinary('+', result, esString(node.quasis[index + 1].value.cooked));
        }

        return result;
    };

    /*
     * Lowerer.prototype.taggedTemplate
     * R-TPL-2: the tag is called with the call site's template object, created
     * once and reused on every evaluation of that site (§13.2.8.4), then the
     * substitution values.
     */
    Lowerer.prototype.taggedTemplate = function(node /*:object*/) /*:object*/ {
        var site    = this.fresh('template')
            , cooked  = []
            , raw     = []
            , args;

        for(var index = 0; index < node.quasi.quasis.length; ++index) {
            var value = node.quasi.quasis[index].value;

            cooked.push(value.cooked == null ? esUndefined() : esString(value.cooked));
            raw.push(esString(value.raw));
        }

        this.programVar(site);
        args = [{ type: 'SpreadPlaceholder', value: esBinary('||', esId(site), esAssign(esId(site), this.call('template', [{ type: 'ArrayExpression', elements: cooked }, { type: 'ArrayExpression', elements: raw }]))) }];

        return this.callExpression({ type: 'CallExpression', callee: node.tag, arguments: [{ type: 'LoweredArgument', value: args[0].value }].concat(node.quasi.expressions) });
    };

    /*
     * Lowerer.prototype.programVar
     * A var declared on the program's first line (template sites).
     */
    Lowerer.prototype.programVar = function(name /*:string*/) /*:void*/ {
        var fn = this.fn;

        while(fn.outer != null)
            fn = fn.outer;

        fn.vars.push(name);
    };

    /*
     * Lowerer.prototype.arrayLiteral
     * R-ARRAY-1: without spread or trailing holes the literal stays as written;
     * otherwise it is built in order (R-SPREAD-1), which also keeps a trailing
     * hole from changing the length under JScript (array-trailing-comma).
     */
    Lowerer.prototype.arrayLiteral = function(node /*:object*/) /*:object*/ {
        var elements = []
            , last     = node.elements.length ? node.elements[node.elements.length - 1] : undefined;

        if(this.hasSpread(node.elements) || last === null)
            return this.spreadArray(node.elements);

        for(var index = 0; index < node.elements.length; ++index)
            elements.push(node.elements[index] == null ? null : this.expression(node.elements[index], true));

        return { type: 'ArrayExpression', elements: elements };
    };

    /*
     * Lowerer.prototype.objectLiteral
     * R-OBJ-1: a literal of plain `key: value` properties stays a literal; one
     * with computed keys, shorthand methods, accessors, spread or __proto__ is
     * built step by step on a fresh object, in source order (§13.2.5.4).
     */
    Lowerer.prototype.objectLiteral = function(node /*:object*/) /*:object*/ {
        var simple = true
            , properties = []
            , index, property;

        for(index = 0; index < node.properties.length; ++index) {
            property = node.properties[index];

            if(property.type !== 'ObjectProperty' || property.computed || (!property.shorthand && this.propertyName(property.key) === '__proto__'))
                simple = false;
        }

        if(simple) {
            for(index = 0; index < node.properties.length; ++index) {
                property = node.properties[index];
                properties.push({ type: 'ObjectProperty', key: this.keyNode(this.propertyName(property.key)), value: this.namedValue(property.value, property.key), computed: false, shorthand: false });
            }

            return { type: 'ObjectExpression', properties: properties };
        }

        return this.objectSteps(node);
    };

    /*
     * Lowerer.prototype.keyNode
     * An ES3 object-literal key for a property name.
     */
    Lowerer.prototype.keyNode = function(name /*:string*/) /*:object*/ {
        return esString(name);
    };

    /*
     * Lowerer.prototype.objectSteps
     * Builds an object literal on a fresh object. Methods whose bodies use
     * `super` get the object as their home (a var, since closures keep it).
     */
    Lowerer.prototype.objectSteps = function(node /*:object*/) /*:object*/ {
        var object = this.fresh('object')
            , list   = [esAssign(esId(object), { type: 'ObjectExpression', properties: [] })]
            , savedHome = this.home
            , index, property, key, value;

        this.hoistVar(object);
        this.home = { object: esId(object), isStatic: false, literal: true };

        steps: for(index = 0; index < node.properties.length; ++index) {
            property = node.properties[index];

            if(property.type === 'SpreadElement') {
                list.push(this.call('copyData', [esId(object), this.expression(property.argument, true), esNull()]));

                continue steps;
            }

            key = property.computed ? this.call('toKey', [this.expression(property.key, true)]) : esString(this.propertyName(property.key));

            if(property.type === 'ObjectMethod') {
                value = this.functionValue(property, null, property.kind === 'get' ? 'getter' : property.kind === 'set' ? 'setter' : 'method');

                if(property.kind === 'get' || property.kind === 'set')
                    list.push(this.call('defineAccessor', [esId(object), key, property.kind === 'get' ? value : esNull(), property.kind === 'set' ? value : esNull(), esBoolean(true), esBoolean(true)]));
                else
                    list.push(this.call('defineNamed', [esId(object), key, value]));

                continue steps;
            }

            if(!property.computed && !property.shorthand && this.propertyName(property.key) === '__proto__') {
                list.push(esAssign(esId(object), this.call('withPrototype', [esId(object), this.expression(property.value, true)])));

                continue steps;
            }

            // An anonymous function under a computed key is named by the key's value.
            if(property.computed && isAnonymousFunction(property.value))
                list.push(this.call('defineNamed', [esId(object), key, this.expression(property.value, true)]));
            else
                list.push(this.call('defineData', [esId(object), key, property.computed ? this.expression(property.value, true) : this.namedValue(property.value, property.key)]));
        }

        this.home = savedHome;
        list.push(esId(object));

        return esSequence(list);
    };

    /*
     * Lowerer.prototype.unary
     * R-UNARY-1: typeof reports Symbols and BigInts (CONTRACT.md D6 covers native
     * code); typeof of an undeclared name stays native, so it does not throw.
     * delete of a member is native (accessor markers are ordinary properties).
     */
    Lowerer.prototype.unary = function(node /*:object*/) /*:object*/ {
        var argument = node.argument
            , temp, result;

        if(node.operator === 'typeof') {
            if(argument.type === 'Identifier' && argument.binding == null) {
                temp = this.temp();
                result = esConditional(esBinary('==', esAssign(esId(temp), esUnary('typeof', esId(argument.name))), esString('object')), this.call('typeOf', [esId(argument.name)]), esId(temp));
                this.release(1);

                return result;
            }

            // A member of a host object may only be the direct operand of typeof
            // (a COM method throws when read): runtime.typeOfMember.
            if(argument.type === 'MemberExpression' && argument.object.type !== 'Super' && argument.property.type !== 'PrivateName') {
                var parts = this.memberParts(argument);

                return this.call('typeOfMember', [parts.object, parts.computed ? parts.key : esString(parts.key)]);
            }

            return this.call('typeOf', [this.expression(argument, true)]);
        }

        if(node.operator === 'delete') {
            if(argument.type === 'MemberExpression' && argument.object.type !== 'Super') {
                var parts = this.memberParts(argument);

                return esUnary('delete', esMember(parts.object, parts.computed ? parts.key : parts.key));
            }

            if(argument.type === 'MemberExpression')
                return esSequence([this.thisValue(), this.call('superDelete', [])]);

            if(argument.type === 'OptionalMemberExpression')
                return this.optionalChain(argument, true);

            if(argument.type === 'Identifier')
                return esUnary('delete', this.reference(argument));

            return esSequence([this.expression(argument, false), esBoolean(true)]);
        }

        return esUnary(node.operator, this.expression(argument, true));
    };

    /*
     * Lowerer.prototype.update
     * R-UPDATE-1: ++ / -- read the target once, convert to a number, and write
     * back through the same rules as assignment; postfix yields the old number.
     */
    Lowerer.prototype.update = function(node /*:object*/, used /*:boolean*/) /*:object*/ {
        var argument = node.argument
            , delta    = node.operator === '++' ? '+' : '-'
            , old      = this.temp()
            , result, parts, target, key;

        if(argument.type === 'Identifier') {
            result = esSequence([
                esAssign(esId(old), esUnary('+', this.reference(argument)))
                , this.storeName(argument, esBinary(delta, esId(old), esNumber(1)), false)
                , node.prefix ? null : esId(old)
            ]);
            this.release(1);

            return result;
        }

        if(argument.type === 'CallExpression')
            return esSequence([this.expression(argument, true), this.call('invalidTarget', [])]);

        parts  = argument.object.type === 'Super' || argument.property.type === 'PrivateName' ? null : this.memberParts(argument);
        target = this.temp();
        key    = this.temp();

        if(parts == null) {
            this.release(3);

            return this.assignment({ type: 'AssignmentExpression', operator: node.operator === '++' ? '+=' : '-=', left: argument, right: { type: 'NumericLiteral', value: 1, raw: '1' }, prefixUpdate: node.prefix }, used);
        }

        result = esSequence([
            esAssign(esId(target), parts.object)
            , esAssign(esId(key), parts.computed ? parts.key : esString(parts.key))
            , esAssign(esId(old), esUnary('+', this.memberRead(esId(target), esId(key), true)))
            , this.memberWrite({ type: 'MemberExpression', object: { type: 'LoweredValue', value: esId(target) }, property: { type: 'LoweredValue', value: esId(key) }, computed: true }, esBinary(delta, esId(old), esNumber(1)), !node.prefix ? false : used)
            , node.prefix ? null : esId(old)
        ]);
        this.release(3);

        return result;
    };

    /*
     * Lowerer.prototype.binary
     * R-BINARY-1: ES3 operators stay; `**` uses the captured Math.pow (the same
     * Number::exponentiate, §6.1.6.1.3); `|>` binds its topic (R-PIPE-1);
     * `#x in o` is a private brand check.
     */
    Lowerer.prototype.binary = function(node /*:object*/) /*:object*/ {
        var savedTopic, topic, result;

        if(node.operator === '**')
            return this.call('pow', [this.expression(node.left, true), this.expression(node.right, true)]);

        if(node.operator === '|>') {
            // R-PIPE-1: evaluate the head once into the topic, then the body.
            topic      = this.temp();
            savedTopic = this.topic;
            result     = esAssign(esId(topic), this.expression(node.left, true));
            this.topic = topic;
            result     = esSequence([result, this.expression(node.right, true)]);
            this.topic = savedTopic;
            this.release(1);

            return result;
        }

        if(node.operator === 'in' && node.left.type === 'PrivateName')
            return this.call('privHas', [this.expression(node.right, true), this.privateKey(node.left)]);

        // instanceof honors Symbol.hasInstance (§13.10.2).
        if(node.operator === 'instanceof')
            return this.call('instanceOf', [this.expression(node.left, true), this.expression(node.right, true)]);

        return esBinary(node.operator, this.expression(node.left, true), this.expression(node.right, true));
    };

    /*
     * Lowerer.prototype.logical
     * R-LOGIC-1: && and || stay; `a ?? b` is `(t = a) != null ? t : b`, short-
     * circuit like the spec (§13.13.1). With "use nan-nullish", NaN counts too.
     */
    Lowerer.prototype.logical = function(node /*:object*/) /*:object*/ {
        var temp, result, test;

        if(node.operator !== '??')
            return esBinary(node.operator, this.expression(node.left, true), this.expression(node.right, true));

        temp = this.temp();
        test = esBinary('!=', esAssign(esId(temp), this.expression(node.left, true)), esNull());

        if(this.flags.use['nan-nullish'])
            test = esBinary('&&', test, esBinary('===', esId(temp), esId(temp)));

        result = esConditional(test, esId(temp), this.expression(node.right, true));

        return result;
    };

    /*
     * isCallTarget
     * A call that R-ASSIGN-2 can assign through: `object.m(args)` or
     * `object[k](args)`, with no spread argument, not on super or a private name.
     */
    function isCallTarget(node /*:object*/) /*:boolean*/ {
        var callee = node.callee;

        if(callee.type !== 'MemberExpression' || callee.object.type === 'Super' || callee.property.type === 'PrivateName')
            return false;

        for(var index = 0; index < node.arguments.length; ++index)
            if(node.arguments[index].type === 'SpreadElement')
                return false;

        return true;
    }

    /*
     * Lowerer.prototype.assignment
     * R-ASSIGN-1: `=` with a name, member, or pattern target; compound operators
     * read the target once and write back; `&&=` `||=` `??=` assign only when they
     * must (§13.15.2); `.=` continues a chain from the target's value (R-DOT-1).
     */
    Lowerer.prototype.assignment = function(node /*:object*/, used /*:boolean*/) /*:object*/ {
        var left     = node.left
            , operator = node.operator
            , binaryOp, read, write, target, key, temp, result, parts;

        if(operator === '=') {
            if(left.type === 'ObjectPattern' || left.type === 'ArrayPattern') {
                temp   = this.temp();
                result = esSequence([esAssign(esId(temp), this.expression(node.right, true)), this.assignPattern(left, esId(temp)), used ? esId(temp) : null]);
                this.release(1);

                return result;
            }

            if(left.type === 'Identifier')
                return this.storeName(left, this.namedValue(node.right, left), false);

            if(left.type === 'CallExpression' && !isCallTarget(left))
                return esSequence([this.expression(left, true), this.call('invalidTarget', [])]);

            if(left.type !== 'CallExpression')
                return this.memberWrite(left, this.expression(node.right, true), used);
        }

        if(left.type === 'CallExpression' && (!isCallTarget(left) || operator === '.='))
            return esSequence([this.expression(left, true), this.call('invalidTarget', [])]);

        // R-ASSIGN-2: `object.m(args) = value` assigns through a host object's
        // parameterized property; any other base calls, then throws
        // (runtime.callTarget).
        if(left.type === 'CallExpression') {
            var callTarget = this.fresh('callTarget')
                , callParts  = this.memberParts(left.callee);

            this.hoistVar(callTarget);

            var memberPrefix = esSequence([
                esAssign(esId(callTarget), this.call('callTarget', [callParts.object, callParts.computed ? callParts.key : esString(callParts.key)]))
                , this.call('callArgs', [esId(callTarget), { type: 'ArrayExpression', elements: this.expressionList(left.arguments) }])
            ]);

            if(operator === '=')
                return esSequence([memberPrefix, this.call('hostPut', [esId(callTarget), this.expression(node.right, true)])]);

            read  = this.call('hostRead', [esId(callTarget)]);
            write = function(self, value) {
                return self.call('hostPut', [esId(callTarget), value]);
            };
        // Compound forms: obtain a reader and a writer for the target, evaluated once.
        } else if(left.type === 'Identifier') {
            read  = this.reference(left);
            write = function(self, value) {
                return self.storeName(left, value, false);
            };
        } else if(left.object.type === 'Super' || left.property.type === 'PrivateName') {
            var objectTemp = this.temp();

            parts = left.object.type === 'Super' ? null : { object: this.expression(left.object, true) };
            read  = left.object.type === 'Super'
                ? this.superRead(left)
                : esSequence([esAssign(esId(objectTemp), parts.object), this.call('privGet', [esId(objectTemp), this.privateKey(left.property)])]);
            write = function(self, value) {
                return left.object.type === 'Super'
                    ? self.superWrite(left, value)
                    : self.call('privSet', [esId(objectTemp), self.privateKey(left.property), value]);
            };
        } else {
            parts  = this.memberParts(left);
            target = this.temp();
            key    = this.temp();

            // The object and key are evaluated once, before the read and the write
            // (memberPrefix is placed ahead of the whole result below).
            var memberPrefix = esSequence([esAssign(esId(target), parts.object), esAssign(esId(key), parts.computed ? parts.key : esString(parts.key))]);

            read  = this.memberRead(esId(target), esId(key), true);
            write = function(self, value) {
                return self.memberWrite({ type: 'MemberExpression', object: { type: 'LoweredValue', value: esId(target) }, property: { type: 'LoweredValue', value: esId(key) }, computed: true }, value, true);
            };
        }

        if(operator === '.=') {
            temp   = this.temp();
            this.dotBase = esId(temp);
            result = esSequence([esAssign(esId(temp), read), write(this, this.expression(node.right, true))]);
            this.dotBase = null;
            this.release(1);
        } else if(operator === '&&=' || operator === '||=' || operator === '??=') {
            temp = this.temp();

            var current = esAssign(esId(temp), read);

            if(operator === '&&=')
                result = esConditional(current, write(this, this.namedValue(node.right, left)), esId(temp));
            else if(operator === '||=')
                result = esConditional(current, esId(temp), write(this, this.namedValue(node.right, left)));
            else
                result = esConditional(esBinary('!=', current, esNull()), esId(temp), write(this, this.namedValue(node.right, left)));

            this.release(1);
        } else {
            binaryOp = operator.slice(0, -1);
            temp = this.temp();

            var combined = binaryOp === '**'
                ? this.call('pow', [esAssign(esId(temp), read), this.expression(node.right, true)])
                : esBinary(binaryOp, esAssign(esId(temp), read), this.expression(node.right, true));

            result = write(this, combined);

            if(node.prefixUpdate === false)
                result = esSequence([result, esBinary(binaryOp === '+' ? '-' : '+', esUnary('+', esId(temp)), esNumber(0))]);

            this.release(1);
        }

        if(memberPrefix != null)
            result = esSequence([memberPrefix, result]);

        return result;
    };

    /*
     * Lowerer.prototype.callExpression
     * R-CALL-1: member callees go through the property layer (R-PROP-3); other
     * callees are called natively. A direct `eval(…)` is not supported
     * (CONTRACT.md §5). Spread arguments use Function.prototype.apply.
     */
    Lowerer.prototype.callExpression = function(node /*:object*/) /*:object*/ {
        var callee = node.callee
            , args   = node.arguments
            , lowered;

        if(callee.type === 'Super')
            return this.superCall(node);

        if(callee.type === 'Identifier' && callee.name === 'eval' && callee.binding == null)
            throw internalError("a direct eval reached lowering; checkSupported refuses it");

        if((callee.type === 'MemberExpression') && !callee.optionalBase)
            return this.methodCall(callee, args);

        // `(a?.b)(…)`: the parentheses keep the reference, so the call's `this` is
        // the object the chain last read from (§13.3.6.1, §13.2.10.1).
        if(callee.type === 'OptionalMemberExpression')
            return this.optionalChain(callee, false, args);

        if(args.length && args[0].type === 'LoweredArgument') {
            var rest = [args[0].value].concat(this.argumentList(args.slice(1)));

            if(callee.type === 'MemberExpression')
                return this.methodCall(callee, [{ type: 'LoweredValue', value: args[0].value }].concat(args.slice(1)));

            return esCall(this.expression(callee, true), rest);
        }

        if(this.hasSpread(args))
            return this.call('apply', [this.expression(callee, true), esUndefined(), this.spreadArray(args)]);

        lowered = this.expression(callee, true);

        return esCall(lowered, this.argumentList(args));
    };

    /*
     * Lowerer.prototype.newExpression
     * R-NEW-1 (§13.3.5.1.1 EvaluateNew): the callee, then the arguments, then
     * the check that the callee is a constructor (arrows and methods are not).
     * With arguments, the check rides in the last one, so `new` stays native:
     *   new (t1 = F)(a, (t2 = b, bl$.constructor(t1), t2))
     */
    Lowerer.prototype.newExpression = function(node /*:object*/) /*:object*/ {
        var args = node.arguments
            , callee, list, last, target;

        if(this.hasSpread(args))
            return this.call('construct', [this.expression(node.callee, true), this.spreadArray(args)]);

        if(!args.length)
            return esNew(this.call('constructor', [this.expression(node.callee, true)]), []);

        target = this.temp();
        callee = esAssign(esId(target), this.expression(node.callee, true));
        list   = this.argumentList(args);
        last   = this.temp();
        list[list.length - 1] = esSequence([esAssign(esId(last), list[list.length - 1]), this.call('constructor', [esId(target)]), esId(last)]);

        return esNew(callee, list);
    };

    /*
     * Lowerer.prototype.optionalChain
     * R-OPT-1: an optional chain evaluates left to right; at the first `?.` whose
     * base is null or undefined, the whole chain is undefined and nothing after it
     * runs (§13.3.9). Calls keep their `this`. With `forDelete`, the result is
     * `delete chain` (true when short-circuited).
     */
    Lowerer.prototype.optionalChain = function(node /*:object*/, forDelete /*:?boolean*/, callArgs /*:?Array*/) /*:object*/ {
        var links = []
            , link  = node
            , temps = 0
            , value, receiver, result, index, current, checks;

        // Collect the chain, outermost last.
        while(link.type === 'OptionalMemberExpression' || link.type === 'OptionalCallExpression') {
            links.unshift(link);
            link = link.type === 'OptionalCallExpression' ? link.callee : link.object;
        }

        value = this.temp();
        ++temps;
        receiver = this.temp();
        ++temps;
        checks = [];
        result = [esAssign(esId(value), this.chainBase(link, receiver))];

        links: for(index = 0; index < links.length; ++index) {
            current = links[index];

            if(current.optional)
                checks.push(result.length);

            var last = index === links.length - 1;

            if(current.type === 'OptionalMemberExpression') {
                var key = current.property.type === 'PrivateName' ? null : (current.computed ? this.expression(current.property, true) : current.property.name);

                if(forDelete && last) {
                    result.push(esAssign(esId(value), esUnary('delete', esMember(esId(value), current.computed ? key : key))));

                    continue links;
                }

                result.push(esAssign(esId(receiver), esId(value)));

                if(current.property.type === 'PrivateName')
                    result.push(esAssign(esId(value), this.call('privGet', [esId(receiver), this.privateKey(current.property)])));
                else
                    result.push(esAssign(esId(value), this.memberRead(esId(receiver), key, current.computed)));
            } else {
                // A call: `this` is the object the callee was read from, if any.
                var callee = links[index - 1] != null && links[index - 1].type === 'OptionalMemberExpression' ? esId(receiver) : (index === 0 && link.type === 'MemberExpression' ? esId(receiver) : esUndefined());

                result.push(esAssign(esId(value), this.hasSpread(current.arguments)
                    ? this.call('apply', [esId(value), callee, this.spreadArray(current.arguments)])
                    : esCall(esMember(esId(this.prefix + 'C'), 'call'), [esId(value), callee].concat(this.argumentList(current.arguments)))));
            }
        }

        // Fold from the right: an optional link's check guards that link and
        // everything after it, testing the value the previous link produced. A
        // parenthesized chain being called is called after the whole chain, even
        // when it short-circuited (calling undefined then throws, as it should).
        var output = esId(value);

        for(index = result.length - 1; index >= 0; --index) {
            output = esSequence([result[index], output]);

            if(indexOf(checks, index) >= 0)
                output = esConditional(esBinary('==', esId(value), esNull()), forDelete ? esBoolean(true) : esUndefined(), output);
        }

        if(callArgs != null)
            output = esSequence([esAssign(esId(value), output), esCall(esMember(esId(this.prefix + 'C'), 'call'), [esId(value), esId(receiver)].concat(this.argumentList(callArgs)))]);

        this.release(temps);

        return output;
    };

    /*
     * Lowerer.prototype.chainBase
     * The start of an optional chain. A member base also leaves its object in
     * `receiver`, for a call that follows.
     */
    Lowerer.prototype.chainBase = function(base /*:object*/, receiver /*:string*/) /*:object*/ {
        if(base.type === 'MemberExpression' && base.object.type !== 'Super' && base.property.type !== 'PrivateName') {
            var parts = this.memberParts(base);

            return esSequence([esAssign(esId(receiver), parts.object), this.memberRead(esId(receiver), parts.key, parts.computed)]);
        }

        if(base.type === 'DotAssignBase')
            return this.dotBase;

        return this.expression(base, true);
    };

    /*
     * Lowerer.prototype.metaProperty
     * R-META-1: new.target is the constructor when called with `new`, else
     * undefined; import.meta comes from the module loader.
     */
    Lowerer.prototype.metaProperty = function(node /*:object*/) /*:object*/ {
        var fn = this.nonArrow();

        if(node.meta.name === 'import')
            return this.call('importMeta', []);

        if(fn.newTargetName == null) {
            fn.newTargetName = this.fresh('newTarget');
            fn.prologue.unshift(esVar([esDeclarator(fn.newTargetName, this.call('newTarget', [{ type: 'ThisExpression' }, fn.selfName != null ? esId(fn.selfName) : esId('arguments')]))]));
        }

        return esId(fn.newTargetName);
    };

    // ---- 6l. Classes (§15.7) ----

    /*
     * Lowerer.prototype.classDeclaration
     * R-CLASS-1: `class C …` binds C (a lexical binding) to the class value where
     * the declaration runs.
     */
    Lowerer.prototype.classDeclaration = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var binding = node.id.binding;

        binding.declarationNode = node;
        out.push(esStatement(esAssign(this.bindingTarget(binding), this.classValue(node, node.id.name)), node));
    };

    /*
     * Lowerer.prototype.expressionList
     * Each expression of a list, lowered in order.
     */
    Lowerer.prototype.expressionList = function(list /*:Array*/) /*:Array*/ {
        var out = [];

        for(var index = 0; index < list.length; ++index)
            out.push(this.expression(list[index], true));

        return out;
    };

    /*
     * Lowerer.prototype.classValue
     * R-CLASS-2: a class as an ES3 value, built inside a function that receives
     * the evaluated superclass (§15.7.14 ClassDefinitionEvaluation):
     *   1. the constructor function, which checks it was called with `new`;
     *   2. prototype and static setup from the superclass;
     *   3. each element in order: computed keys evaluated, methods and
     *      accessors defined non-enumerable, fields collected;
     *   4. static fields and static blocks, in order, with `this` = the class.
     * Instance fields (and private-method brands) are added by the constructor:
     * first thing in a base class, right after super() in a derived class.
     */
    Lowerer.prototype.classValue = function(node /*:object*/, name /*:?string*/) /*:object*/ {
        var scope       = node.scope
            , fn          = this.enterFunction(scope, false)
            , className   = node.id != null ? node.id.name : (name != null ? name : '')
            , ctorName    = this.fresh('class')
            , superName   = this.fresh('super')
            , fieldsName  = this.fresh('fields')
            , body        = []
            , statics     = []
            , privates    = {}
            , derived     = node.superClass != null
            , members     = node.body.body
            , constructorNode = null
            , decorated   = !!(node.decorators && node.decorators.length)
            , decorations = null
            , decoratorsName = null
            , index, member, key, target, value, result, decorators, elementIndex, kind;

        fn.strict = true;
        this.prepareScope(scope);

        for(index = 0; index < members.length; ++index)
            if(members[index].decorators && members[index].decorators.length)
                decorated = true;

        // R-DECO-1: a decorated class keeps a Decoration (runtime.decorations).
        // Its class decorators were evaluated before the heritage, as the
        // function's first argument. Inside the body the class's name reads the
        // class decorators' replacement once they have run (selfName).
        if(decorated) {
            decorations    = this.fresh('decoration');
            decoratorsName = this.fresh('decorators');
            this.hoistVar(decorations);

            if(node.id != null) {
                var selfName = this.fresh('self');

                this.hoistVar(selfName);
            }
        }

        // The class's own name inside the class body is the constructor itself
        // (or, decorated, selfName).
        if(node.id != null)
            for(var bindingKey in scope.bindings)
                if(own(scope.bindings, bindingKey) && scope.bindings[bindingKey].kind === 'class-name')
                    scope.bindings[bindingKey].output = selfName != null ? selfName : ctorName;

        // Private names: one key object per class evaluation (§15.7.14 step 6).
        for(index = 0; index < members.length; ++index) {
            member = members[index];

            if(member.key != null && member.key.type === 'PrivateName' && !own(privates, '#' + member.key.id.name)) {
                var privateVar = this.fresh('private');

                privates['#' + member.key.id.name] = privateVar;
                this.hoistVar(privateVar);
                body.push(esStatement(esAssign(esId(privateVar), this.call('privateName', [esString(member.key.id.name)]))));
            }
        }

        this.privateScopes = this.privateScopes || [];
        this.privateScopes.push(privates);

        for(index = 0; index < members.length; ++index)
            if(members[index].type === 'ClassMethod' && members[index].kind === 'constructor')
                constructorNode = members[index];

        body.unshift(esVar([esDeclarator(ctorName, this.constructorFunction(node, constructorNode, ctorName, superName, fieldsName, derived)), esDeclarator(fieldsName, { type: 'ArrayExpression', elements: [] })]));
        body.push(esStatement(this.call('classSetup', [esId(ctorName), derived ? esId(superName) : this.call('noSuper', []), esString(className)])));

        if(decorated) {
            if(selfName != null)
                body.push(esStatement(esAssign(esId(selfName), esId(ctorName))));

            body.push(esStatement(esAssign(esId(decorations), this.call('decorations', [esId(decoratorsName), esId(ctorName), derived ? esId(superName) : esNull(), className.length ? esString(className) : esUndefined()]))));
            body.push(esStatement(esAssign(esMember(esId(fieldsName), 'decoration'), esId(decorations))));
        }

        members: for(index = 0; index < members.length; ++index) {
            member = members[index];

            if(member.type === 'ClassMethod' && member.kind === 'constructor')
                continue members;

            if(member.type === 'StaticBlock') {
                statics.push(esStatement(esCall(esMember(this.staticBlock(member, ctorName, superName), 'call'), [esId(ctorName)])));

                continue members;
            }

            this.home = { constructor: ctorName, superName: superName, isStatic: member.isStatic, derived: derived };
            target = member.isStatic ? esId(ctorName) : esMember(esId(ctorName), 'prototype');
            decorators = null;

            // An element's decorators are evaluated before its computed key.
            if(member.decorators && member.decorators.length) {
                decorators = this.fresh('decorators');
                this.hoistVar(decorators);
                body.push(esStatement(esAssign(esId(decorators), { type: 'ArrayExpression', elements: this.expressionList(member.decorators) })));
            }

            if(member.key.type === 'PrivateName') {
                key = esId(privates['#' + member.key.id.name]);
            } else if(member.computed) {
                var keyVar = decorated || member.type === 'ClassAccessorProperty' ? this.fresh('key') : this.temp();

                if(decorated || member.type === 'ClassAccessorProperty')
                    this.hoistVar(keyVar);

                body.push(esStatement(esAssign(esId(keyVar), this.call('toKey', [this.expression(member.key, true)]))));
                key = esId(keyVar);
            } else {
                key = esString(this.propertyName(member.key));
            }

            if(member.type === 'ClassMethod' || member.type === 'ClassPrivateMethod') {
                value = this.functionValue(member, null, member.kind === 'get' ? 'getter' : member.kind === 'set' ? 'setter' : 'method');

                if(member.type === 'ClassPrivateMethod')
                    body.push(esStatement(this.call('privateMethod', [key, esString(member.kind), value, esBoolean(member.isStatic), member.isStatic ? esId(ctorName) : esId(fieldsName)])));
                else if(member.kind === 'get' || member.kind === 'set')
                    body.push(esStatement(this.call('defineAccessor', [target, key, member.kind === 'get' ? value : esNull(), member.kind === 'set' ? value : esNull(), esBoolean(false), esBoolean(true)])));
                else
                    body.push(esStatement(this.call('defineMethod', [target, key, value])));

                if(decorators != null)
                    body.push(esStatement(esCall(esMember(esId(decorations), 'element'), [esString(member.kind === 'get' ? 'getter' : member.kind === 'set' ? 'setter' : 'method'), target, key, esBoolean(member.isStatic), esId(decorators)])));

                continue members;
            }

            // R-DECO-2: `accessor x = v` is a getter and setter over private
            // storage, which is initialized like a private field.
            var storage = null;

            if(member.type === 'ClassAccessorProperty') {
                var pair = this.fresh('accessor');

                storage = this.fresh('storage');
                this.hoistVar(storage);
                this.hoistVar(pair);
                body.push(esStatement(esAssign(esId(storage), this.call('privateName', [esString('accessor storage')]))));
                body.push(esStatement(esAssign(esId(pair), this.call('autoAccessor', [esId(storage)]))));

                if(member.key.type === 'PrivateName') {
                    body.push(esStatement(this.call('privateMethod', [key, esString('get'), esMember(esId(pair), 'get'), esBoolean(member.isStatic), member.isStatic ? esId(ctorName) : esId(fieldsName)])));
                    body.push(esStatement(this.call('privateMethod', [key, esString('set'), esMember(esId(pair), 'set'), esBoolean(member.isStatic), member.isStatic ? esId(ctorName) : esId(fieldsName)])));
                } else {
                    body.push(esStatement(this.call('defineAccessor', [target, key, esMember(esId(pair), 'get'), esMember(esId(pair), 'set'), esBoolean(false), esBoolean(true)])));
                }
            }

            // A field: its initializer runs later, with `this` the instance (or the
            // class). A computed key names the anonymous function it holds then. A
            // decorated class registers it, so decorators can wrap its initializer
            // and run what they add right after it is defined.
            var initializer = this.fieldInitializer(member)
                , fieldNamed  = esBoolean(storage == null && member.computed && member.value != null && isAnonymousFunction(member.value))
                , fieldKey    = storage != null ? esId(storage) : key
                , isPrivate   = esBoolean(storage != null || member.key.type === 'PrivateName')
                , after       = esNull()
                , record;

            if(decorators != null) {
                kind         = storage != null ? 'accessor' : 'field';
                elementIndex = this.fresh('element');
                this.hoistVar(elementIndex);
                body.push(esStatement(esAssign(esId(elementIndex), esCall(esMember(esId(decorations), 'element'), [esString(kind), member.key.type === 'PrivateName' ? esNull() : target, key, esBoolean(member.isStatic), esId(decorators)]))));
                initializer = esCall(esMember(esId(decorations), 'initializer'), [esId(elementIndex), initializer]);
                after       = esCall(esMember(esId(decorations), 'after'), [esId(elementIndex)]);
            }

            record = { type: 'ArrayExpression', elements: [fieldKey, initializer, isPrivate, fieldNamed, after] };

            if(member.isStatic)
                statics.push(esStatement(this.call('defineField', [esId(ctorName), fieldKey, initializer, isPrivate, fieldNamed, after])));
            else
                body.push(esStatement(esCall(esMember(esId(fieldsName), 'push'), [record])));
        }

        this.home = null;
        this.privateScopes.pop();

        // The decorators apply before the static elements run (R-DECO-1), and
        // the class expression's value is the decorated class.
        if(decorated) {
            if(selfName != null)
                statics.unshift(esStatement(esAssign(esId(selfName), esMember(esId(decorations), 'Class'))));

            statics.unshift(esStatement(esCall(esMember(esId(decorations), 'apply'), [])));
        }

        body.push.apply(body, statics);
        body.push(esReturn(decorated ? esCall(esMember(esId(decorations), 'finish'), []) : esId(ctorName)));

        if(!decorated) {
            result = esFunction([superName], this.functionPrologue(fn).concat(body));
            this.exitFunction();

            return esCall(result, [derived ? this.expression(node.superClass, true) : esUndefined()]);
        }

        result = esFunction([decoratorsName, superName], this.functionPrologue(fn).concat(body));
        this.exitFunction();

        return esCall(result, [{ type: 'ArrayExpression', elements: this.expressionList(node.decorators) }, derived ? this.expression(node.superClass, true) : esUndefined()]);
    };

    /*
     * Lowerer.prototype.constructorFunction
     * The class constructor (§10.2.1, §15.7.14). A derived constructor's `this`
     * is uninitialized until super() returns (R-CLASS-3); its implicit form
     * forwards its arguments to super (§15.7.14 step 10).
     */
    Lowerer.prototype.constructorFunction = function(node /*:object*/, ctor /*:?object*/, ctorName /*:string*/, superName /*:string*/, fieldsName /*:string*/, derived /*:boolean*/) /*:object*/ {
        var fn, body, value, params, thisName;

        if(ctor == null) {
            fn = this.enterFunction(null, false);
            fn.strict = true;
            body = [esStatement(this.call('classCheck', [{ type: 'ThisExpression' }, esId(ctorName)]))];

            if(derived)
                body.push(esReturn(this.call('initFields', [this.call('superConstruct', [esId(superName), { type: 'ThisExpression' }, this.call('rest', [esId('arguments'), esNumber(0)])]), esId(fieldsName)])));
            else
                body.push(esStatement(this.call('initFields', [{ type: 'ThisExpression' }, esId(fieldsName)])));

            value = esFunction([], body);
            this.exitFunction();

            return value;
        }

        this.ctorInfo = { derived: derived, superName: superName, fieldsName: fieldsName, ctorName: ctorName, thisName: derived ? this.fresh('this') : null };
        value = this.functionValue(ctor, null, 'constructor');
        this.ctorInfo = null;

        return value;
    };

    /*
     * Lowerer.prototype.fieldInitializer
     * A field's initializer as a function called with the instance (or class) as
     * `this`; a field without one initializes to undefined.
     */
    Lowerer.prototype.fieldInitializer = function(member /*:object*/) /*:object*/ {
        var fn, value, result;

        if(member.value == null)
            return esNull();

        fn = this.enterFunction(member.scope, false);
        fn.strict = true;
        fn.kind = 'field';
        // A field's key names an anonymous function it holds (§15.7.10); a
        // computed key's value is known only when the class is defined, so
        // runtime.defineField names that one (fieldNamed).
        if(member.computed)
            value = this.expression(member.value, true);
        else
            value = this.namedValue(member.value, member.key.type === 'PrivateName' ? { type: 'Name', name: '#' + member.key.id.name } : member.key);
        result = esFunction([], this.functionPrologue(fn).concat([esReturn(value)]));
        this.exitFunction();

        return result;
    };

    /*
     * Lowerer.prototype.staticBlock
     * `static { … }` as a function called with the class as `this`.
     */
    Lowerer.prototype.staticBlock = function(member /*:object*/, ctorName /*:string*/, superName /*:string*/) /*:object*/ {
        var fn  = this.enterFunction(member.scope, false)
            , out = []
            , result;

        fn.strict = true;
        fn.kind = 'static';
        this.home = { constructor: ctorName, superName: superName, isStatic: true };
        this.prepareScope(member.scope);
        this.enterFunctionBody(member.scope, out, member.body);
        this.statements(member.body, out);
        result = esFunction([], this.functionPrologue(fn).concat(out));
        this.exitFunction();
        this.home = null;

        return result;
    };

    /*
     * Lowerer.prototype.superParent
     * Where `super.x` starts looking (§13.3.7.1 MakeSuperPropertyReference): the
     * superclass prototype for instance members, the superclass itself for
     * static ones, the prototype of the object literal for its methods.
     */
    Lowerer.prototype.superParent = function() /*:object*/ {
        var home = this.homeOf();

        if(home == null)
            throw internalError("'super' outside a method");

        if(home.literal)
            return this.call('protoOf', [home.object]);

        if(home.superName == null || !home.derived)
            return home.isStatic ? esMember(esId('Function'), 'prototype') : esMember(esId('Object'), 'prototype');

        return home.isStatic ? esId(home.superName) : esMember(esId(home.superName), 'prototype');
    };

    /*
     * Lowerer.prototype.homeOf
     * The home object of the method being lowered.
     */
    Lowerer.prototype.homeOf = function() /*:?object*/ {
        var fn = this.nonArrow();

        return fn.home != null ? fn.home : this.home;
    };

    /*
     * Lowerer.prototype.superRead / superWrite
     * R-CLASS-4: `super.x` reads from the parent with `this` as the receiver;
     * `super.x = v` writes through a setter found there, or onto `this`.
     */
    Lowerer.prototype.superRead = function(node /*:object*/) /*:object*/ {
        var key = node.computed ? this.call('toKey', [this.expression(node.property, true)]) : esString(node.property.name);

        return this.call('superGet', [this.superParent(), key, this.thisValue()]);
    };

    Lowerer.prototype.superWrite = function(node /*:object*/, value /*:object*/) /*:object*/ {
        var key = node.computed ? this.call('toKey', [this.expression(node.property, true)]) : esString(node.property.name);

        return this.call('superSet', [this.superParent(), key, value, this.thisValue(), esBoolean(true)]);
    };

    /*
     * Lowerer.prototype.superCall
     * R-CLASS-3: super(args) constructs the superclass part of `this`, binds
     * `this` (a second call throws), then adds this class's fields.
     */
    Lowerer.prototype.superCall = function(node /*:object*/) /*:object*/ {
        var fn   = this.nonArrow()
            , info = fn.ctorInfo
            , args = this.hasSpread(node.arguments) ? this.spreadArray(node.arguments) : { type: 'ArrayExpression', elements: this.argumentList(node.arguments) };

        if(info == null)
            throw internalError("super() outside a derived constructor");

        return esAssign(esId(info.thisName), this.call('superCalled', [esId(info.thisName), this.call('initFields', [this.call('superConstruct', [esId(info.superName), { type: 'ThisExpression' }, args]), esId(info.fieldsName)])]));
    };

    /*
     * Lowerer.prototype.privateKey
     * The key object of a private name, from the innermost class declaring it.
     */
    Lowerer.prototype.privateKey = function(node /*:object*/) /*:object*/ {
        var name = '#' + node.id.name;

        for(var index = (this.privateScopes || []).length - 1; index >= 0; --index)
            if(own(this.privateScopes[index], name))
                return esId(this.privateScopes[index][name]);

        throw internalError("undeclared private name " + name);
    };

    // ---- 6m. Modules (§16.2) and using (Explicit Resource Management) ----

    /*
     * Lowerer.prototype.moduleStatement
     * R-MOD-1: imports become namespace objects from the loader (read live through
     * their export accessors, R-NAME-1); exports become accessors on this module's
     * namespace, defined when the module starts so cycles see them (§16.2.1.6).
     */
    Lowerer.prototype.moduleStatement = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var exportsName = this.moduleExports()
            , index, specifier, ns, declaration;

        switch(node.type) {
            case 'ImportDeclaration': {
                ns = this.fresh('module');
                this.hoistVar(ns);
                this.fn.prologue.push(esStatement(esAssign(esId(ns), this.call('importModule', [esString(node.source.value)])), node));

                for(index = 0; index < node.specifiers.length; ++index) {
                    specifier = node.specifiers[index];

                    var binding = specifier.local.binding;

                    binding.importFrom = ns;
                    binding.importName = specifier.type === 'ImportDefaultSpecifier' ? 'default' : specifier.type === 'ImportNamespaceSpecifier' ? null : this.propertyName(specifier.imported);
                }
            } break;

            case 'ExportNamedDeclaration': {
                if(node.source != null) {
                    ns = this.fresh('module');
                    this.hoistVar(ns);
                    this.fn.prologue.push(esStatement(esAssign(esId(ns), this.call('importModule', [esString(node.source.value)])), node));

                    for(index = 0; index < node.specifiers.length; ++index) {
                        specifier = node.specifiers[index];
                        this.fn.prologue.push(esStatement(this.call('reexport', [esId(exportsName), esString(this.propertyName(specifier.exported)), esId(ns), esString(this.propertyName(specifier.local))])));
                    }

                    break;
                }

                if(node.declaration != null) {
                    declaration = node.declaration;
                    this.statement(declaration, out);

                    var names = declaration.type === 'VariableDeclaration' ? boundNamesOf(declaration, []) : [declaration.id];

                    for(index = 0; index < names.length; ++index)
                        this.exportLive(exportsName, names[index].name, names[index].binding);

                    break;
                }

                for(index = 0; index < node.specifiers.length; ++index) {
                    specifier = node.specifiers[index];
                    this.exportLive(exportsName, this.propertyName(specifier.exported), specifier.local.binding);
                }
            } break;

            case 'ExportDefaultDeclaration': {
                declaration = node.declaration;

                if((declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassDeclaration') && declaration.id != null) {
                    this.statement(declaration, out);
                    this.exportLive(exportsName, 'default', declaration.id.binding);
                } else {
                    var value = declaration.type === 'FunctionDeclaration' ? this.named(this.functionValue(declaration, null), 'default') : declaration.type === 'ClassDeclaration' ? this.classValue(declaration, 'default') : this.namedValue(declaration, { type: 'Identifier', name: 'default' });

                    out.push(esStatement(this.call('exportValue', [esId(exportsName), esString('default'), value]), node));
                }
            } break;

            case 'ExportAllDeclaration': {
                ns = this.call('importModule', [esString(node.source.value)]);

                if(node.exported != null)
                    this.fn.prologue.push(esStatement(this.call('exportValue', [esId(exportsName), esString(this.propertyName(node.exported)), ns]), node));
                else
                    this.fn.prologue.push(esStatement(this.call('exportAll', [esId(exportsName), ns]), node));
            } break;
        } // :switch node.type
    };

    /*
     * Lowerer.prototype.moduleExports
     * This module's namespace object, created on line 1 by the loader.
     */
    Lowerer.prototype.moduleExports = function() /*:string*/ {
        if(this.exportsName == null) {
            this.exportsName = this.fresh('exports');
            this.programVar(this.exportsName);
            this.programPrologue(esStatement(esAssign(esId(this.exportsName), this.call('moduleExports', []))));
        }

        return this.exportsName;
    };

    /*
     * Lowerer.prototype.programPrologue
     * A statement placed at the very start of the program, after the ones
     * placed there before it: the namespace first, then its exports, then the
     * imports (so a cycle back to this module finds its exports defined).
     */
    Lowerer.prototype.programPrologue = function(statement /*:object*/) /*:void*/ {
        var fn = this.fn;

        while(fn.outer != null)
            fn = fn.outer;

        fn.headCount = fn.headCount || 0;
        fn.prologue.splice(fn.headCount, 0, statement);
        ++fn.headCount;
    };

    /*
     * Lowerer.prototype.exportLive
     * An exported local binding: a getter that reads it, so importers see later
     * assignments (live bindings, §16.2.1.6.2).
     */
    Lowerer.prototype.exportLive = function(exportsName /*:string*/, name /*:string*/, binding /*:object*/) /*:void*/ {
        var getter = esFunction([], [esReturn(binding.importFrom != null ? this.importRead(binding) : this.bindingTarget(binding))]);

        this.programPrologue(esStatement(this.call('exportLive', [esId(exportsName), esString(name), getter])));
    };

    /*
     * Lowerer.prototype.importRead
     * A read of an imported binding: the namespace's export, through its accessor.
     */
    Lowerer.prototype.importRead = function(binding /*:object*/) /*:object*/ {
        if(binding.importName == null)
            return esId(binding.importFrom);

        return this.call('get', [esId(binding.importFrom), esString(binding.importName)]);
    };

    /*
     * Lowerer.prototype.usingDeclaration
     * R-USING-1: each `using x = v` registers v's dispose method on the enclosing
     * block's disposal stack (set up by usingBlock) and binds x to v.
     */
    Lowerer.prototype.usingDeclaration = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var stack = this.usingStack
            , list  = [];

        if(stack == null)
            throw internalError("'using' outside a block with a disposal stack");

        for(var index = 0; index < node.declarations.length; ++index) {
            var declarator = node.declarations[index];

            declarator.id.binding.declarationNode = declarator;
            list.push(this.bindPattern(declarator.id, esCall(esMember(esId(stack), 'use'), [this.expression(declarator.init, true), esBoolean(node.kind === 'await using')]), true));
        }

        out.push(esStatement(esSequence(list), node));
    };

    /*
     * Lowerer.prototype.usingBlock
     * R-USING-2: a statement list with `using` declarations runs inside
     *   try { … } catch(e) { stack.fail(e) } finally { stack.dispose() }
     * so its resources are disposed in reverse order when the block exits, and a
     * disposal error is combined with the block's own in a SuppressedError. With
     * `await using`, the finally block awaits exactly where DisposeResources does
     * (§9.5.8), starting synchronously:
     *   while(stack.next()) try { await stack.value } catch(e) { stack.fail(e) }
     *   stack.end()
     */
    Lowerer.prototype.usingBlock = function(list /*:Array*/, lower /*:function*/) /*:Array*/ {
        var hasUsing = false
            , isAsync  = false
            , stack, saved, inner, error, finalizer;

        for(var index = 0; index < list.length; ++index) {
            if(list[index].type === 'VariableDeclaration' && (list[index].kind === 'using' || list[index].kind === 'await using')) {
                hasUsing = true;

                if(list[index].kind === 'await using')
                    isAsync = true;
            }
        }

        if(!hasUsing)
            return lower();

        stack = this.fresh('disposal');
        error = this.fresh('error');
        this.hoistVar(stack);
        saved = this.usingStack;
        this.usingStack = stack;
        inner = lower();
        this.usingStack = saved;

        if(isAsync) {
            var rejected = this.fresh('error');

            finalizer = [
                {
                    type: 'WhileStatement'
                    , test: esCall(esMember(esId(stack), 'next'), [])
                    , body: {
                        type: 'TryStatement'
                        , block: esBlock([esStatement({ type: 'AwaitExpression', argument: esMember(esId(stack), 'value') })])
                        , handler: { type: 'CatchClause', param: esId(rejected), body: esBlock([esStatement(esCall(esMember(esId(stack), 'fail'), [esId(rejected)]))]) }
                        , finalizer: null
                        , synthetic: true
                    }
                }
                , esStatement(esCall(esMember(esId(stack), 'end'), []))
            ];
        } else {
            finalizer = [esStatement(esCall(esMember(esId(stack), 'dispose'), []))];
        }

        return [
            esStatement(esAssign(esId(stack), this.call('disposalStack', [])))
            , {
                type: 'TryStatement'
                , block: esBlock(inner)
                , handler: { type: 'CatchClause', param: esId(error), body: esBlock([esStatement(esCall(esMember(esId(stack), 'fail'), [esId(error)]))]) }
                , finalizer: esBlock(finalizer)
                , synthetic: true
            }
        ];
    };

    /*
     * Lowerer.prototype.forAwaitStatement
     * R-FOR-4: for-await awaits each next() result (§14.7.5.7); an early exit
     * awaits return() on the iterator.
     */
    Lowerer.prototype.forAwaitStatement = function(node /*:object*/, out /*:Array*/) /*:void*/ {
        var scope    = node.scope
            , iterator = this.fresh('iterator')
            , env, body, loop;

        this.prepareScope(scope);
        env = this.headEnv(scope);
        this.declareLexicalHead(scope, env);
        this.hoistVar(iterator);

        body = [esStatement(this.forHeadAssign(node, esMember(esId(iterator), 'value'), env)), this.loopBody(node.body, node)];
        loop = place({
            type: 'WhileStatement'
            , test: esUnary('!', this.call('asyncDone', [esId(iterator), { type: 'AwaitExpression', argument: this.call('asyncNext', [esId(iterator)]) }]))
            , body: esBlock(body)
        }, node);

        if(node.loopLabel != null)
            loop = { type: 'LabeledStatement', label: esId(node.loopLabel), body: loop };

        out.push(esStatement(esAssign(esId(iterator), this.call('asyncIterator', [this.expression(node.right, true)])), node));
        out.push({
            type: 'TryStatement'
            , block: esBlock([loop])
            , handler: null
            , finalizer: esBlock([esStatement({ type: 'AwaitExpression', argument: this.call('asyncClose', [esId(iterator)]) })])
            , synthetic: true
        });
    };

    // :lowering-statements-end

    // ================================================================
    // 7. Printer
    // ================================================================
    // The printer accepts only ES3 node types (GRAMMAR.md §10), so no ESX syntax
    // can reach the output: anything else is a baseline.InternalError. It adds the
    // parentheses precedence requires, puts every statement back on its source
    // line where the output has not yet passed it (STYLEGUIDE.md, Generated
    // Output), and avoids the JScript hazards listed in GRAMMAR.md §10.

    // Words JScript rejects as identifiers, object keys and dot properties: exactly
    // the reserved words of §12.7.2 (tests/probes/reserved-words.js). JScript
    // accepts ES3's future reserved words (static, int, char, …), so those are
    // printed as written.
    var ES3_RESERVED = KEYWORDS;

    // Expression precedence for printing; higher binds tighter.
    var PRECEDENCE = {
        'SequenceExpression': 0
        , 'AssignmentExpression': 1
        , 'ConditionalExpression': 2
        , '||': 3, '&&': 4, '|': 5, '^': 6, '&': 7
        , '==': 8, '!=': 8, '===': 8, '!==': 8
        , '<': 9, '>': 9, '<=': 9, '>=': 9, 'instanceof': 9, 'in': 9
        , '<<': 10, '>>': 10, '>>>': 10, '+': 11, '-': 11, '*': 12, '/': 12, '%': 12
        , 'UnaryExpression': 14
        , 'UpdatePrefix': 14
        , 'UpdatePostfix': 15
        , 'NewExpression': 16
        , 'CallExpression': 17
        , 'MemberExpression': 18
        , 'primary': 20
    };

    /*
     * isES3Name
     * Whether `name` may be printed as an ES3 identifier: identifier characters
     * only, and not a word JScript reserves.
     */
    function isES3Name(name /*:string*/) /*:boolean*/ {
        if(!name.length || own(ES3_RESERVED, name))
            return false;

        for(var index = 0, cp; index < name.length; index += cp > 0xFFFF ? 2 : 1) {
            cp = codePointAt(name, index);

            if(!(index === 0 ? isIdentifierStart(cp) : isIdentifierPart(cp)))
                return false;
        }

        return true;
    }

    /*
     * quoteString
     * A string literal for `value` in the given quote character. Escapes what ES3
     * and JScript need: the quote, backslash, line terminators, control characters
     * (\v as \x0B, which JScript misreads), and U+2028 / U+2029.
     */
    function quoteString(value /*:string*/, quote /*:string*/) /*:string*/ {
        var out   = quote
            , start = 0
            , code, escape;

        chars: for(var index = 0; index < value.length; ++index) {
            code = value.charCodeAt(index);

            if(code >= 0x20 && code !== 0x5C && code !== quote.charCodeAt(0) && code !== 0x2028 && code !== 0x2029 && code !== 0x7F)
                continue chars;

            switch(code) {
                case 0x5C: {
                    escape = '\\\\'
                } break;

                case 0x0A: {
                    escape = '\\n'
                } break;

                case 0x0D: {
                    escape = '\\r'
                } break;

                case 0x09: {
                    escape = '\\t'
                } break;

                case 0x08: {
                    escape = '\\b'
                } break;

                case 0x0C: {
                    escape = '\\f'
                } break;

                case 0x2028:
                case 0x2029: {
                    escape = '\\u' + code.toString(16)
                } break;

                default: {
                    escape = code === quote.charCodeAt(0)
                        ? '\\' + quote
                        : '\\x' + ('0' + code.toString(16).toUpperCase()).slice(-2);
                } break;
            } // :chars | switch code

            out  += value.slice(start, index) + escape;
            start = index + 1;
        }

        return out + value.slice(start) + quote;
    }

    /*
     * numberText
     * The ES3 text for a numeric literal: its own text when that is already ES3
     * (decimal or hex, no separators), otherwise its value. JScript reads both
     * back as the same Number (tests/probes/numbers.js).
     */
    function numberText(node /*:object*/) /*:string*/ {
        var raw   = node.raw
            , value = node.value;

        if(raw != null && /^(0[xX][0-9a-fA-F]+|0[0-7]*|([1-9][0-9]*|0)?(\.[0-9]*)?([eE][+-]?[0-9]+)?)$/.test(raw) && raw !== '.' && raw.length)
            return raw;

        if(value !== value)
            return '(0 / 0)';

        if(value === Infinity)
            return '1e999';

        if(value === Math.floor(value) && value < 1e21)
            return value <= MAX_SAFE ? String(value) : '0x' + value.toString(16);

        return String(value);
    }

    /*
     * Printer
     * Turns an ES3 tree into source text.
     *
     * Input:  source — the original program text (for comments and line numbers)
     *         options — { comments: bool }
     */
    function Printer(source /*:string*/, comments /*:Array*/) {
        this.source   = source;
        this.comments = comments || [];
        this.next     = 0;
        this.out      = [];
        this.line     = 1;
        this.indent   = 0;
        this.lineEmpty = true;
        this.lastChar = '';
        this.starts   = [0];

        for(var index = 0; index < source.length; ++index) {
            var code = source.charCodeAt(index);

            if(code === 13 && source.charCodeAt(index + 1) === 10)
                continue;

            if(isLineBreak(code))
                this.starts.push(index + 1);
        }
    }

    /*
     * Printer.prototype.lineOf
     * The source line of an offset.
     */
    Printer.prototype.lineOf = function(offset /*:number*/) /*:number*/ {
        var low  = 0
            , high = this.starts.length - 1
            , middle;

        while(low < high) {
            middle = (low + high + 1) >> 1;

            if(this.starts[middle] <= offset)
                low = middle;
            else
                high = middle - 1;
        }

        return low + 1;
    };

    /*
     * Printer.prototype.write
     * Appends text, keeping the current line count and last character. A space
     * is inserted where two tokens would otherwise merge (`a - -b`, `+ +x`, a
     * word followed by a word).
     */
    Printer.prototype.write = function(text /*:string*/) /*:void*/ {
        var first;

        if(!text.length)
            return;

        if(this.lineEmpty) {
            this.out.push(repeat('    ', this.indent));
            this.lineEmpty = false;
            this.lastChar  = ' ';
        }

        first = text.charAt(0);

        if((/[\w$]/.test(this.lastChar) && /[\w$]/.test(first)) || ((this.lastChar === '+' || this.lastChar === '-') && this.lastChar === first) || (this.lastChar === '/' && first === '/'))
            this.out.push(' ');

        this.out.push(text);
        this.lastChar = text.charAt(text.length - 1);

        for(var index = 0; index < text.length; ++index)
            if(text.charCodeAt(index) === 10)
                ++this.line;
    };

    /*
     * Printer.prototype.newline
     * Ends the current line.
     */
    Printer.prototype.newline = function() /*:void*/ {
        this.out.push('\n');
        ++this.line;
        this.lineEmpty = true;
        this.lastChar  = '';
    };

    /*
     * Printer.prototype.moveTo
     * Starts a new line, adding blank lines until the output reaches `line`. When
     * the output is already at or past it, a statement still starts on its own
     * new line unless `sameLine` is set (code a rule added beside a statement).
     */
    Printer.prototype.moveTo = function(line /*:?number*/, sameLine /*:boolean*/) /*:void*/ {
        if(line == null || sameLine) {
            if(!this.lineEmpty && line == null)
                this.write(' ');

            return;
        }

        if(!this.lineEmpty || this.line < line)
            this.newline();

        while(this.line < line)
            this.newline();
    };

    /*
     * Printer.prototype.flushComments
     * Prints every comment that starts before `offset` and has not been printed,
     * each on its own source line where possible. A comment starting with '@'
     * could run under JScript's conditional compilation, so it is changed: the
     * magic comments `//@ sourceURL=` and `//@ sourceMappingURL=` take the
     * `//#` form generators must emit (ECMA-426 §11.1, §11.1.2.1.1), whose
     * marker follows the `//` with no space; any other gets a space after the
     * `//` or `/*`.
     */
    Printer.prototype.flushComments = function(offset /*:number*/) /*:void*/ {
        var comment, text;

        comments: while(this.next < this.comments.length && this.comments[this.next].start < offset) {
            comment = this.comments[this.next++];

            if(comment.kind === 'hashbang')
                continue comments;

            this.moveTo(this.lineOf(comment.start), false);
            text = comment.text;

            if(/^@\s*source(Mapping)?URL=/.test(text))
                text = '#' + text.slice(1);
            else if(text.charAt(0) === '@')
                text = ' ' + text;

            if(comment.kind === 'block')
                this.write('/*' + text.replace(/\*\/$/, '') + '*/');
            else
                this.write('//' + text);

            if(comment.kind !== 'block')
                this.newline();
        }
    };

    /*
     * Printer.prototype.print
     * The whole program.
     */
    Printer.prototype.print = function(program /*:object*/) /*:string*/ {
        this.statements(program.body);
        this.flushComments(this.source.length + 1);

        return this.out.join('');
    };

    /*
     * Printer.prototype.statements
     * A statement list, each statement placed at its source line.
     */
    Printer.prototype.statements = function(list /*:Array*/) /*:void*/ {
        for(var index = 0; index < list.length; ++index)
            this.statement(list[index]);
    };

    /*
     * Printer.prototype.place
     * Moves to a statement's line and prints its leading comments.
     */
    Printer.prototype.place = function(node /*:object*/) /*:void*/ {
        if(node.start != null && !node.synthetic)
            this.flushComments(node.start);

        this.moveTo(node.synthetic || node.start == null ? null : this.lineOf(node.start), !!node.sameLine);
    };

    /*
     * Printer.prototype.body
     * A nested statement (if / loop body): a block stays on the same line as its
     * header; any other statement is indented on the next line.
     */
    Printer.prototype.body = function(node /*:object*/) /*:void*/ {
        if(node.type === 'BlockStatement') {
            this.write(' ');
            this.block(node);

            return;
        }

        ++this.indent;

        if(node.start != null && !node.synthetic && this.lineOf(node.start) <= this.line) {
            this.newline();
            node = this.withSameLine(node);
        }

        this.statement(node);
        --this.indent;
    };

    /*
     * Printer.prototype.withSameLine
     * A shallow copy of a statement marked to print where the output already is.
     */
    Printer.prototype.withSameLine = function(node /*:object*/) /*:object*/ {
        var copy = {};

        for(var key in node)
            if(own(node, key))
                copy[key] = node[key];

        copy.sameLine = true;

        return copy;
    };

    /*
     * Printer.prototype.block
     * `{ statements }`, the closing brace on the block's last source line.
     */
    Printer.prototype.block = function(node /*:object*/) /*:void*/ {
        this.write('{');
        ++this.indent;
        this.statements(node.body);

        if(node.end != null && !node.synthetic)
            this.flushComments(node.end - 1);

        --this.indent;

        if(node.body.length || (node.end != null && !node.synthetic && this.lineOf(node.end - 1) > this.line))
            this.moveTo(node.end != null && !node.synthetic ? this.lineOf(node.end - 1) : null, false);

        if(!node.body.length && this.lastChar === '{')
            this.out.push('');

        this.write('}');
    };

    /*
     * Printer.prototype.statement
     * One ES3 statement.
     */
    Printer.prototype.statement = function(node /*:object*/) /*:void*/ {
        var index;

        this.place(node);

        switch(node.type) {
            case 'ExpressionStatement': {
                this.expressionStatement(node.expression);
                this.write(';');
            } break;

            case 'VariableDeclaration': {
                this.variables(node, false);
                this.write(';');
            } break;

            case 'FunctionDeclaration': {
                this.functionNode(node);
            } break;

            case 'BlockStatement': {
                this.block(node)
            } break;

            case 'EmptyStatement': {
                this.write(';')
            } break;

            case 'DebuggerStatement': {
                this.write('debugger;')
            } break;

            case 'ReturnStatement': {
                this.write('return');

                if(node.argument != null) {
                    this.write(' ');
                    this.expression(node.argument, 0);
                }

                this.write(';');
            } break;

            case 'ThrowStatement': {
                this.write('throw ');
                this.expression(node.argument, 0);
                this.write(';');
            } break;

            case 'BreakStatement':
            case 'ContinueStatement': {
                this.write(node.type === 'BreakStatement' ? 'break' : 'continue');

                if(node.label != null)
                    this.write(' ' + node.label.name);

                this.write(';');
            } break;

            case 'LabeledStatement': {
                this.write(node.label.name + ':');
                this.write(' ');
                this.statement(this.withSameLine(node.body));
            } break;

            case 'IfStatement': {
                this.ifStatement(node)
            } break;

            case 'WhileStatement': {
                this.write('while(');
                this.expression(node.test, 0);
                this.write(')');
                this.body(node.body);
            } break;

            case 'DoWhileStatement': {
                this.write('do');
                this.body(node.body);

                if(node.body.type === 'BlockStatement')
                    this.write(' ');
                else
                    this.moveTo(null, false);

                this.write('while(');
                this.expression(node.test, 0);
                this.write(');');
            } break;

            case 'ForStatement': {
                this.write('for(');

                if(node.init != null) {
                    if(node.init.type === 'VariableDeclaration')
                        this.variables(node.init, true);
                    else
                        this.expression(node.init, 0, true);
                }

                this.write(';');

                if(node.test != null) {
                    this.write(' ');
                    this.expression(node.test, 0);
                }

                this.write(';');

                if(node.update != null) {
                    this.write(' ');
                    this.expression(node.update, 0);
                }

                this.write(')');
                this.body(node.body);
            } break;

            case 'ForInStatement': {
                this.write('for(');

                if(node.left.type === 'VariableDeclaration')
                    this.variables(node.left, true);
                else
                    this.expression(node.left, PRECEDENCE.UpdatePostfix, true);

                this.write(' in ');
                this.expression(node.right, 0);
                this.write(')');
                this.body(node.body);
            } break;

            case 'SwitchStatement': {
                this.write('switch(');
                this.expression(node.discriminant, 0);
                this.write(') {');
                ++this.indent;

                cases: for(index = 0; index < node.cases.length; ++index) {
                    var clause = node.cases[index];

                    this.place(clause);

                    if(clause.test != null) {
                        this.write('case ');
                        this.expression(clause.test, 0);
                        this.write(':');
                    } else {
                        this.write('default:');
                    }

                    ++this.indent;
                    this.statements(clause.consequent);
                    --this.indent;
                }

                --this.indent;
                this.moveTo(node.end != null && !node.synthetic ? this.lineOf(node.end - 1) : null, false);
                this.write('}');
            } break;

            case 'TryStatement': {
                this.write('try ');
                this.block(node.block);

                if(node.handler != null) {
                    this.write(' catch(' + node.handler.param.name + ') ');
                    this.block(node.handler.body);
                }

                if(node.finalizer != null) {
                    this.write(' finally ');
                    this.block(node.finalizer);
                }
            } break;

            case 'WithStatement': {
                this.write('with(');
                this.expression(node.object, 0);
                this.write(')');
                this.body(node.body);
            } break;

            default: {
                throw internalError("the printer received a non-ES3 statement: " + node.type);
            } break;
        } // :switch node.type
    };

    /*
     * Printer.prototype.ifStatement
     * if / else chains. A consequent that ends in an else-less `if` is wrapped in
     * braces when an `else` follows, so the `else` cannot attach to the inner `if`.
     */
    Printer.prototype.ifStatement = function(node /*:object*/) /*:void*/ {
        var consequent = node.consequent;

        this.write('if(');
        this.expression(node.test, 0);
        this.write(')');

        if(node.alternate != null && this.endsInOpenIf(consequent))
            consequent = { type: 'BlockStatement', body: [consequent], synthetic: true };

        this.body(consequent);

        if(node.alternate == null)
            return;

        if(consequent.type === 'BlockStatement')
            this.write(' ');
        else
            this.moveTo(null, false);

        this.write('else');

        if(node.alternate.type === 'IfStatement') {
            this.write(' ');
            this.statement(this.withSameLine(node.alternate));
        } else {
            this.body(node.alternate);
        }
    };

    /*
     * Printer.prototype.endsInOpenIf
     * Whether a statement ends with an `if` that has no `else` (dangling else).
     */
    Printer.prototype.endsInOpenIf = function(node /*:object*/) /*:boolean*/ {
        switch(node.type) {
            case 'IfStatement': {
                return node.alternate == null || this.endsInOpenIf(node.alternate)
            } break;

            case 'WhileStatement':
            case 'ForStatement':
            case 'ForInStatement':
            case 'WithStatement': {
                return this.endsInOpenIf(node.body)
            } break;

            case 'LabeledStatement': {
                return this.endsInOpenIf(node.body)
            } break;
        } // :switch node.type

        return false;
    };

    /*
     * Printer.prototype.variables
     * `var a = 1, b` (only `var` exists in ES3). In a for head, `in` inside an
     * initializer is parenthesized.
     */
    Printer.prototype.variables = function(node /*:object*/, inFor /*:boolean*/) /*:void*/ {
        if(node.kind !== 'var')
            throw internalError("the printer received a '" + node.kind + "' declaration");

        this.write('var ');

        for(var index = 0; index < node.declarations.length; ++index) {
            var declarator = node.declarations[index];

            if(index)
                this.write(', ');

            this.identifierNode(declarator.id);

            if(declarator.init != null) {
                this.write(' = ');
                this.expression(declarator.init, PRECEDENCE.AssignmentExpression, inFor);
            }
        }
    };

    /*
     * Printer.prototype.identifierNode
     * A binding or reference name, which lowering guarantees is ES3-safe.
     */
    Printer.prototype.identifierNode = function(node /*:object*/) /*:void*/ {
        if(node.type !== 'Identifier')
            throw internalError("the printer received a " + node.type + " where an identifier belongs");

        if(!isES3Name(node.name))
            throw internalError("the name '" + node.name + "' is not ES3-safe");

        this.write(node.name);
    };

    /*
     * Printer.prototype.functionNode
     * A function declaration or (anonymous) function expression.
     */
    Printer.prototype.functionNode = function(node /*:object*/) /*:void*/ {
        if(node.generator || node.async)
            throw internalError("the printer received a generator or async function");

        this.write('function');

        if(node.id != null) {
            this.write(' ');
            this.identifierNode(node.id);
        }

        this.write('(');

        for(var index = 0; index < node.params.length; ++index) {
            if(index)
                this.write(', ');

            this.identifierNode(node.params[index]);
        }

        this.write(') ');
        this.block(node.body);
    };

    /*
     * Printer.prototype.expressionStatement
     * An expression in statement position: one that would begin with `function`
     * or `{` is parenthesized, so it is not read as a declaration or block.
     */
    Printer.prototype.expressionStatement = function(node /*:object*/) /*:void*/ {
        var first = this.leftmost(node);

        if(first.type === 'FunctionExpression' || first.type === 'ObjectExpression') {
            this.write('(');
            this.expression(node, 0);
            this.write(')');

            return;
        }

        this.expression(node, 0);
    };

    /*
     * Printer.prototype.leftmost
     * The node whose text comes first when `node` is printed without parentheses.
     */
    Printer.prototype.leftmost = function(node /*:object*/) /*:object*/ {
        left: while(true) {
            switch(node.type) {
                case 'SequenceExpression': {
                    node = node.expressions[0]
                } break;

                case 'AssignmentExpression':
                case 'BinaryExpression':
                case 'LogicalExpression': {
                    node = node.left
                } break;

                case 'ConditionalExpression': {
                    node = node.test
                } break;

                case 'CallExpression': {
                    node = node.callee
                } break;

                case 'MemberExpression': {
                    node = node.object
                } break;

                case 'UpdateExpression': {
                    if(node.prefix)
                        return node;

                    node = node.argument;
                } break;

                default: {
                    return node
                } break;
            } // :left | switch node.type
        }
    };

    /*
     * Printer.prototype.precedenceOf
     * How tightly an expression binds when printed without parentheses.
     */
    Printer.prototype.precedenceOf = function(node /*:object*/) /*:number*/ {
        switch(node.type) {
            case 'SequenceExpression':
            case 'AssignmentExpression':
            case 'ConditionalExpression':
            case 'UnaryExpression':
            case 'NewExpression':
            case 'CallExpression':
            case 'MemberExpression': {
                return PRECEDENCE[node.type]
            } break;

            case 'BinaryExpression':
            case 'LogicalExpression': {
                return PRECEDENCE[node.operator]
            } break;

            case 'UpdateExpression': {
                return node.prefix ? PRECEDENCE.UpdatePrefix : PRECEDENCE.UpdatePostfix
            } break;
        } // :switch node.type

        return PRECEDENCE.primary;
    };

    /*
     * Printer.prototype.expression
     * Prints `node`, parenthesized when it binds less tightly than `minimum`.
     * `noIn` parenthesizes any `in` operator (for-statement heads).
     */
    Printer.prototype.expression = function(node /*:object*/, minimum /*:number*/, noIn /*:?boolean*/) /*:void*/ {
        var wrap = this.precedenceOf(node) < minimum || (noIn && node.type === 'BinaryExpression' && node.operator === 'in');

        if(wrap) {
            this.write('(');
            this.expressionBody(node, false);
            this.write(')');

            return;
        }

        this.expressionBody(node, !!noIn);
    };

    /*
     * Printer.prototype.expressionBody
     * One ES3 expression, its operands printed with the precedence they need.
     */
    Printer.prototype.expressionBody = function(node /*:object*/, noIn /*:boolean*/) /*:void*/ {
        var precedence = this.precedenceOf(node)
            , index;

        switch(node.type) {
            case 'Identifier': {
                this.identifierNode(node)
            } break;

            case 'ThisExpression': {
                this.write('this')
            } break;

            case 'NullLiteral': {
                this.write('null')
            } break;

            case 'BooleanLiteral': {
                this.write(node.value ? 'true' : 'false')
            } break;

            case 'NumericLiteral': {
                this.write(numberText(node))
            } break;

            case 'StringLiteral': {
                this.write(quoteString(node.value, !node.rawString && node.raw != null && node.raw.charAt(0) === "'" ? "'" : '"'))
            } break;

            case 'RegExpLiteral': {
                this.write('/' + node.pattern + '/' + node.flags)
            } break;

            case 'ArrayExpression': {
                this.write('[');

                elements: for(index = 0; index < node.elements.length; ++index) {
                    if(index)
                        this.write(', ');

                    if(node.elements[index] == null) {
                        // A hole; a final hole needs an explicit comma pair, which
                        // lowering avoids by never producing one (GRAMMAR.md §10).
                        if(index === node.elements.length - 1)
                            throw internalError("the printer received a trailing array hole");

                        continue elements;
                    }

                    this.expression(node.elements[index], PRECEDENCE.AssignmentExpression);
                }

                this.write(']');
            } break;

            case 'ObjectExpression': {
                if(!node.properties.length) {
                    this.write('{}');

                    break;
                }

                this.write('{ ');

                for(index = 0; index < node.properties.length; ++index) {
                    var property = node.properties[index];

                    if(property.type !== 'ObjectProperty' || property.computed || property.shorthand)
                        throw internalError("the printer received a non-ES3 object property");

                    if(index)
                        this.write(', ');

                    this.propertyKey(property.key);
                    this.write(': ');
                    this.expression(property.value, PRECEDENCE.AssignmentExpression);
                }

                this.write(' }');
            } break;

            case 'FunctionExpression': {
                if(node.id != null)
                    throw internalError("the printer received a named function expression (a JScript hazard)");

                this.functionNode(node);
            } break;

            case 'SequenceExpression': {
                for(index = 0; index < node.expressions.length; ++index) {
                    if(index)
                        this.write(', ');

                    this.expression(node.expressions[index], PRECEDENCE.AssignmentExpression, noIn);
                }
            } break;

            case 'AssignmentExpression': {
                if(!own(wordSet('= += -= *= /= %= <<= >>= >>>= &= |= ^='), node.operator))
                    throw internalError("the printer received the operator " + node.operator);

                this.expression(node.left, PRECEDENCE.UpdatePostfix);
                this.write(' ' + node.operator + ' ');
                this.expression(node.right, PRECEDENCE.AssignmentExpression, noIn);
            } break;

            case 'ConditionalExpression': {
                this.expression(node.test, PRECEDENCE['||'], noIn);
                this.write(' ? ');
                this.expression(node.consequent, PRECEDENCE.AssignmentExpression);
                this.write(' : ');
                this.expression(node.alternate, PRECEDENCE.AssignmentExpression, noIn);
            } break;

            case 'LogicalExpression':
            case 'BinaryExpression': {
                if(!own(PRECEDENCE, node.operator) || node.operator === '??' || node.operator === '**' || node.operator === '|>')
                    throw internalError("the printer received the operator " + node.operator);

                this.expression(node.left, precedence, noIn);
                this.write(' ' + node.operator + ' ');
                this.expression(node.right, precedence + 1, noIn);
            } break;

            case 'UnaryExpression': {
                this.write(node.operator);

                if(/^[a-z]/.test(node.operator))
                    this.write(' ');

                this.expression(node.argument, PRECEDENCE.UnaryExpression);
            } break;

            case 'UpdateExpression': {
                if(node.prefix) {
                    this.write(node.operator);
                    this.expression(node.argument, PRECEDENCE.UnaryExpression);
                } else {
                    this.expression(node.argument, PRECEDENCE.NewExpression);
                    this.write(node.operator);
                }
            } break;

            case 'CallExpression': {
                this.expression(node.callee, PRECEDENCE.CallExpression);
                this.argumentList(node.arguments);
            } break;

            case 'NewExpression': {
                this.write('new ');

                // A call inside the callee would take `new`'s arguments, so it is wrapped.
                if(this.containsCall(node.callee)) {
                    this.write('(');
                    this.expression(node.callee, 0);
                    this.write(')');
                } else {
                    this.expression(node.callee, PRECEDENCE.MemberExpression);
                }

                this.argumentList(node.arguments);
            } break;

            case 'MemberExpression': {
                if(node.object.type === 'NumericLiteral') {
                    this.write('(');
                    this.expression(node.object, 0);
                    this.write(')');
                } else {
                    this.expression(node.object, PRECEDENCE.CallExpression);
                }

                if(node.computed) {
                    this.write('[');
                    this.expression(node.property, 0);
                    this.write(']');
                } else if(isES3Name(node.property.name)) {
                    this.write('.' + node.property.name);
                } else {
                    this.write('[' + quoteString(node.property.name, '"') + ']');
                }
            } break;

            default: {
                throw internalError("the printer received a non-ES3 expression: " + node.type);
            } break;
        } // :switch node.type
    };

    /*
     * Printer.prototype.argumentList
     * `(a, b)`; spread never reaches the printer.
     */
    Printer.prototype.argumentList = function(list /*:Array*/) /*:void*/ {
        this.write('(');

        for(var index = 0; index < list.length; ++index) {
            if(index)
                this.write(', ');

            this.expression(list[index], PRECEDENCE.AssignmentExpression);
        }

        this.write(')');
    };

    /*
     * Printer.prototype.containsCall
     * Whether a `new` callee has a call at the head of its member chain.
     */
    Printer.prototype.containsCall = function(node /*:object*/) /*:boolean*/ {
        while(node.type === 'MemberExpression')
            node = node.object;

        return node.type === 'CallExpression';
    };

    /*
     * Printer.prototype.propertyKey
     * An object-literal key: a name when it is ES3-safe, otherwise a string.
     */
    Printer.prototype.propertyKey = function(key /*:object*/) /*:void*/ {
        if(key.type === 'Identifier' && isES3Name(key.name)) {
            this.write(key.name);
        } else if(key.type === 'Identifier') {
            this.write(quoteString(key.name, '"'));
        } else if(key.type === 'StringLiteral') {
            this.write(quoteString(key.value, '"'));
        } else if(key.type === 'NumericLiteral') {
            this.write(numberText(key));
        } else {
            throw internalError("the printer received a " + key.type + " property key");
        }
    };

    /*
     * printProgram
     * Prints an ES3 program tree.
     */
    function printProgram(program /*:object*/, source /*:string*/) /*:string*/ {
        return new Printer(source, program.comments).print(program);
    }

    // :sections-end

    // ================================================================
    // 8. Interpreter
    // ================================================================
    // baseline.eval runs the ESX tree directly, without lowering (CONTRACT.md §2,
    // T1): an independent implementation of the same semantics, so compiled code
    // can be checked against it. Each function activation runs on its own
    // explicit-stack Machine, so a generator or async body can suspend at
    // `yield` / `await` and resume later; calls between functions use the host
    // stack. Objects, property access and built-ins are the runtime's (section 9),
    // shared with compiled code.

    // ---- 8a. Environments and completions ----

    /*
     * Env
     * An environment record (§9.1): name → value, with runtime.UNINIT marking a
     * lexical binding in its TDZ. `consts` holds the immutable names: true is a
     * TypeError on every write, 'sloppy' only in strict code (a named function
     * expression's own name, §15.2.5). A function environment also holds the
     * `this` binding and what `super` and new.target need (§9.1.1.3); an object
     * environment (`with`, §9.1.1.2) resolves names on `object`.
     */
    function Env(parent /*:?Env*/) {
        this.parent       = parent;
        this.values       = {};
        this.consts       = {};
        this.strict       = parent != null && parent.strict;
        this.object       = null;
        this.hasThis      = false;
        this.isVarScope   = false;
        this.privateNames = null;
        this.disposables  = null;
        this.owner        = null;
        this.mapped       = null;
        this.isCatch      = false;
        this.lexical      = null;
    }

    Env.prototype.declare = function(name /*:string*/, value /*:any*/, immutable /*:any*/) /*:void*/ {
        this.values['$' + name] = value;

        if(immutable)
            this.consts['$' + name] = immutable;
    };

    /*
     * Env.prototype.find
     * The environment that holds `name`, searching outward (§9.4.2
     * ResolveBinding), or null when only the global object can have it.
     */
    Env.prototype.find = function(name /*:string*/) /*:?Env*/ {
        var key = '$' + name;

        for(var env = this; env != null; env = env.parent) {
            if(env.object != null) {
                if(withHas(env.object, name))
                    return env;
            } else if(own(env.values, key)) {
                return env;
            }
        }

        return null;
    };

    /*
     * withHas
     * HasBinding of an object environment (§9.1.1.2.1).
     */
    function withHas(object /*:any*/, name /*:string*/) /*:boolean*/ {
        if(!(object instanceof Object))
            return typeof object === 'string' ? (name === 'length' || /^(0|[1-9][0-9]*)$/.test(name) && +name < object.length || name in String.prototype) : name in object;

        return name in object;
    }

    /*
     * Env.prototype.lookup / assign / initialize
     * GetBindingValue, SetMutableBinding and InitializeBinding (§9.1.1.1); an
     * unresolved name falls back to the global object (§9.1.1.4), and a write to
     * a mapped parameter updates the arguments object (§10.4.4.7).
     */
    Env.prototype.lookup = function(name /*:string*/) /*:any*/ {
        var env = this.find(name)
            , value;

        if(env == null) {
            if(!(name in global))
                throw new ReferenceError(name + " is not defined");

            return global[name];
        }

        if(env.object != null)
            return layerGet(env.object, name);

        value = env.values['$' + name];

        if(value === runtime.UNINIT)
            runtime.tdz(name);

        if(value instanceof ImportBinding)
            return value.read();

        return value;
    };

    Env.prototype.assign = function(name /*:string*/, value /*:any*/, strict /*:boolean*/) /*:any*/ {
        var env = this.find(name)
            , key = '$' + name
            , mode;

        if(env == null) {
            if(strict && !(name in global))
                throw new ReferenceError(name + " is not defined");

            global[name] = value;

            return value;
        }

        if(env.object != null)
            return putValue(env.object, name, value, strict);

        if(env.values[key] === runtime.UNINIT)
            runtime.tdz(name);

        mode = env.consts[key];

        if(mode) {
            if(mode === true || strict)
                runtime.constWrite(name);

            return value;
        }

        if(env.values[key] instanceof ImportBinding)
            runtime.constWrite(name);

        env.values[key] = value;

        if(env.mapped != null && own(env.mapped.indices, key))
            env.mapped.object[env.mapped.indices[key]] = value;

        return value;
    };

    Env.prototype.initialize = function(name /*:string*/, value /*:any*/) /*:void*/ {
        var env = this.find(name);

        if(env == null || env.object != null)
            throw internalError("initializing an undeclared name " + name);

        env.values['$' + name] = value;
    };

    /*
     * thisEnvOf / thisValue
     * GetThisEnvironment (§9.4.3) — arrows have none of their own — and
     * ResolveThisBinding, a ReferenceError before a derived constructor's super().
     */
    function thisEnvOf(env /*:Env*/) /*:Env*/ {
        while(!env.hasThis)
            env = env.parent;

        return env;
    }

    function thisValue(env /*:Env*/) /*:any*/ {
        var value = thisEnvOf(env).thisValue;

        if(value === runtime.UNINIT)
            runtime.thisTDZ();

        return value;
    }

    /*
     * varEnvOf
     * The environment `var` declarations land in: the nearest function, static
     * block or program environment.
     */
    function varEnvOf(env /*:Env*/) /*:Env*/ {
        while(!env.isVarScope)
            env = env.parent;

        return env;
    }

    /*
     * privateNameOf
     * The PrivateName `#name` refers to, from the innermost class declaring it
     * (§9.2 PrivateEnvironment Records).
     */
    function privateNameOf(env /*:Env*/, name /*:string*/) /*:PrivateName*/ {
        for(var scope = env; scope != null; scope = scope.parent)
            if(scope.privateNames != null && own(scope.privateNames, '$' + name))
                return scope.privateNames['$' + name];

        throw internalError("undeclared private name #" + name);
    }

    /*
     * ImportBinding
     * An imported name: an indirect binding that reads the exporting module's
     * namespace each time (§16.2.1.6.2, CreateImportBinding).
     */
    function ImportBinding(namespace /*:object*/, name /*:string*/) {
        this.namespace = namespace;
        this.name      = name;
    }

    ImportBinding.prototype.read = function() /*:any*/ {
        return layerGet(this.namespace, this.name);
    };

    /*
     * Completion
     * A statement's completion record (§6.2.4): normal, return, break, continue
     * (with a label), or throw. EMPTY is the spec's ~empty~ value.
     */
    function Completion(type /*:string*/, value /*:any*/, label /*:?string*/) {
        this.type  = type;
        this.value = value;
        this.label = label;
    }

    var EMPTY  = { toString: function() { return '[baseline empty]'; } }
        , NORMAL = new Completion('normal', EMPTY, null);

    /*
     * updateEmpty
     * UpdateEmpty (§6.2.4.4): a completion with an empty value takes `value`.
     */
    function updateEmpty(completion /*:Completion*/, value /*:any*/) /*:Completion*/ {
        return completion.value === EMPTY ? new Completion(completion.type, value, completion.label) : completion;
    }

    // Markers: the base of a `super` member, and an optional chain that
    // short-circuited inside a longer chain (§13.3.9.1).
    var SUPER        = { toString: function() { return '[baseline super]'; } }
        , CHAIN_BROKEN = { toString: function() { return '[baseline chain]'; } };

    // ---- 8b. The machine ----

    /*
     * Machine
     * Runs one activation: the body of a script, module, function, field
     * initializer or static block. `run` returns a Completion, or a suspension
     * { suspend: 'start' | 'yield' | 'await', value, raw } when the body is a
     * coroutine; `resume` continues it.
     *
     * Frames are { node, env, state, step, handler }. A frame's step function is
     * `step`, or the step table's entry for its node type; it pushes child frames
     * and reads their results from `value` (an expression's) or `completion` (a
     * statement's). A throw — a host exception, or a coroutine resumed with
     * throw() / return() — becomes `pending`, and frames are popped until one
     * with a `handler` takes it (try, loops that close iterators, patterns,
     * scopes that dispose resources).
     */
    function Machine(interpreter /*:Interpreter*/, coroutine /*:?string*/) {
        this.interpreter = interpreter;
        this.coroutine   = coroutine;
        this.stack       = [];
        this.value       = void null;
        this.completion  = NORMAL;
        this.pending     = null;
        this.receiver    = void null;
        this.receiverKey = null;
    }

    /*
     * Machine.prototype.push / pushStep / yieldValue / complete
     * Start evaluating a node (with an explicit step function); finish the top
     * frame with a value or a completion.
     */
    Machine.prototype.push = function(node /*:object*/, env /*:Env*/) /*:object*/ {
        var frame = { node: node, env: env, state: 0, step: null, handler: null };

        this.stack.push(frame);

        return frame;
    };

    Machine.prototype.pushStep = function(step /*:function*/, node /*:object*/, env /*:Env*/) /*:object*/ {
        var frame = this.push(node, env);

        frame.step = step;

        return frame;
    };

    Machine.prototype.yieldValue = function(value /*:any*/) /*:void*/ {
        this.stack.pop();
        this.value = value;
    };

    Machine.prototype.complete = function(completion /*:Completion*/) /*:void*/ {
        this.stack.pop();
        this.completion = completion;
    };

    /*
     * Machine.prototype.run
     * The evaluation loop. A host exception becomes a pending throw completion
     * that unwinds frames to the nearest handler (§14.15.3).
     */
    Machine.prototype.run = function() /*:object*/ {
        var steps = this.interpreter.steps
            , frame, step, suspension, pending;

        loop: while(this.stack.length) {
            frame = this.stack[this.stack.length - 1];

            if(this.pending != null) {
                if(frame.handler == null) {
                    this.stack.pop();

                    continue loop;
                }

                step = frame.handler;
            } else {
                step = frame.step != null ? frame.step : steps[frame.node.type];

                if(step == null)
                    throw internalError("the interpreter has no step for " + frame.node.type);
            }

            try {
                suspension = step.call(this.interpreter, this, frame);
            } catch(error) {
                this.pending = new Completion('throw', error, null);

                continue loop;
            }

            if(suspension != null)
                return suspension;
        } // :loop

        if(this.pending != null) {
            pending = this.pending;
            this.pending = null;

            return pending;
        }

        return this.completion;
    };

    /*
     * Machine.prototype.resume
     * Continues a suspended coroutine with the value sent in, or with a throw or
     * return completion that unwinds from the suspension point.
     */
    Machine.prototype.resume = function(kind /*:string*/, value /*:any*/) /*:object*/ {
        if(kind === 'throw')
            this.pending = new Completion('throw', value, null);
        else if(kind === 'return')
            this.pending = new Completion('return', value, null);
        else
            this.value = value;

        return this.run();
    };

    /*
     * MachineCoroutine
     * A suspended interpreter activation as the runtime's generator and async
     * drivers see it (section 9, CompiledCoroutine is the compiled one):
     * resume(kind, value) runs to the next suspension and reports { kind, value,
     * raw }, or throws what escaped the body. `raw` marks a yield whose value is
     * an iterator result to pass on as it is (yield*, §15.5.5), and a return
     * whose value was already awaited (§15.6.2 for async generators).
     */
    function MachineCoroutine(machine /*:Machine*/) {
        this.machine = machine;
    }

    MachineCoroutine.prototype.resume = function(kind /*:?string*/, value /*:any*/) /*:object*/ {
        var outcome = kind == null ? this.machine.run() : this.machine.resume(kind, value);

        if(outcome instanceof Completion) {
            if(outcome.type === 'throw')
                throw outcome.value;

            return { kind: 'return', value: outcome.type === 'return' ? outcome.value : void null, raw: true };
        }

        return { kind: outcome.suspend, value: outcome.value, raw: outcome.raw === true };
    };

    // ---- 8c. The interpreter ----

    /*
     * Interpreter
     * The step table and the program-wide state of one baseline.eval run.
     * `flags` are the merged directive and option flags; `module` is the module
     * record when the program is a Module.
     */
    function Interpreter(program /*:object*/, source /*:string*/, flags /*:object*/, module /*:?object*/) {
        this.program = program;
        this.source  = source;
        this.flags   = flags;
        this.module  = module;
        this.steps   = INTERPRETER_STEPS;
    }

    // The step functions, by node type. Statement steps finish with
    // machine.complete(completion); expression steps with machine.yieldValue(value).
    var INTERPRETER_STEPS = {};

    var realm = null
        , RESTRICTED_GLOBALS = wordSet('undefined NaN Infinity');

    /*
     * realmEnv
     * The declarative part of the realm's global environment (§9.1.1.4), shared
     * by every Script baseline.eval runs: their top-level let, const and class
     * bindings. Their var and function names are global object properties;
     * `varNames` records which ones a Script declared ([[VarNames]]).
     */
    function realmEnv() /*:Env*/ {
        if(realm == null) {
            realm = new Env(null);
            realm.hasThis   = true;
            realm.thisValue = global;
            realm.varNames  = {};
        }

        return realm;
    }

    /*
     * Interpreter.prototype.describe
     * The source text of a node, shortened, for error messages.
     */
    Interpreter.prototype.describe = function(node /*:?object*/) /*:string*/ {
        var text = node == null ? 'expression' : this.source.slice(node.start, node.end);

        return text.length > 40 ? text.slice(0, 37) + '...' : text;
    };

    /*
     * evaluateNamed
     * evaluate, for an initializer stored under `name` (a binding name or a
     * property key): an anonymous function or class gets that name (§8.4
     * NamedEvaluation).
     */
    function evaluateNamed(machine /*:Machine*/, node /*:object*/, env /*:Env*/, name /*:any*/) /*:boolean*/ {
        if(!isAnonymousFunction(node))
            return evaluate(machine, node, env);

        machine.push(node, env).name = name;

        return false;
    }

    /*
     * evaluate
     * Starts evaluating an expression. A name, literal or `this` is evaluated at
     * once (machine.value is set and the result is true); anything else is pushed
     * as a frame whose value arrives later (false).
     */
    function evaluate(machine /*:Machine*/, node /*:object*/, env /*:Env*/) /*:boolean*/ {
        switch(node.type) {
            case 'Identifier': {
                machine.value = env.lookup(node.name)
            } break;

            case 'StringLiteral':
            case 'NumericLiteral':
            case 'BooleanLiteral': {
                machine.value = node.value
            } break;

            case 'NullLiteral': {
                machine.value = null
            } break;

            case 'ThisExpression': {
                machine.value = thisValue(env)
            } break;

            default: {
                machine.push(node, env);

                return false;
            } break;
        } // :switch node.type

        return true;
    }

    // ---- 8d. Properties ----

    var MAPPED = '\x01bl\x01mapped';

    /*
     * getV
     * GetValue of a property reference (§6.2.5.5): through the property layer,
     * with a string's indices readable; null and undefined bases throw.
     */
    function getV(base /*:any*/, key /*:string*/) /*:any*/ {
        if(base == null)
            throw new TypeError("Cannot read properties of " + base + " (reading '" + key + "')");

        // An engine RegExp's flags and source (R-PROP-4, runtime.regexField).
        if(own(REGEX_FIELDS, key))
            return runtime.regexField(base, key);

        return layerGet(base, key);
    }

    /*
     * putValue
     * PutValue of a property reference (§6.2.5.6, §10.1.9 [[Set]]): an accessor's
     * setter takes the write; otherwise the property is set natively. A primitive
     * base has no own properties to set, so only an inherited setter can take the
     * write, and strict code throws (§10.1.9.2 step 2.b). Writing a mapped
     * arguments index updates its parameter (§10.4.4.2).
     */
    function putValue(object /*:any*/, key /*:string*/, value /*:any*/, strict /*:boolean*/) /*:any*/ {
        var existing, map;

        if(object == null)
            throw new TypeError("Cannot set properties of " + object + " (setting '" + key + "')");

        if(object instanceof Object) {
            existing = object[key];

            if(existing instanceof Accessor)
                return existing.write(object, value, strict);

            object[key] = value;

            if(object instanceof ArgumentsObject && own(object, MAPPED)) {
                map = object[MAPPED];

                if(own(map.names, '$' + key))
                    map.env.values['$' + map.names['$' + key]] = value;
            }

            return value;
        }

        if(typeof object === 'string' || typeof object === 'number' || typeof object === 'boolean') {
            existing = layerGet(object, key);

            if(existing instanceof Accessor)
                return existing.write(object, value, strict);

            if(strict)
                throw new TypeError("Cannot create property '" + key + "' on " + typeof object + " '" + object + "'");

            return value;
        }

        // A host object (COM): set natively.
        object[key] = value;

        return value;
    }

    /*
     * deleteProperty
     * The delete operator on a property reference (§13.5.1.2): a property that
     * cannot be deleted is a TypeError in strict code. Deleting also clears the
     * key's non-enumerable flag, so a property added later is enumerable.
     */
    function deleteProperty(object /*:any*/, key /*:string*/, strict /*:boolean*/) /*:boolean*/ {
        var deleted;

        if(object == null)
            throw new TypeError("Cannot convert undefined or null to object");

        if(!(object instanceof Object) && typeof object !== 'function') {
            if(typeof object === 'string' && (key === 'length' || /^(0|[1-9][0-9]*)$/.test(key) && +key < object.length))
                deleted = false;
            else if(typeof object === 'object')
                deleted = delete object[key];
            else
                deleted = true;
        } else {
            deleted = delete object[key];

            if(deleted && own(object, HIDDEN + key))
                delete object[HIDDEN + key];
        }

        if(!deleted && strict)
            throw new TypeError("Cannot delete property '" + key + "' of " + object);

        return deleted;
    }

    /*
     * Interpreter.prototype.getMember / putMember
     * Reads and writes a member reference evaluated by memberReference: a
     * `super` member, a private name, or an ordinary property.
     */
    Interpreter.prototype.getMember = function(env /*:Env*/, object /*:any*/, key /*:any*/) /*:any*/ {
        if(object === SUPER)
            return runtime.superGet(superParent(env), runtime.toKey(key), thisValue(env));

        if(key instanceof PrivateName)
            return runtime.privGet(object, key);

        return getV(object, typeof key === 'string' ? key : runtime.toKey(key));
    };

    Interpreter.prototype.putMember = function(env /*:Env*/, object /*:any*/, key /*:any*/, value /*:any*/) /*:any*/ {
        if(object === SUPER)
            return runtime.superSet(superParent(env), runtime.toKey(key), value, thisValue(env), true);

        if(key instanceof PrivateName)
            return runtime.privSet(object, key, value);

        return putValue(object, typeof key === 'string' ? key : runtime.toKey(key), value, env.strict);
    };

    /*
     * superParent
     * Where `super.x` looks: the prototype of the running method's home object
     * (§10.2.8 [[HomeObject]], §13.3.7.3 MakeSuperPropertyReference). ES3 cannot
     * change a prototype, so the parent is recorded when the home is made.
     */
    function superParent(env /*:Env*/) /*:any*/ {
        var home = thisEnvOf(env).home;

        if(home == null)
            throw internalError("super outside a method");

        return home.parent;
    }

    /*
     * memberReference
     * Evaluates a member expression's object and then its key into frame.object
     * and frame.key (§13.3.2.1), resuming where it left off; true once both are
     * there. A `super` base is SUPER (after checking `this` is bound, §13.3.7.1);
     * a private key is its PrivateName; a computed key is the raw value, made a
     * property key where it is used (§6.2.5.5 step 3).
     */
    function memberReference(machine /*:Machine*/, frame /*:object*/, node /*:object*/) /*:boolean*/ {
        var state = frame.refState || 0;

        if(state === 3)
            return true;

        if(state === 0) {
            frame.refState = 1;

            if(node.object.type === 'Super') {
                thisValue(frame.env);
                machine.value = SUPER;
            } else if(!evaluate(machine, node.object, frame.env)) {
                return false;
            }

            state = 1;
        }

        if(state === 1) {
            frame.object   = machine.value;
            frame.refState = 2;

            if(node.property.type === 'PrivateName')
                machine.value = privateNameOf(frame.env, node.property.id.name);
            else if(!node.computed)
                machine.value = node.property.name;
            else if(!evaluate(machine, node.property, frame.env))
                return false;
        }

        frame.key      = machine.value;
        frame.refState = 3;

        return true;
    }

    /*
     * isHost
     * A host (COM) object, or the WSH global object: not an instance of Object.
     * Its methods can only be called directly (com-guard.js).
     */
    function isHost(value /*:any*/) /*:boolean*/ {
        return value !== null && typeof value === 'object' && !(value instanceof Object);
    }

    /*
     * propertyKey
     * The key of a non-computed property name (§13.2.5.4 PropertyName).
     */
    function propertyKey(key /*:object*/) /*:string*/ {
        switch(key.type) {
            case 'Identifier': {
                return key.name
            } break;

            case 'StringLiteral': {
                return key.value
            } break;

            case 'NumericLiteral': {
                return numberKey(key.value)
            } break;

            case 'BigIntLiteral': {
                return key.value
            } break;
        } // :switch key.type

        throw internalError("unexpected property key " + key.type);
    }

    // ---- 8e. Calls and functions ----

    var CODE = '\x01bl\x01code';

    /*
     * FunctionCode
     * What an interpreted function object carries (§10.2 ECMAScript function
     * objects): its node, closure environment, kind ('normal', 'arrow',
     * 'method', 'getter', 'setter', 'constructor'), coroutine kind ('generator',
     * 'async', 'async-generator' or null), and for methods the home object
     * { object, parent }. Class constructors add `fields` (the instance
     * elements) and `parentClass`.
     */
    function FunctionCode(interpreter /*:Interpreter*/, node /*:?object*/, env /*:Env*/, kind /*:string*/, coroutine /*:?string*/, home /*:?object*/) {
        this.interpreter      = interpreter;
        this.node             = node;
        this.env              = env;
        this.kind             = kind;
        this.coroutine        = coroutine;
        this.home             = home;
        this.strict           = node == null || node.scope.strict;
        this.classConstructor = false;
        this.derived          = false;
        this.fields           = null;
        this.parentClass      = null;
        this.name             = '';
    }

    /*
     * expectedArgumentCount
     * ExpectedArgumentCount (§15.1.5): the parameters before the first default or
     * rest — a function's `length`.
     */
    function expectedArgumentCount(params /*:Array*/) /*:number*/ {
        for(var index = 0; index < params.length; ++index)
            if(params[index].type === 'AssignmentPattern' || params[index].type === 'RestElement')
                return index;

        return params.length;
    }

    /*
     * Interpreter.prototype.makeFunction
     * OrdinaryFunctionCreate (§10.2.3): a real JScript function, so native code
     * can call it, that re-enters the interpreter. Its `length` is set from the
     * parameter list, and its FunctionCode is kept hidden on it. Generators get a
     * prototype inheriting the generator prototype (§15.5.3); arrows, methods
     * and coroutines are not constructors.
     */
    Interpreter.prototype.makeFunction = function(node /*:object*/, env /*:Env*/, kind /*:string*/, home /*:?object*/, name /*:any*/) /*:function*/ {
        var interpreter = this
            , coroutine   = node.generator ? (node.async ? 'async-generator' : 'generator') : (node.async ? 'async' : null)
            , code        = new FunctionCode(this, node, env, kind, coroutine, home)
            , fn;

        fn = makeArity(expectedArgumentCount(node.params), function() {
            return interpreter.callFromHost(fn, this, arguments);
        });

        fn[CODE] = code;
        hide(fn, CODE);

        // SetFunctionName (§10.2.9): its own name, else the key or binding it is
        // created for, else "".
        runtime.named(fn, node.id != null ? node.id.name : name, kind === 'getter' ? 'get' : kind === 'setter' ? 'set' : null);

        if(coroutine === 'generator')
            fn.prototype = runtime.withPrototype({}, GeneratorPrototype);
        else if(coroutine === 'async-generator')
            fn.prototype = runtime.withPrototype({}, AsyncGeneratorPrototype);

        if((kind !== 'normal' && kind !== 'constructor') || coroutine != null)
            fn[NOT_CONSTRUCTOR] = true;

        return fn;
    };

    /*
     * Interpreter.prototype.callFromHost
     * An interpreted function called by native code: `this` comes as JScript
     * passes it (the global object for none, which strict code reads as
     * undefined, R-STRICT-1), and a call through `new` is recognized by its fresh
     * instance, as runtime.newTarget does.
     */
    Interpreter.prototype.callFromHost = function(fn /*:function*/, self /*:any*/, args /*:object*/) /*:any*/ {
        var code      = fn[CODE]
            , list      = []
            , newTarget = void null;

        for(var index = 0; index < args.length; ++index)
            list.push(args[index]);

        if((code.kind === 'normal' || code.kind === 'constructor') && code.coroutine == null && self instanceof Object && fn.prototype instanceof Object && self instanceof fn && self !== fn.prototype)
            newTarget = typeof self.constructor === 'function' ? self.constructor : fn;

        if(newTarget === void null && code.strict && self === global)
            self = void null;

        return code.interpreter.invoke(code, fn, self, list, newTarget);
    };

    var functionCall = Function.prototype.call;

    /*
     * Interpreter.prototype.call
     * Call(F, V, args) (§7.3.14). An interpreted function is invoked directly, so
     * `this` reaches it unconverted; so is one reached through .call / .apply.
     */
    Interpreter.prototype.call = function(fn /*:any*/, self /*:any*/, args /*:Array*/, callee /*:?object*/) /*:any*/ {
        var code;

        if(typeof fn !== 'function')
            throw new TypeError(this.describe(callee) + " is not a function");

        if(own(fn, CODE)) {
            code = fn[CODE];

            return code.interpreter.invoke(code, fn, self, args, void null);
        }

        if((fn === functionCall || fn === functionApply) && typeof self === 'function' && own(self, CODE)) {
            code = self[CODE];

            return code.interpreter.invoke(code, self, args[0], fn === functionCall ? args.slice(1) : listFromArrayLike(args[1]), void null);
        }

        // An indirect eval: JScript's own would run in this function's scope.
        if(fn === nativeEval)
            return this.indirectEval(args[0]);

        // Function(…) makes an interpreted function, reached directly or through
        // .call / .apply.
        if(fn === FunctionFunction)
            return this.dynamicFunction(args);

        if((fn === functionCall || fn === functionApply) && self === FunctionFunction)
            return this.dynamicFunction(fn === functionCall ? args.slice(1) : listFromArrayLike(args[1]));

        return functionApply.call(fn, self, args);
    };

    /*
     * listFromArrayLike
     * CreateListFromArrayLike (§7.3.18), for Function.prototype.apply.
     */
    function listFromArrayLike(value /*:any*/) /*:Array*/ {
        var list = []
            , length;

        if(value == null)
            return list;

        if(!(value instanceof Object) && typeof value !== 'function')
            throw new TypeError("CreateListFromArrayLike called on non-object");

        length = toLength(layerGet(value, 'length'));

        for(var index = 0; index < length; ++index)
            list.push(layerGet(value, String(index)));

        return list;
    }

    /*
     * Interpreter.prototype.construct
     * Construct(F, args, newTarget) (§7.3.15). An interpreted base constructor
     * gets a new instance of newTarget.prototype (§10.1.13
     * OrdinaryCreateFromConstructor); a derived one creates it through super().
     * Native constructors are called with `new`.
     */
    Interpreter.prototype.construct = function(F /*:any*/, args /*:Array*/, newTarget /*:function*/, callee /*:?object*/) /*:object*/ {
        var code, proto;

        if(typeof F !== 'function' || F[NOT_CONSTRUCTOR] === true)
            throw new TypeError(this.describe(callee) + " is not a constructor");

        if(F === FunctionFunction)
            return this.dynamicFunction(args);

        if(!own(F, CODE))
            return nativeConstruct(F, args);

        code = F[CODE];

        if(code.derived)
            return code.interpreter.invoke(code, F, void null, args, newTarget);

        proto = layerGet(newTarget, 'prototype');

        return code.interpreter.invoke(code, F, runtime.withPrototype({}, proto instanceof Object ? proto : Object.prototype), args, newTarget);
    };

    /*
     * Interpreter.prototype.superConstruct
     * The construction step of super(…) and of a derived default constructor
     * (§13.3.7.1 steps 3-6): the parent class makes the instance. A native parent
     * is given an instance of newTarget.prototype to initialize (as compiled
     * code does, runtime.superConstruct).
     */
    Interpreter.prototype.superConstruct = function(code /*:FunctionCode*/, args /*:Array*/, newTarget /*:function*/) /*:object*/ {
        var Super = code.parentClass
            , proto;

        if(typeof Super !== 'function' || Super[NOT_CONSTRUCTOR] === true)
            throw new TypeError("Super constructor " + Super + " of anonymous class is not a constructor");

        if(own(Super, CODE))
            return Super[CODE].interpreter.construct(Super, args, newTarget, null);

        proto = layerGet(newTarget, 'prototype');

        return runtime.superConstruct(Super, runtime.withPrototype({}, proto instanceof Object ? proto : Object.prototype), args);
    };

    /*
     * Interpreter.prototype.invoke
     * [[Call]] and [[Construct]] of an interpreted function (§10.2.1, §10.2.2):
     * binds `this`, adds a base class's fields, and runs the body on a new
     * Machine. A generator runs its parameters, then returns its generator
     * object (§27.5.3.1); an async function returns its promise (§27.7.5.1).
     */
    Interpreter.prototype.invoke = function(code /*:FunctionCode*/, fn /*:function*/, self /*:any*/, args /*:Array*/, newTarget /*:any*/) /*:any*/ {
        var env, machine, frame, outcome, value, proto;

        if(code.classConstructor && newTarget === void null)
            throw new TypeError("Class constructor " + code.name + " cannot be invoked without 'new'");

        if(code.node == null)
            return this.defaultConstructor(code, args, self, newTarget);

        env = this.functionEnv(code, fn, self, newTarget);

        if(code.classConstructor && !code.derived)
            runtime.initFields(self, code.fields);

        machine = new Machine(this, code.coroutine);
        frame   = machine.pushStep(functionBody, code.node, env);
        frame.code = code;
        frame.args = args;
        env.owner  = frame;

        if(code.coroutine === 'async')
            return asyncRun(new MachineCoroutine(machine));

        outcome = machine.run();

        if(outcome instanceof Completion && outcome.type === 'throw')
            throw outcome.value;

        if(code.coroutine != null) {
            proto = layerGet(fn, 'prototype');

            if(code.coroutine === 'generator')
                return newGenerator(proto instanceof Object ? proto : GeneratorPrototype, new MachineCoroutine(machine));

            return newAsyncGenerator(proto instanceof Object ? proto : AsyncGeneratorPrototype, new MachineCoroutine(machine));
        }

        value = outcome.type === 'return' ? outcome.value : void null;

        if(code.derived)
            return runtime.derivedReturn(value, env.thisValue);

        if(newTarget !== void null && !(value instanceof Object) && typeof value !== 'function')
            return env.thisValue;

        return value;
    };

    /*
     * Interpreter.prototype.functionEnv
     * The environment of one call (§10.2.1.1 PrepareForOrdinaryCall,
     * §10.2.1.2 OrdinaryCallBindThis): sloppy code sees an object `this`, the
     * global object for none; a derived constructor's is unbound until super().
     */
    Interpreter.prototype.functionEnv = function(code /*:FunctionCode*/, fn /*:function*/, self /*:any*/, newTarget /*:any*/) /*:Env*/ {
        var env = new Env(code.env);

        env.strict     = code.strict;
        env.isVarScope = true;
        env.callee     = fn;
        env.code       = code;

        if(code.kind === 'arrow')
            return env;

        env.hasThis   = true;
        env.newTarget = newTarget;
        env.home      = code.home;

        if(code.derived)
            env.thisValue = runtime.UNINIT;
        else if(code.strict || newTarget !== void null)
            env.thisValue = self;
        else if(self == null)
            env.thisValue = global;
        else if(typeof self === 'string' || typeof self === 'number' || typeof self === 'boolean')
            env.thisValue = Object(self);
        else
            env.thisValue = self;

        return env;
    };

    /*
     * Interpreter.prototype.defaultConstructor
     * A class without a constructor (§15.7.14 step 14): a base class makes the
     * instance itself; a derived one passes its arguments to the parent.
     */
    Interpreter.prototype.defaultConstructor = function(code /*:FunctionCode*/, args /*:Array*/, self /*:any*/, newTarget /*:function*/) /*:object*/ {
        var instance;

        if(!code.derived)
            return runtime.initFields(self, code.fields);

        instance = this.superConstruct(code, args, newTarget);

        return runtime.initFields(instance, code.fields);
    };

    /*
     * functionBody
     * One activation's steps (§10.2.1.4 OrdinaryCallEvaluateBody): the
     * parameters and declarations (FunctionDeclarationInstantiation, §10.2.11),
     * then the body, then disposal of the body's `using` resources. A
     * generator suspends between the declarations and the body.
     */
    function functionBody(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node   = frame.node
            , env    = frame.env
            , params = node.params
            , param, value, list, result;

        if(frame.state === 0) {
            frame.state = this.declareParameters(node, env, frame.args, frame.code) ? 2 : 1;
            frame.index = 0;
        }

        // Parameters with defaults or patterns, bound left to right (§10.2.11 step 26).
        params: while(frame.state === 1) {
            if(frame.index >= params.length) {
                frame.state = 2;

                break params;
            }

            param = params[frame.index];

            if(param.type === 'RestElement') {
                list = [];

                for(var index = frame.index; index < frame.args.length; ++index)
                    list.push(frame.args[index]);

                ++frame.index;

                if(!this.bindPattern(machine, param.argument, list, env, 'init'))
                    return null;

                continue params;
            }

            value = frame.index < frame.args.length ? frame.args[frame.index] : void null;
            ++frame.index;

            if(!this.bindPattern(machine, param, value, env, 'init'))
                return null;
        } // :params

        if(frame.state === 2) {
            this.instantiateScope(node.scope, node.body.type === 'BlockStatement' ? node.body.body : [], env, true);
            frame.state = 3;

            if(frame.code.coroutine === 'generator' || frame.code.coroutine === 'async-generator')
                return { suspend: 'start', value: void null };
        }

        if(frame.state === 3) {
            frame.state = 4;

            if(node.body.type === 'BlockStatement')
                machine.pushStep(statementsStep, node.body, env).list = node.body.body;
            else
                machine.push(node.body, env);

            return null;
        }

        if(frame.state === 4) {
            if(node.body.type === 'BlockStatement')
                result = new Completion('return', machine.completion.type === 'return' ? machine.completion.value : void null, null);
            else
                result = new Completion('return', machine.value, null);

            frame.state = 5;

            return finishScope(machine, frame, result);
        }

        return null;
    }

    /*
     * Interpreter.prototype.declareParameters
     * FunctionDeclarationInstantiation steps 15-26 (§10.2.11): the arguments
     * object, then the parameter names — bound at once when the list is simple,
     * otherwise left in their TDZ for functionBody to initialize in order.
     * Returns true when the parameters are bound.
     */
    Interpreter.prototype.declareParameters = function(node /*:object*/, env /*:Env*/, args /*:Array*/, code /*:FunctionCode*/) /*:boolean*/ {
        var scope    = node.scope
            , params   = node.params
            , existing = own(scope.bindings, '$arguments') ? scope.bindings.$arguments : null
            , names, index, needed;

        if(scope.hasSimpleParams) {
            for(index = 0; index < params.length; ++index)
                env.declare(params[index].name, index < args.length ? args[index] : void null, false);
        } else {
            names = [];

            for(index = 0; index < params.length; ++index)
                boundNamesOf(params[index], names);

            for(index = 0; index < names.length; ++index)
                env.declare(names[index].name, runtime.UNINIT, false);
        }

        // An arguments object, unless a parameter (or, with simple parameters, a
        // function or lexical declaration) already has the name (§10.2.11 step 18).
        needed = code.kind !== 'arrow' && (scope.usesArguments || (existing != null && existing.kind === 'var'));

        if(existing != null && (existing.kind === 'param' || (scope.hasSimpleParams && existing.kind !== 'var')))
            needed = false;

        if(needed)
            env.declare('arguments', this.argumentsObject(args, env, node, !code.strict && scope.hasSimpleParams, env.callee), false);

        return scope.hasSimpleParams;
    };

    /*
     * ArgumentsObject
     * The class of interpreted arguments objects, so a write to one can be told
     * apart cheaply (putValue).
     */
    function ArgumentsObject() {}

    /*
     * Interpreter.prototype.argumentsObject
     * CreateMappedArgumentsObject / CreateUnmappedArgumentsObject (§10.4.4.6,
     * §10.4.4.7). A mapped object keeps each parameter index and its binding in
     * step: through Env.prototype.assign one way and putValue the other.
     */
    Interpreter.prototype.argumentsObject = function(args /*:Array*/, env /*:Env*/, node /*:object*/, mapped /*:boolean*/, fn /*:function*/) /*:object*/ {
        var object = new ArgumentsObject()
            , map, index, name;

        for(index = 0; index < args.length; ++index)
            object[index] = args[index];

        object.length = args.length;
        hide(object, 'length');
        object[SymbolIterator.key] = arrayValues;
        hide(object, SymbolIterator.key);

        if(!mapped) {
            runtime.defineAccessor(object, 'callee', throwCallee, throwCallee, false);

            return object;
        }

        object.callee = fn;
        hide(object, 'callee');
        map = { env: env, object: object, names: {}, indices: {} };

        // From the last parameter down, so a repeated name maps its last position.
        mapping: for(index = Math.min(args.length, node.params.length) - 1; index >= 0; --index) {
            name = node.params[index].name;

            if(own(map.indices, '$' + name))
                continue mapping;

            map.indices['$' + name] = index;
            map.names['$' + index]  = name;
        }

        object[MAPPED] = map;
        hide(object, MAPPED);
        env.mapped = map;

        return object;
    };

    /*
     * throwCallee
     * %ThrowTypeError% (§10.2.4.1), for a strict arguments object's `callee`.
     */
    function throwCallee() /*:void*/ {
        throw new TypeError("'caller', 'callee', and 'arguments' properties may not be accessed in strict mode");
    }

    /*
     * Interpreter.prototype.instantiateScope
     * The declarations of a scope, before its code runs (§10.2.11 steps 27-36,
     * §14.2.3 BlockDeclarationInstantiation): with `varScoped`, var names start
     * undefined (keeping a parameter's value); lexical names enter their TDZ;
     * function declarations are created.
     */
    Interpreter.prototype.instantiateScope = function(scope /*:?object*/, list /*:Array*/, env /*:Env*/, varScoped /*:boolean*/) /*:void*/ {
        var binding;

        if(scope != null) {
            bindings: for(var key in scope.bindings) {
                if(!own(scope.bindings, key))
                    continue bindings;

                binding = scope.bindings[key];

                if(binding.kind === 'param' || binding.kind === 'import' || binding.kind === 'catch')
                    continue bindings;

                if(binding.isLexical()) {
                    env.declare(binding.name, runtime.UNINIT, binding.kind === 'const' || binding.kind === 'using' || binding.kind === 'class-name');

                    // A function keeps its lexical names beside its vars (D25), so
                    // they are marked for direct eval's hoisting check.
                    if(varScoped) {
                        env.lexical = env.lexical || {};
                        env.lexical[key] = true;
                    }
                } else if(varScoped && !own(env.values, key)) {
                    env.declare(binding.name, void null, false);
                }
            } // :bindings
        }

        this.declareFunctions(list, env, false);
    };

    /*
     * Interpreter.prototype.declareFunctions
     * Creates the function declarations of a statement list (through labels and
     * export declarations). `globalObject` puts them on the global object, as a
     * Script's top level does (§16.1.7 GlobalDeclarationInstantiation).
     */
    Interpreter.prototype.declareFunctions = function(list /*:Array*/, env /*:Env*/, globalObject /*:boolean*/) /*:void*/ {
        var node, fn;

        for(var index = 0; index < list.length; ++index) {
            node = list[index];

            while(node.type === 'LabeledStatement')
                node = node.body;

            if((node.type === 'ExportNamedDeclaration' || node.type === 'ExportDefaultDeclaration') && node.declaration != null)
                node = node.declaration;

            if(node.type !== 'FunctionDeclaration')
                continue;

            fn = this.makeFunction(node, env, 'normal', null, 'default');

            if(globalObject)
                global[node.id.name] = fn;
            else
                env.declare(node.id != null ? node.id.name : '*default*', fn, false);
        }
    };

    // ---- 8f. Patterns (§8.6.2 BindingInitialization, §13.15.5) ----

    /*
     * Interpreter.prototype.bindPattern
     * Binds `value` to a target. mode: 'init' initializes declared bindings (let,
     * const, parameters, catch); 'var' assigns through name resolution; 'assign'
     * is destructuring assignment, whose targets may be members. A plain name is
     * bound at once (true); a pattern pushes a frame (false).
     */
    Interpreter.prototype.bindPattern = function(machine /*:Machine*/, target /*:object*/, value /*:any*/, env /*:Env*/, mode /*:string*/) /*:boolean*/ {
        var frame;

        if(target.type === 'Identifier') {
            this.bindName(env, target.name, value, mode);

            return true;
        }

        if(target.type === 'ObjectPattern' || target.type === 'ArrayPattern') {
            frame = machine.pushStep(target.type === 'ObjectPattern' ? objectPatternStep : arrayPatternStep, target, env);
            frame.value = value;
            frame.mode  = mode;

            return false;
        }

        frame = machine.pushStep(elementStep, target, env);
        frame.fetch = constantFetch(value);
        frame.mode  = mode;

        return false;
    };

    Interpreter.prototype.bindName = function(env /*:Env*/, name /*:string*/, value /*:any*/, mode /*:string*/) /*:void*/ {
        if(mode === 'init')
            env.initialize(name, value);
        else
            env.assign(name, value, env.strict);
    };

    /*
     * constantFetch / propertyFetch / restFetch / stepFetch / collectFetch
     * How an element target gets its value, called after the target reference
     * is evaluated (§13.15.5.5 step 1, §13.15.5.6 step 1).
     */
    function constantFetch(value /*:any*/) /*:function*/ {
        return function() {
            return value;
        };
    }

    function propertyFetch(source /*:any*/, key /*:string*/) /*:function*/ {
        return function() {
            return getV(source, key);
        };
    }

    function restFetch(source /*:any*/, keys /*:Array*/) /*:function*/ {
        return function() {
            return runtime.objectRest(source, keys);
        };
    }

    function stepFetch(record /*:IteratorRecord*/) /*:function*/ {
        return function() {
            return record.step() ? record.value : void null;
        };
    }

    function collectFetch(record /*:IteratorRecord*/) /*:function*/ {
        return function() {
            return record.rest();
        };
    }

    /*
     * pushElement
     * Pushes an element target of a pattern.
     */
    function pushElement(machine /*:Machine*/, parent /*:object*/, target /*:object*/, fetch /*:function*/) /*:void*/ {
        var frame = machine.pushStep(elementStep, target, parent.env);

        frame.fetch = fetch;
        frame.mode  = parent.mode;
    }

    /*
     * objectPatternStep
     * An object pattern (§8.6.3 PropertyBindingInitialization, §13.15.5.3): the
     * source must not be null or undefined; each property's key is evaluated,
     * then its target; a rest element copies the keys not named.
     */
    function objectPatternStep(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var properties = frame.node.properties
            , property;

        if(frame.state === 0) {
            if(frame.value == null)
                throw new TypeError("Cannot destructure '" + frame.value + "' as it is " + (frame.value === null ? "null" : "undefined"));

            frame.state = 1;
            frame.index = 0;
            frame.phase = 0;
            frame.keys  = [];
        }

        properties: while(frame.index < properties.length) {
            property = properties[frame.index];

            if(frame.phase === 2) {
                frame.phase = 0;
                ++frame.index;

                continue properties;
            }

            if(property.type === 'RestElement') {
                frame.phase = 2;
                pushElement(machine, frame, property.argument, restFetch(frame.value, frame.keys));

                return null;
            }

            if(frame.phase === 0) {
                frame.phase = 1;

                if(!property.computed)
                    machine.value = propertyKey(property.key);
                else if(!evaluate(machine, property.key, frame.env))
                    return null;
            }

            frame.key = property.computed ? runtime.toKey(machine.value) : machine.value;
            frame.keys.push(frame.key);
            frame.phase = 2;
            pushElement(machine, frame, property.value, propertyFetch(frame.value, frame.key));

            return null;
        } // :properties

        machine.stack.pop();

        return null;
    }

    /*
     * arrayPatternStep
     * An array pattern (§8.6.3 IteratorBindingInitialization, §13.15.5.5): one
     * iterator step per element; the iterator is closed when the pattern ends
     * before it does, or by an abrupt completion (arrayPatternAbrupt).
     */
    function arrayPatternStep(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var elements = frame.node.elements
            , element;

        if(frame.state === 0) {
            frame.state   = 1;
            frame.record  = runtime.iterator(frame.value);
            frame.index   = 0;
            frame.handler = arrayPatternAbrupt;
        }

        elements: while(frame.index < elements.length) {
            element = elements[frame.index++];

            if(element == null) {
                frame.record.step();

                continue elements;
            }

            if(element.type === 'RestElement')
                pushElement(machine, frame, element.argument, collectFetch(frame.record));
            else
                pushElement(machine, frame, element, stepFetch(frame.record));

            return null;
        } // :elements

        frame.handler = null;
        machine.stack.pop();
        frame.record.close();

        return null;
    }

    /*
     * arrayPatternAbrupt
     * IteratorClose with the abrupt completion (§7.4.11): a throw keeps its own
     * error; a return lets an error from return() replace it.
     */
    function arrayPatternAbrupt(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        frame.handler = null;

        if(machine.pending.type === 'throw')
            frame.record.abort();
        else
            frame.record.close();

        return null;
    }

    /*
     * elementStep
     * One element of a pattern: a member target's reference is evaluated first,
     * then the value is fetched, then a default applies to undefined, then the
     * value is bound — to a name, a member, or a nested pattern.
     */
    function elementStep(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var target = frame.node
            , inner  = target.type === 'AssignmentPattern' ? target.left : target;

        if(frame.state === 0) {
            if(frame.mode === 'assign' && inner.type === 'MemberExpression' && !memberReference(machine, frame, inner))
                return null;

            frame.state  = 1;
            frame.result = frame.fetch();

            if(frame.result === void null && target.type === 'AssignmentPattern') {
                frame.state = 2;

                if(!(inner.type === 'Identifier' ? evaluateNamed(machine, target.right, frame.env, inner.name) : evaluate(machine, target.right, frame.env)))
                    return null;
            }
        }

        if(frame.state === 2)
            frame.result = machine.value;

        if(frame.state < 3) {
            frame.state = 3;

            if(inner.type === 'MemberExpression') {
                this.putMember(frame.env, frame.object, frame.key, frame.result);
            } else if(!this.bindPattern(machine, inner, frame.result, frame.env, frame.mode)) {
                return null;
            }
        }

        machine.stack.pop();

        return null;
    }

    // ---- 8g. Statement lists, scopes and disposal ----

    /*
     * runList
     * Runs a statement list one statement per call, resuming at frame.index
     * (§14.2.2): returns the list's completion — carrying the last non-empty
     * value (UpdateEmpty) — once the list ends or a statement completes
     * abruptly, and null while a statement runs.
     */
    function runList(machine /*:Machine*/, frame /*:object*/, list /*:Array*/) /*:?Completion*/ {
        var completion;

        if(frame.index == null) {
            frame.index = 0;
            frame.last  = EMPTY;
        } else {
            completion = machine.completion;

            if(completion.value !== EMPTY)
                frame.last = completion.value;

            if(completion.type !== 'normal')
                return updateEmpty(completion, frame.last);
        }

        if(frame.index >= list.length)
            return new Completion('normal', frame.last, null);

        machine.push(list[frame.index++], frame.env);

        return null;
    }

    /*
     * statementsStep
     * A statement list run in the frame's environment: a function or static
     * block body, whose declarations its caller instantiated.
     */
    function statementsStep(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var completion = runList(machine, frame, frame.list);

        return completion == null ? null : finishScope(machine, frame, completion);
    }

    /*
     * needsEnv
     * Whether a block-like node declares anything, so needs its own environment
     * (cached on the node).
     */
    function needsEnv(node /*:object*/) /*:boolean*/ {
        if(node.needsEnv == null) {
            node.needsEnv = false;

            if(node.scope != null)
                for(var key in node.scope.bindings)
                    if(own(node.scope.bindings, key))
                        node.needsEnv = true;
        }

        return node.needsEnv;
    }

    /*
     * finishScope
     * A frame that owns an environment ends: its `using` resources are disposed
     * first (DisposeResources, Explicit Resource Management §4), then it
     * completes with `completion`.
     */
    function finishScope(machine /*:Machine*/, frame /*:object*/, completion /*:Completion*/) /*:?object*/ {
        var env = frame.env;

        if(env.owner === frame && env.disposables != null && env.disposables.resources.length)
            return beginDisposal(machine, frame, completion, false);

        machine.complete(completion);

        return null;
    }

    /*
     * addDisposable
     * AddDisposableResource: a `using` value's dispose method is looked up now
     * and called when its scope exits. null and undefined are allowed; an
     * `await using` of them still awaits at exit.
     */
    function addDisposable(env /*:Env*/, value /*:any*/, isAsync /*:boolean*/) /*:void*/ {
        if(env.owner == null)
            throw internalError("a 'using' declaration outside a scope that disposes");

        if(env.disposables == null)
            env.disposables = new DisposeCapability();

        env.disposables.add(value, isAsync ? 'async' : 'sync', null);
        env.owner.handler = disposalHandler;
    }

    /*
     * disposalHandler / beginDisposal / disposeStep / disposeRejected
     * Disposal when the scope exits: abruptly (the handler takes the pending
     * completion) or normally. The scope's DisposeCapability runs
     * DisposeResources (§9.5.8), the machine awaiting wherever it says to; each
     * error joins the completion as a SuppressedError over the earlier one.
     */
    function disposalHandler(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var completion = machine.pending;

        machine.pending = null;

        return beginDisposal(machine, frame, completion, true);
    }

    function beginDisposal(machine /*:Machine*/, frame /*:object*/, completion /*:Completion*/, fromPending /*:boolean*/) /*:?object*/ {
        frame.handler     = null;
        frame.exit        = completion;
        frame.exitPending = fromPending;
        frame.step        = disposeStep;

        if(completion.type === 'throw')
            frame.env.disposables.fail(completion.value);

        return disposeStep.call(machine.interpreter, machine, frame);
    }

    function disposeStep(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var capability = frame.env.disposables
            , completion;

        frame.handler = null;

        if(capability.next()) {
            frame.handler = disposeRejected;

            return { suspend: 'await', value: capability.value };
        }

        // A throw exit was recorded with fail(), so end() throws it (or what
        // suppressed it); otherwise the scope's own completion stands.
        try {
            capability.end();
            completion = frame.exit;
        } catch(error) {
            completion = new Completion('throw', error, null);
        }

        machine.stack.pop();

        if(completion.type === 'throw' || frame.exitPending)
            machine.pending = completion;
        else
            machine.completion = completion;

        return null;
    }

    function disposeRejected(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        frame.env.disposables.fail(machine.pending.value);
        machine.pending = null;
        frame.handler   = null;

        return null;
    }

    // ---- 8h. Statements ----

    /*
     * programStep
     * ScriptEvaluation / module evaluation (§16.1.6, §16.2.1.6.4): the
     * declarations, then the body.
     */
    function programStep(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var completion;

        if(frame.state === 0) {
            frame.state = 1;
            this.instantiateProgram(frame.node, frame.env);
        }

        completion = runList(machine, frame, frame.node.body);

        return completion == null ? null : finishScope(machine, frame, completion);
    }

    /*
     * Interpreter.prototype.instantiateProgram
     * GlobalDeclarationInstantiation (§16.1.7): a Script's var and function
     * names are properties of the global object, and its lexical names join
     * the realm's declarative environment — a name an earlier Script declared
     * the other way, or a lexical name declared again, is a SyntaxError before
     * anything runs. A Module keeps everything in its own environment, and
     * binds its imports and exports first (instantiateModule).
     */
    Interpreter.prototype.instantiateProgram = function(program /*:object*/, env /*:Env*/) /*:void*/ {
        var scope    = program.scope
            , isModule = program.sourceType === 'module'
            , shared   = isModule ? env : realmEnv()
            , binding, key;

        if(isModule)
            this.instantiateModule(program, env);

        for(key in scope.bindings) {
            if(isModule || !own(scope.bindings, key))
                continue;

            binding = scope.bindings[key];

            if(own(shared.values, key) || (binding.isLexical() && (own(shared.varNames, key) || own(RESTRICTED_GLOBALS, binding.name))))
                throw inputError(SyntaxError, "Identifier '" + binding.name + "' has already been declared", this.source, binding.node.start, binding.node.line, binding.node.column);
        }

        bindings: for(key in scope.bindings) {
            if(!own(scope.bindings, key))
                continue bindings;

            binding = scope.bindings[key];

            if(binding.kind === 'import')
                continue bindings;

            if(binding.isLexical()) {
                shared.declare(binding.name, runtime.UNINIT, binding.kind === 'const' || binding.kind === 'using' || binding.kind === 'class-name');
            } else if(isModule) {
                if(!own(env.values, key))
                    env.declare(binding.name, void null, false);
            } else {
                shared.varNames[key] = true;

                if(!(binding.name in global))
                    global[binding.name] = void null;
            }
        } // :bindings

        this.declareFunctions(program.body, env, !isModule);
    };

    INTERPRETER_STEPS.BlockStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var completion;

        if(frame.state === 0) {
            frame.state = 1;

            if(needsEnv(frame.node)) {
                frame.env = new Env(frame.env);
                frame.env.owner = frame;
                this.instantiateScope(frame.node.scope, frame.node.body, frame.env, false);
            }
        }

        completion = runList(machine, frame, frame.node.body);

        return completion == null ? null : finishScope(machine, frame, completion);
    };

    INTERPRETER_STEPS.EmptyStatement = function(machine /*:Machine*/) /*:?object*/ {
        machine.complete(NORMAL);

        return null;
    };

    INTERPRETER_STEPS.DebuggerStatement = INTERPRETER_STEPS.EmptyStatement;

    INTERPRETER_STEPS.ExpressionStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, frame.node.expression, frame.env))
                return null;
        }

        machine.complete(new Completion('normal', machine.value, null));

        return null;
    };

    INTERPRETER_STEPS.FunctionDeclaration = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node
            , env, value;

        // Created with its scope (§10.2.11, §14.2.3). A sloppy block function is
        // also copied to its function's var binding here (§B.3.2.1).
        if(node.annexB != null) {
            value = frame.env.lookup(node.id.name);
            env   = varEnvOf(frame.env);

            if(env.globalVars)
                global[node.id.name] = value;
            else
                env.values['$' + node.id.name] = value;
        }

        machine.complete(NORMAL);

        return null;
    };

    INTERPRETER_STEPS.ClassDeclaration = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        // Only `export default class {}` has no name; it is "default".
        if(frame.state === 0) {
            frame.state = 1;
            machine.pushStep(classStep, frame.node, frame.env).name = 'default';

            return null;
        }

        frame.env.initialize(frame.node.id != null ? frame.node.id.name : '*default*', machine.value);
        machine.complete(NORMAL);

        return null;
    };

    INTERPRETER_STEPS.VariableDeclaration = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node         = frame.node
            , declarations = node.declarations
            , declarator;

        if(frame.state === 0) {
            frame.state = 1;
            frame.index = 0;
            frame.phase = 0;
        }

        declarations: while(frame.index < declarations.length) {
            declarator = declarations[frame.index];

            if(frame.phase === 0) {
                if(declarator.init == null) {
                    // `var x;` does nothing here; `let x;` is undefined from now on (§14.3.1.2).
                    if(node.kind !== 'var')
                        this.bindName(frame.env, declarator.id.name, void null, 'init');

                    ++frame.index;

                    continue declarations;
                }

                frame.phase = 1;

                if(!(declarator.id.type === 'Identifier' ? evaluateNamed(machine, declarator.init, frame.env, declarator.id.name) : evaluate(machine, declarator.init, frame.env)))
                    return null;
            }

            if(frame.phase === 1) {
                frame.phase = 2;

                if(node.kind === 'using' || node.kind === 'await using')
                    addDisposable(frame.env, machine.value, node.kind === 'await using');

                if(!this.bindPattern(machine, declarator.id, machine.value, frame.env, node.kind === 'var' ? 'var' : 'init'))
                    return null;
            }

            frame.phase = 0;
            ++frame.index;
        } // :declarations

        machine.complete(NORMAL);

        return null;
    };

    INTERPRETER_STEPS.ReturnStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node;

        if(frame.state === 0) {
            frame.state = 1;

            if(node.argument == null)
                machine.value = void null;
            else if(!evaluate(machine, node.argument, frame.env))
                return null;
        }

        // An async generator awaits what it returns (§14.10.1 step 3).
        if(frame.state === 1 && node.argument != null && machine.coroutine === 'async-generator') {
            frame.state = 2;

            return { suspend: 'await', value: machine.value };
        }

        machine.complete(new Completion('return', machine.value, null));

        return null;
    };

    INTERPRETER_STEPS.ThrowStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, frame.node.argument, frame.env))
                return null;
        }

        throw machine.value;
    };

    INTERPRETER_STEPS.BreakStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        machine.complete(new Completion('break', EMPTY, frame.node.label != null ? frame.node.label.name : null));

        return null;
    };

    INTERPRETER_STEPS.ContinueStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        machine.complete(new Completion('continue', EMPTY, frame.node.label != null ? frame.node.label.name : null));

        return null;
    };

    INTERPRETER_STEPS.IfStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node;

        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, node.test, frame.env))
                return null;
        }

        if(frame.state === 1) {
            frame.state = 2;

            if(machine.value) {
                machine.push(node.consequent, frame.env);

                return null;
            }

            if(node.alternate != null) {
                machine.push(node.alternate, frame.env);

                return null;
            }

            machine.complete(new Completion('normal', void null, null));

            return null;
        }

        machine.complete(updateEmpty(machine.completion, void null));

        return null;
    };

    INTERPRETER_STEPS.LabeledStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var completion;

        if(frame.state === 0) {
            frame.state = 1;
            machine.push(frame.node.body, frame.env).labels = (frame.labels || []).concat([frame.node.label.name]);

            return null;
        }

        completion = machine.completion;

        if(completion.type === 'break' && completion.label === frame.node.label.name)
            completion = new Completion('normal', completion.value, null);

        machine.complete(completion);

        return null;
    };

    INTERPRETER_STEPS.WithStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var env, object;

        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, frame.node.object, frame.env))
                return null;
        }

        if(frame.state === 1) {
            object = machine.value;

            if(object == null)
                throw new TypeError("Cannot convert undefined or null to object");

            env = new Env(frame.env);
            env.object = (object instanceof Object || typeof object === 'function' || isHost(object)) ? object : Object(object);
            frame.state = 2;
            machine.push(frame.node.body, env);

            return null;
        }

        machine.complete(updateEmpty(machine.completion, void null));

        return null;
    };

    // ---- 8i. Loops (§14.7) ----

    /*
     * loopContinues
     * LoopContinues (§14.7.1.2): a normal completion, or a continue for this loop.
     */
    function loopContinues(completion /*:Completion*/, labels /*:Array*/) /*:boolean*/ {
        if(completion.type === 'normal')
            return true;

        if(completion.type !== 'continue')
            return false;

        return completion.label == null || indexOf(labels, completion.label) >= 0;
    }

    /*
     * loopEnd
     * The completion a loop ends with when its body does not continue it: the
     * loop's value fills an empty one, and a break for this loop ends it
     * normally (§14.7.1.1 LabelledEvaluation of a BreakableStatement).
     */
    function loopEnd(completion /*:Completion*/, value /*:any*/, labels /*:Array*/) /*:Completion*/ {
        completion = updateEmpty(completion, value);

        if(completion.type === 'break' && (completion.label == null || indexOf(labels, completion.label) >= 0))
            return new Completion('normal', completion.value, null);

        return completion;
    }

    INTERPRETER_STEPS.WhileStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node   = frame.node
            , labels = frame.labels || []
            , completion;

        if(frame.state === 0) {
            frame.state = 1;
            frame.V     = void null;
        }

        loop: while(true) {
            if(frame.state === 1) {
                frame.state = 2;

                if(!evaluate(machine, node.test, frame.env))
                    return null;
            }

            if(frame.state === 2) {
                if(!machine.value) {
                    machine.complete(new Completion('normal', frame.V, null));

                    return null;
                }

                frame.state = 3;
                machine.push(node.body, frame.env);

                return null;
            }

            completion = machine.completion;

            if(!loopContinues(completion, labels)) {
                machine.complete(loopEnd(completion, frame.V, labels));

                return null;
            }

            if(completion.value !== EMPTY)
                frame.V = completion.value;

            frame.state = 1;
        } // :loop
    };

    INTERPRETER_STEPS.DoWhileStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node   = frame.node
            , labels = frame.labels || []
            , completion;

        if(frame.state === 0) {
            frame.state = 1;
            frame.V     = void null;
        }

        loop: while(true) {
            if(frame.state === 1) {
                frame.state = 2;
                machine.push(node.body, frame.env);

                return null;
            }

            if(frame.state === 2) {
                completion = machine.completion;

                if(!loopContinues(completion, labels)) {
                    machine.complete(loopEnd(completion, frame.V, labels));

                    return null;
                }

                if(completion.value !== EMPTY)
                    frame.V = completion.value;

                frame.state = 3;

                if(!evaluate(machine, node.test, frame.env))
                    return null;
            }

            if(!machine.value) {
                machine.complete(new Completion('normal', frame.V, null));

                return null;
            }

            frame.state = 1;
        } // :loop
    };

    /*
     * declareHead
     * The names a lexical loop head declares, in their TDZ in `env`.
     */
    function declareHead(declaration /*:object*/, env /*:Env*/) /*:Array*/ {
        var names = []
            , list  = [];

        for(var index = 0; index < declaration.declarations.length; ++index)
            boundNamesOf(declaration.declarations[index].id, names);

        for(index = 0; index < names.length; ++index) {
            env.declare(names[index].name, runtime.UNINIT, declaration.kind !== 'let');
            list.push(names[index].name);
        }

        return list;
    }

    INTERPRETER_STEPS.ForStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node   = frame.node
            , init   = node.init
            , labels = frame.labels || []
            , completion, names;

        if(frame.state === 0) {
            frame.state        = 1;
            frame.V            = void null;
            frame.outerEnv     = frame.env;
            frame.perIteration = null;

            // A lexical head gets the loop's own environment (§14.7.4.2).
            if(init != null && init.type === 'VariableDeclaration' && init.kind !== 'var') {
                frame.env = new Env(frame.env);
                frame.env.owner = frame;
                names = declareHead(init, frame.env);

                if(init.kind === 'let')
                    frame.perIteration = names;
            }

            if(init != null) {
                if(init.type === 'VariableDeclaration') {
                    machine.push(init, frame.env);

                    return null;
                }

                if(!evaluate(machine, init, frame.env))
                    return null;
            }
        }

        // ForBodyEvaluation (§14.7.4.3).
        if(frame.state === 1) {
            copyIteration(frame);
            frame.state = 2;
        }

        loop: while(true) {
            if(frame.state === 2) {
                frame.state = 3;

                if(node.test == null)
                    machine.value = true;
                else if(!evaluate(machine, node.test, frame.env))
                    return null;
            }

            if(frame.state === 3) {
                if(!machine.value)
                    return finishScope(machine, frame, new Completion('normal', frame.V, null));

                frame.state = 4;
                machine.push(node.body, frame.env);

                return null;
            }

            if(frame.state === 4) {
                completion = machine.completion;

                if(!loopContinues(completion, labels))
                    return finishScope(machine, frame, loopEnd(completion, frame.V, labels));

                if(completion.value !== EMPTY)
                    frame.V = completion.value;

                copyIteration(frame);
                frame.state = 5;

                if(node.update != null && !evaluate(machine, node.update, frame.env))
                    return null;
            }

            frame.state = 2;
        } // :loop
    };

    /*
     * copyIteration
     * CreatePerIterationEnvironment (§14.7.4.4): each iteration of a `let` loop
     * gets a fresh copy of the head's bindings, so closures keep their own.
     */
    function copyIteration(frame /*:object*/) /*:void*/ {
        var names = frame.perIteration
            , copy;

        if(names == null)
            return;

        copy = new Env(frame.outerEnv);

        for(var index = 0; index < names.length; ++index)
            copy.declare(names[index], frame.env.values['$' + names[index]], false);

        frame.env = copy;
    }


    INTERPRETER_STEPS.ForInStatement = forInOfStep;
    INTERPRETER_STEPS.ForOfStatement = forInOfStep;

    /*
     * forInOfStep
     * for-in, for-of and for-await (§14.7.5): the head expression is evaluated
     * with the loop's lexical names in their TDZ; each iteration binds the next
     * key or value in a fresh environment (iterationStep). Leaving a for-of
     * early closes its iterator.
     */
    function forInOfStep(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node   = frame.node
            , left   = node.left
            , labels = frame.labels || []
            , value, completion, head, iteration;

        if(frame.state === 0) {
            frame.state = 1;
            frame.V     = void null;
            head        = frame.env;

            if(left.type === 'VariableDeclaration' && left.kind !== 'var') {
                head = new Env(frame.env);
                declareHead(left, head);
            }

            if(!evaluate(machine, node.right, head))
                return null;
        }

        if(frame.state === 1) {
            value = machine.value;
            frame.state = 2;

            if(node.type === 'ForInStatement') {
                // §14.7.5.6 step 7.b: nothing to enumerate ends the loop at once.
                if(value == null) {
                    machine.complete(new Completion('normal', void null, null));

                    return null;
                }

                frame.object   = value;
                frame.keys     = runtime.forInKeys(value);
                frame.keyIndex = 0;
            } else if(node['await']) {
                frame.record  = runtime.asyncIterator(value);
                frame.handler = forAwaitAbrupt;
            } else {
                frame.record  = runtime.iterator(value);
                frame.handler = forOfAbrupt;
            }
        }

        loop: while(true) {
            if(frame.state === 2) {
                if(node.type === 'ForInStatement') {
                    value = EMPTY;

                    keys: while(frame.keyIndex < frame.keys.length) {
                        var key = frame.keys[frame.keyIndex++];

                        // A key deleted during the loop is skipped (§14.7.5.9).
                        if(runtime.hasKey(frame.object, key)) {
                            value = key;

                            break keys;
                        }
                    } // :keys

                    if(value === EMPTY) {
                        machine.complete(new Completion('normal', frame.V, null));

                        return null;
                    }
                } else if(node['await']) {
                    frame.state = 6;

                    return { suspend: 'await', value: runtime.asyncNext(frame.record) };
                } else {
                    if(!frame.record.step()) {
                        frame.handler = null;
                        machine.complete(new Completion('normal', frame.V, null));

                        return null;
                    }

                    value = frame.record.value;
                }

                frame.state = 3;
            }

            if(frame.state === 6) {
                if(runtime.asyncDone(frame.record, machine.value)) {
                    frame.handler = null;
                    machine.complete(new Completion('normal', frame.V, null));

                    return null;
                }

                value = frame.record.value;
                frame.state = 3;
            }

            if(frame.state === 3) {
                frame.state = 4;
                iteration = machine.pushStep(iterationStep, node, frame.env);
                iteration.value = value;

                return null;
            }

            if(frame.state === 4) {
                completion = machine.completion;

                if(!loopContinues(completion, labels)) {
                    completion = loopEnd(completion, frame.V, labels);

                    if(node.type === 'ForInStatement') {
                        machine.complete(completion);

                        return null;
                    }

                    frame.handler = null;

                    if(!node['await']) {
                        frame.record.close();
                        machine.complete(completion);

                        return null;
                    }

                    return closeAsync(machine, frame, completion, false);
                }

                if(completion.value !== EMPTY)
                    frame.V = completion.value;

                frame.state = 2;

                continue loop;
            }

            // State 7: an async iterator's return() was awaited (closeAsync).
            frame.handler = null;

            if(frame.closing.type !== 'throw' && !(machine.value instanceof Object))
                throw new TypeError("Iterator result is not an object");

            if(frame.closingPending) {
                machine.pending = frame.closing;

                return null;
            }

            machine.complete(frame.closing);

            return null;
        } // :loop
    }

    /*
     * iterationStep
     * One iteration of a for-in / for-of body (§14.7.5.7 ForIn/OfBodyEvaluation):
     * binds the value — in a new environment for a lexical head, which a
     * `using` head disposes after the body — then runs the body.
     */
    function iterationStep(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var left = frame.node.left
            , target, mode;

        if(frame.state === 0) {
            frame.state = 1;
            target = left;
            mode   = 'assign';

            if(left.type === 'VariableDeclaration') {
                target = left.declarations[0].id;
                mode   = 'var';

                if(left.kind !== 'var') {
                    mode = 'init';
                    frame.env = new Env(frame.env);
                    frame.env.owner = frame;
                    declareHead(left, frame.env);

                    if(left.kind === 'using' || left.kind === 'await using')
                        addDisposable(frame.env, frame.value, left.kind === 'await using');
                }
            }

            if(!this.bindPattern(machine, target, frame.value, frame.env, mode))
                return null;
        }

        if(frame.state === 1) {
            frame.state = 2;
            machine.push(frame.node.body, frame.env);

            return null;
        }

        return finishScope(machine, frame, machine.completion);
    }

    /*
     * forOfAbrupt / forAwaitAbrupt / closeAsync / closeRejected
     * Leaving a for-of by a throw or a return completion closes its iterator
     * (§7.4.11 IteratorClose, §7.4.13 AsyncIteratorClose): after a throw, errors
     * from return() are ignored; otherwise they replace the completion. An async
     * iterator's return() result is awaited and must be an object.
     */
    function forOfAbrupt(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        frame.handler = null;

        if(machine.pending.type === 'throw')
            frame.record.abort();
        else
            frame.record.close();

        return null;
    }

    function forAwaitAbrupt(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var completion = machine.pending;

        frame.handler   = null;
        machine.pending = null;

        return closeAsync(machine, frame, completion, true);
    }

    function closeAsync(machine /*:Machine*/, frame /*:object*/, completion /*:Completion*/, fromPending /*:boolean*/) /*:?object*/ {
        var record = frame.record
            , closer, result;

        if(record.done) {
            if(fromPending)
                machine.pending = completion;
            else
                machine.complete(completion);

            return null;
        }

        record.done = true;

        try {
            closer = layerGet(record.iterator, 'return');
            result = closer == null ? void null : machine.interpreter.call(closer, record.iterator, [], null);
        } catch(error) {
            if(completion.type !== 'throw')
                throw error;

            closer = null;
        }

        if(closer == null) {
            if(fromPending)
                machine.pending = completion;
            else
                machine.complete(completion);

            return null;
        }

        frame.closing        = completion;
        frame.closingPending = fromPending;
        frame.state          = 7;
        frame.handler        = closeRejected;

        return { suspend: 'await', value: result };
    }

    function closeRejected(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        frame.handler = null;

        if(frame.closing.type === 'throw')
            machine.pending = frame.closing;

        return null;
    }

    INTERPRETER_STEPS.SwitchStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node  = frame.node
            , cases = node.cases
            , clause, completion, index;

        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, node.discriminant, frame.env))
                return null;
        }

        if(frame.state === 1) {
            frame.discriminant = machine.value;
            frame.state        = 2;
            frame.caseIndex    = 0;
            frame.start        = -1;

            // The case block's declarations (§14.12.4 step 5).
            if(needsEnv(node)) {
                var list = [];

                for(index = 0; index < cases.length; ++index)
                    list = list.concat(cases[index].consequent);

                frame.env = new Env(frame.env);
                frame.env.owner = frame;
                this.instantiateScope(node.scope, list, frame.env, false);
            }
        }

        // CaseBlockEvaluation (§14.12.2): the cases before and after `default`, in
        // order, until one is strictly equal; `default` when none is.
        tests: while(frame.state === 2 || frame.state === 3) {
            if(frame.state === 3) {
                if(frame.discriminant === machine.value) {
                    frame.start = frame.caseIndex;
                    frame.state = 4;

                    break tests;
                }

                ++frame.caseIndex;
                frame.state = 2;
            }

            if(frame.caseIndex >= cases.length) {
                for(index = 0; index < cases.length; ++index)
                    if(cases[index].test == null)
                        frame.start = index;

                frame.state = 4;

                break tests;
            }

            clause = cases[frame.caseIndex];

            if(clause.test == null) {
                ++frame.caseIndex;

                continue tests;
            }

            frame.state = 3;

            if(!evaluate(machine, clause.test, frame.env))
                return null;
        } // :tests

        if(frame.state === 4) {
            frame.state = 5;
            frame.list  = [];

            if(frame.start < 0)
                return finishScope(machine, frame, new Completion('normal', void null, null));

            for(index = frame.start; index < cases.length; ++index)
                frame.list = frame.list.concat(cases[index].consequent);
        }

        completion = runList(machine, frame, frame.list);

        if(completion == null)
            return null;

        if(completion.type === 'break' && completion.label == null)
            completion = new Completion('normal', completion.value, null);

        if(completion.value === EMPTY)
            completion = new Completion(completion.type, void null, completion.label);

        return finishScope(machine, frame, completion);
    };

    /*
     * TryStatement
     * §14.15.3. States: 1 the block runs, 2 the catch parameter is being bound,
     * 3 the catch block runs, 4 the finally block runs. tryAbrupt takes a throw
     * (or a coroutine's return) arriving in states 1-3; the finally block then
     * runs, and the saved completion resumes unless finally ends abruptly.
     */
    INTERPRETER_STEPS.TryStatement = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node
            , completion;

        switch(frame.state) {
            case 0: {
                frame.state   = 1;
                frame.handler = tryAbrupt;
                machine.push(node.block, frame.env);
            } break;

            case 1:
            case 3: {
                return tryFinally(machine, frame, machine.completion, false)
            } break;

            case 2: {
                frame.state = 3;
                machine.push(node.handler.body, frame.catchEnv);
            } break;

            default: {
                completion = machine.completion;

                if(completion.type !== 'normal') {
                    machine.complete(updateEmpty(completion, void null));
                } else if(frame.savedPending) {
                    machine.pending = frame.saved;
                } else {
                    machine.complete(updateEmpty(frame.saved, void null));
                }
            } break;
        } // :switch frame.state

        return null;
    };

    /*
     * tryAbrupt
     * A pending completion reaches the try statement: a throw from the block
     * goes to the catch clause; anything else goes to finally.
     */
    function tryAbrupt(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node       = frame.node
            , completion = machine.pending
            , param;

        machine.pending = null;

        if(frame.state !== 1 || completion.type !== 'throw' || node.handler == null)
            return tryFinally(machine, frame, completion, true);

        // CatchClauseEvaluation (§14.15.2): the parameter in its own environment.
        frame.state    = 2;
        frame.catchEnv = new Env(frame.env);
        frame.catchEnv.isCatch = true;
        param          = node.handler.param;

        if(param != null) {
            var names = boundNamesOf(param, []);

            for(var index = 0; index < names.length; ++index)
                frame.catchEnv.declare(names[index].name, runtime.UNINIT, false);

            if(!this.bindPattern(machine, param, completion.value, frame.catchEnv, 'init'))
                return null;
        }

        frame.state = 3;
        machine.push(node.handler.body, frame.catchEnv);

        return null;
    }

    /*
     * tryFinally
     * After the block or the catch clause: runs finally with the completion
     * saved, or ends with it.
     */
    function tryFinally(machine /*:Machine*/, frame /*:object*/, completion /*:Completion*/, fromPending /*:boolean*/) /*:?object*/ {
        frame.handler = null;

        if(frame.node.finalizer == null) {
            if(fromPending)
                machine.pending = completion;
            else
                machine.complete(updateEmpty(completion, void null));

            return null;
        }

        frame.saved        = completion;
        frame.savedPending = fromPending;
        frame.state        = 4;
        machine.push(frame.node.finalizer, frame.env);

        return null;
    }

    // ---- 8j. Modules (§16.2) ----

    /*
     * Interpreter.prototype.instantiateModule
     * InitializeEnvironment of a module (§16.2.1.6.4): imported modules are
     * loaded and evaluated, imports become indirect bindings, and every export
     * becomes a live accessor on this module's namespace, so importers — and
     * cycles — see later assignments.
     */
    Interpreter.prototype.instantiateModule = function(program /*:object*/, env /*:Env*/) /*:void*/ {
        var record  = this.module
            , exports = record.exports
            , body    = program.body
            , node, index, item, specifier, ns, names, declaration;

        for(index = 0; index < body.length; ++index) {
            node = body[index];

            switch(node.type) {
                case 'ImportDeclaration': {
                    ns = this.importModule(node.source.value);

                    for(item = 0; item < node.specifiers.length; ++item) {
                        specifier = node.specifiers[item];

                        if(specifier.type === 'ImportNamespaceSpecifier')
                            env.declare(specifier.local.name, ns, true);
                        else
                            env.declare(specifier.local.name, new ImportBinding(ns, specifier.type === 'ImportDefaultSpecifier' ? 'default' : propertyKey(specifier.imported)), false);
                    }
                } break;

                case 'ExportNamedDeclaration': {
                    if(node.source != null) {
                        ns = this.importModule(node.source.value);

                        for(item = 0; item < node.specifiers.length; ++item)
                            runtime.reexport(exports, propertyKey(node.specifiers[item].exported), ns, propertyKey(node.specifiers[item].local));
                    } else if(node.declaration != null) {
                        declaration = node.declaration;
                        names = declaration.type === 'VariableDeclaration' ? boundNamesOf(declaration, []) : [declaration.id];

                        for(item = 0; item < names.length; ++item)
                            runtime.exportLive(exports, names[item].name, liveGetter(env, names[item].name));
                    } else {
                        for(item = 0; item < node.specifiers.length; ++item)
                            runtime.exportLive(exports, propertyKey(node.specifiers[item].exported), liveGetter(env, node.specifiers[item].local.name));
                    }
                } break;

                case 'ExportDefaultDeclaration': {
                    declaration = node.declaration;

                    if((declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassDeclaration') && declaration.id != null) {
                        runtime.exportLive(exports, 'default', liveGetter(env, declaration.id.name));
                    } else {
                        if(declaration.type !== 'FunctionDeclaration')
                            env.declare('*default*', runtime.UNINIT, false);

                        runtime.exportLive(exports, 'default', liveGetter(env, '*default*'));
                    }
                } break;

                case 'ExportAllDeclaration': {
                    ns = this.importModule(node.source.value);

                    if(node.exported != null)
                        runtime.exportValue(exports, propertyKey(node.exported), ns);
                    else
                        runtime.exportAll(exports, ns);
                } break;
            } // :switch node.type
        }
    };

    /*
     * liveGetter
     * The getter of an exported binding.
     */
    function liveGetter(env /*:Env*/, name /*:string*/) /*:function*/ {
        return function() {
            return env.lookup(name);
        };
    }

    INTERPRETER_STEPS.ImportDeclaration = INTERPRETER_STEPS.EmptyStatement;
    INTERPRETER_STEPS.ExportAllDeclaration = INTERPRETER_STEPS.EmptyStatement;

    INTERPRETER_STEPS.ExportNamedDeclaration = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        if(frame.state === 0 && frame.node.declaration != null) {
            frame.state = 1;
            machine.push(frame.node.declaration, frame.env);

            return null;
        }

        machine.complete(NORMAL);

        return null;
    };

    INTERPRETER_STEPS.ExportDefaultDeclaration = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var declaration = frame.node.declaration;

        if(frame.state === 0) {
            frame.state = 1;

            if(declaration.type === 'FunctionDeclaration') {
                machine.complete(NORMAL);

                return null;
            }

            if(declaration.type === 'ClassDeclaration') {
                machine.push(declaration, frame.env);

                return null;
            }

            frame.state = 2;

            if(!evaluateNamed(machine, declaration, frame.env, 'default'))
                return null;
        }

        if(frame.state === 2)
            frame.env.initialize('*default*', machine.value);

        machine.complete(NORMAL);

        return null;
    };

    /*
     * Interpreter.prototype.importModule
     * Loads, interprets and evaluates a module once (the runtime's module
     * registry, shared with compiled code), relative to this module's path.
     */
    Interpreter.prototype.importModule = function(specifier /*:string*/) /*:object*/ {
        var flags = this.flags;

        return runtime.importModule(specifier, function(source /*:string*/, record /*:object*/) /*:void*/ {
            var program = parse(source, { module: true, use: flags.use, ban: flags.ban })
                , interpreter, outcome;

            analyze(program, source);
            checkSupported(program.body, source, false, false);

            // Importing is synchronous here, so an imported module cannot wait.
            if(own(program.features, 'top-level-await'))
                throw inputError(UnsupportedError, "Top-level await in an imported module is not supported (CONTRACT.md §5)", source, 0, 1, 1);

            interpreter = new Interpreter(program, source, flags, record);
            outcome     = interpreter.runProgram();

            if(outcome.type === 'throw')
                throw outcome.value;
        }, this.module != null ? this.module.path : null);
    };

    /*
     * Interpreter.prototype.runProgram
     * Evaluates the program on a new Machine: a Completion, or a suspension
     * when a module awaits at its top level.
     */
    Interpreter.prototype.runProgram = function() /*:object*/ {
        var program = this.program
            , env     = new Env(program.sourceType === 'module' ? null : realmEnv())
            , machine = new Machine(this, program.sourceType === 'module' ? 'async' : null)
            , frame;

        env.strict     = program.strict || program.sourceType === 'module';
        env.hasThis    = true;
        env.thisValue  = program.sourceType === 'module' ? void null : global;
        env.isVarScope = true;
        env.globalVars = program.sourceType !== 'module';
        frame          = machine.pushStep(programStep, program, env);
        env.owner      = frame;
        this.machine   = machine;

        return machine.run();
    };

    // ---- 8k. Expressions ----

    INTERPRETER_STEPS.Identifier = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        machine.yieldValue(frame.env.lookup(frame.node.name));

        return null;
    };

    INTERPRETER_STEPS.ThisExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        machine.yieldValue(thisValue(frame.env));

        return null;
    };

    INTERPRETER_STEPS.NullLiteral = function(machine /*:Machine*/) /*:?object*/ {
        machine.yieldValue(null);

        return null;
    };

    INTERPRETER_STEPS.StringLiteral = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        machine.yieldValue(frame.node.value);

        return null;
    };

    INTERPRETER_STEPS.NumericLiteral = INTERPRETER_STEPS.StringLiteral;
    INTERPRETER_STEPS.BooleanLiteral = INTERPRETER_STEPS.StringLiteral;

    INTERPRETER_STEPS.BigIntLiteral = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        // R-BIGINT-1: interned runtime values (CONTRACT.md D5).
        machine.yieldValue(runtime.bigint(frame.node.value));

        return null;
    };

    INTERPRETER_STEPS.RegExpLiteral = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        // A new object each evaluation (§13.2.7.3); the pattern was checked before
        // the program ran (checkRegexLiteral).
        machine.yieldValue(createRegExp(frame.node.pattern, frame.node.flags, null));

        return null;
    };

    INTERPRETER_STEPS.TopicReference = function(machine /*:Machine*/) /*:?object*/ {
        machine.yieldValue(topicOf(machine));

        return null;
    };

    INTERPRETER_STEPS.DotAssignBase = function(machine /*:Machine*/) /*:?object*/ {
        machine.yieldValue(dotBaseOf(machine));

        return null;
    };

    /*
     * topicOf / dotBaseOf
     * The topic of the innermost pipe whose body is running (R-PIPE-1), and the
     * target value of the innermost `.=` whose chain is running (R-DOT-1). Pipe
     * bodies and `.=` chains cannot contain functions that use them, so the
     * frame is always on this machine's stack.
     */
    function topicOf(machine /*:Machine*/) /*:any*/ {
        for(var index = machine.stack.length - 1; index >= 0; --index) {
            var frame = machine.stack[index];

            if(frame.node.type === 'BinaryExpression' && frame.node.operator === '|>' && frame.state === 2)
                return frame.topic;
        }

        throw internalError("a topic reference outside a pipe body");
    }

    function dotBaseOf(machine /*:Machine*/) /*:any*/ {
        for(var index = machine.stack.length - 1; index >= 0; --index)
            if(machine.stack[index].dotReady === true)
                return machine.stack[index].dotBase;

        throw internalError("a '.=' base outside its chain");
    }

    INTERPRETER_STEPS.TemplateLiteral = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node;

        // R-TPL-1: each substitution goes through ToString (§13.2.8.6).
        if(frame.state === 0) {
            frame.state = 1;
            frame.index = 0;
            frame.text  = node.quasis[0].value.cooked;
        } else {
            frame.text += runtime.toString(machine.value) + node.quasis[++frame.index].value.cooked;
        }

        while(frame.index < node.expressions.length) {
            if(!evaluate(machine, node.expressions[frame.index], frame.env))
                return null;

            frame.text += runtime.toString(machine.value) + node.quasis[++frame.index].value.cooked;
        }

        machine.yieldValue(frame.text);

        return null;
    };

    /*
     * templateObject
     * GetTemplateObject (§13.2.8.4): one array of cooked strings, with `.raw`,
     * per call site, made the first time the site runs.
     */
    function templateObject(node /*:object*/) /*:Array*/ {
        var cooked = []
            , raw    = [];

        if(node.siteObject == null) {
            for(var index = 0; index < node.quasi.quasis.length; ++index) {
                var value = node.quasi.quasis[index].value;

                cooked.push(value.cooked == null ? void null : value.cooked);
                raw.push(value.raw);
            }

            node.siteObject = runtime.template(cooked, raw);
        }

        return node.siteObject;
    }

    INTERPRETER_STEPS.TaggedTemplateExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node;

        // R-TPL-2: the tag (a method keeps its `this`), the site's template
        // object, then the substitutions.
        if(!this.calleeReference(machine, frame, node.tag))
            return null;

        if(!argumentList(machine, frame, node.quasi.expressions))
            return null;

        machine.yieldValue(this.invokeCallee(frame, [templateObject(node)].concat(frame.args), node.tag));

        return null;
    };

    INTERPRETER_STEPS.ArrayExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var elements = frame.node.elements
            , element;

        // R-ARRAY-1 / R-SPREAD-1 (§13.2.4.1 ArrayAccumulation): holes advance the
        // length; a spread element appends what its iterator produces.
        if(frame.state === 0) {
            frame.state  = 1;
            frame.array  = [];
            frame.index  = 0;
            frame.length = 0;
        } else {
            arrayElement(frame, elements[frame.index++], machine.value);
        }

        elements: while(frame.index < elements.length) {
            element = elements[frame.index];

            if(element == null) {
                ++frame.length;
                ++frame.index;

                continue elements;
            }

            if(!evaluate(machine, element.type === 'SpreadElement' ? element.argument : element, frame.env))
                return null;

            arrayElement(frame, element, machine.value);
            ++frame.index;
        } // :elements

        frame.array.length = frame.length;
        machine.yieldValue(frame.array);

        return null;
    };

    /*
     * arrayElement
     * Adds an evaluated element (or spread) to the array being built.
     */
    function arrayElement(frame /*:object*/, element /*:object*/, value /*:any*/) /*:void*/ {
        var record;

        if(element.type !== 'SpreadElement') {
            frame.array[frame.length++] = value;

            return;
        }

        record = runtime.iterator(value);

        while(record.step())
            frame.array[frame.length++] = record.value;
    }

    INTERPRETER_STEPS.ObjectExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var properties = frame.node.properties
            , property, value;

        // R-OBJ-1 (§13.2.5.4): properties in source order. Methods get the object
        // as their home; `__proto__: v` sets the prototype (§B.3.1).
        if(frame.state === 0) {
            frame.state  = 1;
            frame.object = {};
            frame.home   = { object: frame.object, parent: Object.prototype };
            frame.index  = 0;
            frame.phase  = 0;
        }

        properties: while(frame.index < properties.length) {
            property = properties[frame.index];

            if(frame.phase === 0) {
                frame.phase = 1;

                if(property.type === 'SpreadElement') {
                    if(!evaluate(machine, property.argument, frame.env))
                        return null;
                } else if(property.computed) {
                    if(!evaluate(machine, property.key, frame.env))
                        return null;
                }
            }

            if(frame.phase === 1) {
                if(property.type === 'SpreadElement') {
                    runtime.copyData(frame.object, machine.value, null);
                    frame.phase = 0;
                    ++frame.index;

                    continue properties;
                }

                frame.key = property.computed ? runtime.toKey(machine.value) : propertyKey(property.key);

                if(property.type === 'ObjectMethod') {
                    this.objectMethod(frame, property);
                    frame.phase = 0;
                    ++frame.index;

                    continue properties;
                }

                frame.phase = 2;

                if(!(frame.key === '__proto__' && !property.computed && !property.shorthand ? evaluate(machine, property.value, frame.env) : evaluateNamed(machine, property.value, frame.env, frame.key)))
                    return null;
            }

            value = machine.value;

            if(!property.computed && !property.shorthand && frame.key === '__proto__') {
                frame.object = runtime.withPrototype(frame.object, value);
                frame.home.object = frame.object;

                if(value === null || value instanceof Object || typeof value === 'function')
                    frame.home.parent = value;
            } else {
                runtime.defineData(frame.object, frame.key, value);
            }

            frame.phase = 0;
            ++frame.index;
        } // :properties

        machine.yieldValue(frame.object);

        return null;
    };

    /*
     * Interpreter.prototype.objectMethod
     * A method, getter or setter of an object literal (§15.4.4
     * MethodDefinitionEvaluation): accessors are enumerable there.
     */
    Interpreter.prototype.objectMethod = function(frame /*:object*/, property /*:object*/) /*:void*/ {
        var kind = property.kind === 'get' ? 'getter' : property.kind === 'set' ? 'setter' : 'method'
            , fn   = this.makeFunction(property, frame.env, kind, frame.home, frame.key);

        if(kind === 'method')
            runtime.defineData(frame.object, frame.key, fn);
        else
            runtime.defineAccessor(frame.object, frame.key, kind === 'getter' ? fn : null, kind === 'setter' ? fn : null, true);
    };

    INTERPRETER_STEPS.FunctionExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node
            , env  = frame.env
            , fn;

        // A named function expression sees its own name, immutably (§15.2.5).
        if(node.id != null) {
            env = new Env(env);
            fn  = this.makeFunction(node, env, 'normal', null, null);
            env.declare(node.id.name, fn, 'sloppy');
        } else {
            fn = this.makeFunction(node, env, 'normal', null, frame.name);
        }

        machine.yieldValue(fn);

        return null;
    };

    INTERPRETER_STEPS.ArrowFunctionExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        machine.yieldValue(this.makeFunction(frame.node, frame.env, 'arrow', null, frame.name));

        return null;
    };

    INTERPRETER_STEPS.SequenceExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var expressions = frame.node.expressions;

        if(frame.state === 0) {
            frame.state = 1;
            frame.index = 0;
        }

        while(frame.index < expressions.length)
            if(!evaluate(machine, expressions[frame.index++], frame.env))
                return null;

        machine.yieldValue(machine.value);

        return null;
    };

    INTERPRETER_STEPS.ConditionalExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node;

        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, node.test, frame.env))
                return null;
        }

        if(frame.state === 1) {
            frame.state = 2;

            if(!evaluate(machine, machine.value ? node.consequent : node.alternate, frame.env))
                return null;
        }

        machine.yieldValue(machine.value);

        return null;
    };

    INTERPRETER_STEPS.LogicalExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node
            , left;

        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, node.left, frame.env))
                return null;
        }

        // R-LOGIC-1 (§13.13.1): the right side runs only when it decides the
        // value. With "use nan-nullish", NaN counts as nullish for `??`.
        if(frame.state === 1) {
            left = machine.value;

            if(node.operator === '&&' ? !left : node.operator === '||' ? !!left : !(left == null || (this.flags.use['nan-nullish'] && left !== left))) {
                machine.yieldValue(left);

                return null;
            }

            frame.state = 2;

            if(!evaluate(machine, node.right, frame.env))
                return null;
        }

        machine.yieldValue(machine.value);

        return null;
    };

    // ESX proposal (throw expressions): the operand's value is thrown as it is.
    INTERPRETER_STEPS.ThrowExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, frame.node.argument, frame.env))
                return null;
        }

        throw machine.value;
    };

    INTERPRETER_STEPS.UnaryExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node     = frame.node
            , argument = node.argument
            , value;

        if(node.operator === 'typeof')
            return this.typeofStep(machine, frame);

        if(node.operator === 'delete')
            return this.deleteStep(machine, frame);

        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, argument, frame.env))
                return null;
        }

        value = machine.value;

        switch(node.operator) {
            case '-': {
                value = -value
            } break;

            case '+': {
                value = +value
            } break;

            case '!': {
                value = !value
            } break;

            case '~': {
                value = ~value
            } break;

            case 'void': {
                value = void null
            } break;
        } // :switch node.operator

        machine.yieldValue(value);

        return null;
    };

    /*
     * Interpreter.prototype.typeofStep
     * typeof (§13.5.3.1): an unresolvable name is "undefined" rather than an
     * error; Symbols and BigInts report their types (runtime.typeOf); a host
     * object's member is tested natively, since a COM method cannot be read
     * into a value.
     */
    Interpreter.prototype.typeofStep = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var argument = frame.node.argument
            , type;

        if(argument.type === 'Identifier') {
            if(frame.env.find(argument.name) == null && !(argument.name in global))
                machine.yieldValue('undefined');
            else
                machine.yieldValue(runtime.typeOf(frame.env.lookup(argument.name)));

            return null;
        }

        if(argument.type === 'MemberExpression') {
            if(!memberReference(machine, frame, argument))
                return null;

            // A COM method keeps JScript's 'unknown' (runtime.typeOf, D28).
            if(isHost(frame.object) && !(frame.key instanceof PrivateName)) {
                type = typeof frame.object[runtime.toKey(frame.key)];
                machine.yieldValue(type);

                return null;
            }

            machine.yieldValue(runtime.typeOf(this.getMember(frame.env, frame.object, frame.key)));

            return null;
        }

        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, argument, frame.env))
                return null;
        }

        machine.yieldValue(runtime.typeOf(machine.value));

        return null;
    };

    /*
     * Interpreter.prototype.deleteStep
     * delete (§13.5.1.2): a member is deleted (strict code throws when it cannot
     * be); `delete super.x` is a ReferenceError; a sloppy `delete name` removes
     * only an implicit global or a `with` object's property; anything else is
     * evaluated and gives true.
     */
    Interpreter.prototype.deleteStep = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var argument = frame.node.argument
            , env, sub;

        switch(argument.type) {
            case 'MemberExpression': {
                if(!memberReference(machine, frame, argument))
                    return null;

                if(frame.object === SUPER)
                    throw new ReferenceError("Unsupported reference to 'super'");

                machine.yieldValue(deleteProperty(frame.object, runtime.toKey(frame.key), frame.env.strict));
            } break;

            case 'OptionalMemberExpression': {
                if(frame.state === 0) {
                    frame.state = 1;
                    sub = machine.push(argument, frame.env);
                    sub.forDelete = true;

                    return null;
                }

                machine.yieldValue(machine.value);
            } break;

            case 'Identifier': {
                env = frame.env.find(argument.name);

                if(env == null)
                    machine.yieldValue((argument.name in global) ? (own(realmEnv().varNames, '$' + argument.name) ? false : delete global[argument.name]) : true);
                else if(env.object != null)
                    machine.yieldValue(deleteProperty(env.object, argument.name, false));
                else
                    machine.yieldValue(false);
            } break;

            default: {
                if(frame.state === 0) {
                    frame.state = 1;

                    if(!evaluate(machine, argument, frame.env))
                        return null;
                }

                machine.yieldValue(true);
            } break;
        } // :switch argument.type

        return null;
    };

    INTERPRETER_STEPS.UpdateExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node     = frame.node
            , argument = node.argument
            , env      = frame.env
            , old, value;

        // R-UPDATE-1 (§13.4.2.1): ToNumeric of the old value, then the write.
        if(argument.type === 'CallExpression') {
            if(frame.state === 0) {
                frame.state = 1;

                if(!evaluate(machine, argument, env))
                    return null;
            }

            runtime.invalidTarget();
        }

        if(argument.type === 'Identifier') {
            old = +env.lookup(argument.name);
            value = node.operator === '++' ? old + 1 : old - 1;
            env.assign(argument.name, value, env.strict);
        } else {
            if(!memberReference(machine, frame, argument))
                return null;

            old = +this.getMember(env, frame.object, frame.key);
            value = node.operator === '++' ? old + 1 : old - 1;
            this.putMember(env, frame.object, frame.key, value);
        }

        machine.yieldValue(node.prefix ? value : old);

        return null;
    };

    INTERPRETER_STEPS.BinaryExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node;

        // R-PIPE-1: the head once, bound as the topic, then the body.
        if(node.operator === '|>') {
            if(frame.state === 0) {
                frame.state = 1;

                if(!evaluate(machine, node.left, frame.env))
                    return null;
            }

            if(frame.state === 1) {
                frame.topic = machine.value;
                frame.state = 2;

                if(!evaluate(machine, node.right, frame.env))
                    return null;
            }

            machine.yieldValue(machine.value);

            return null;
        }

        // `#x in o` (§13.10.1): a private brand check.
        if(node.left.type === 'PrivateName') {
            if(frame.state === 0) {
                frame.state = 1;

                if(!evaluate(machine, node.right, frame.env))
                    return null;
            }

            machine.yieldValue(runtime.privHas(machine.value, privateNameOf(frame.env, node.left.id.name)));

            return null;
        }

        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, node.left, frame.env))
                return null;
        }

        if(frame.state === 1) {
            frame.left  = machine.value;
            frame.state = 2;

            if(!evaluate(machine, node.right, frame.env))
                return null;
        }

        machine.yieldValue(this.binaryOperation(node.operator, frame.left, machine.value));

        return null;
    };

    /*
     * Interpreter.prototype.binaryOperation
     * ApplyStringOrNumericBinaryOperator and the relational and equality
     * operators (§13.15.3, §13.10, §13.11): JScript's own operators, with `**`
     * through the captured Math.pow, `in` with property keys, and instanceof
     * honoring Symbol.hasInstance (§13.10.2 InstanceofOperator).
     */
    Interpreter.prototype.binaryOperation = function(operator /*:string*/, left /*:any*/, right /*:any*/) /*:any*/ {
        switch(operator) {
            case '+': {
                return left + right
            } break;

            case '-': {
                return left - right
            } break;

            case '*': {
                return left * right
            } break;

            case '/': {
                return left / right
            } break;

            case '%': {
                return left % right
            } break;

            case '**': {
                return runtime.pow(left, right)
            } break;

            case '<<': {
                return left << right
            } break;

            case '>>': {
                return left >> right
            } break;

            case '>>>': {
                return left >>> right
            } break;

            case '&': {
                return left & right
            } break;

            case '|': {
                return left | right
            } break;

            case '^': {
                return left ^ right
            } break;

            case '==': {
                return left == right
            } break;

            case '!=': {
                return left != right
            } break;

            case '===': {
                return left === right
            } break;

            case '!==': {
                return left !== right
            } break;

            case '<': {
                return left < right
            } break;

            case '>': {
                return left > right
            } break;

            case '<=': {
                return left <= right
            } break;

            case '>=': {
                return left >= right
            } break;

            case 'in': {
                if(!(right instanceof Object) && typeof right !== 'function' && !isHost(right))
                    throw new TypeError("Cannot use 'in' operator to search for '" + runtime.toString(left) + "' in " + right);

                return runtime.toKey(left) in right
            } break;

            case 'instanceof': {
                return this.instanceOf(left, right)
            } break;
        } // :switch operator

        throw internalError("unknown binary operator " + operator);
    };

    Interpreter.prototype.instanceOf = function(value /*:any*/, target /*:any*/) /*:boolean*/ {
        return runtime.instanceOf(value, target);
    };

    INTERPRETER_STEPS.AssignmentExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node     = frame.node
            , left     = node.left
            , operator = node.operator
            , env      = frame.env
            , old, value;

        // Destructuring assignment (§13.15.5): the value is the right side's.
        if(left.type === 'ObjectPattern' || left.type === 'ArrayPattern') {
            if(frame.state === 0) {
                frame.state = 1;

                if(!evaluate(machine, node.right, env))
                    return null;
            }

            if(frame.state === 1) {
                frame.state  = 2;
                frame.result = machine.value;

                if(!this.bindPattern(machine, left, frame.result, env, 'assign'))
                    return null;
            }

            machine.yieldValue(frame.result);

            return null;
        }

        // `f() = v` calls f, then throws (GRAMMAR.md §8, as Node does).
        if(left.type === 'CallExpression' && (!isCallTarget(left) || operator === '.=')) {
            if(frame.state === 0) {
                frame.state = 1;

                if(!evaluate(machine, left, env))
                    return null;
            }

            runtime.invalidTarget();
        }

        // R-ASSIGN-2: `object.m(args) = v` assigns through a host object's
        // parameterized property; any other base is called, then throws.
        if(left.type === 'CallExpression') {
            if(frame.state === 0) {
                if(!memberReference(machine, frame, left.callee))
                    return null;

                frame.state  = 1;
                frame.target = runtime.callTarget(frame.object, frame.key);
            }

            if(frame.state === 1) {
                if(!argumentList(machine, frame, left.arguments))
                    return null;

                frame.state = 2;

                if(!frame.target.host) {
                    this.call(frame.target.method, frame.object, frame.args, left.callee);
                    runtime.invalidTarget();
                }

                frame.target.args = frame.args;

                if(operator !== '=') {
                    frame.old = runtime.hostRead(frame.target);

                    if((operator === '&&=' && !frame.old) || (operator === '||=' && frame.old) || (operator === '??=' && frame.old != null)) {
                        machine.yieldValue(frame.old);

                        return null;
                    }
                }

                if(!evaluate(machine, node.right, env))
                    return null;
            }

            value = machine.value;

            if(operator !== '=' && operator !== '&&=' && operator !== '||=' && operator !== '??=')
                value = this.binaryOperation(operator.slice(0, -1), frame.old, value);

            machine.yieldValue(runtime.hostPut(frame.target, value));

            return null;
        }

        // R-ASSIGN-1 (§13.15.2): the target's reference, then for compound
        // operators its value — logical ones stop here when they can — then the
        // right side, then the write.
        if(frame.state === 0) {
            if(left.type === 'MemberExpression' && !memberReference(machine, frame, left))
                return null;

            frame.state = 1;

            if(operator !== '=') {
                old = left.type === 'Identifier' ? env.lookup(left.name) : this.getMember(env, frame.object, frame.key);
                frame.old = old;

                if((operator === '&&=' && !old) || (operator === '||=' && old) || (operator === '??=' && old != null)) {
                    machine.yieldValue(old);

                    return null;
                }

                // R-DOT-1: the chain on the right starts from the target's value.
                if(operator === '.=') {
                    frame.dotBase  = old;
                    frame.dotReady = true;
                }
            }

            // `=` and the logical forms name an anonymous function after the name
            // they assign (§13.15.2 step 1.c, 5.c).
            if(left.type === 'Identifier' && (operator === '=' || operator === '&&=' || operator === '||=' || operator === '??=')) {
                if(!evaluateNamed(machine, node.right, env, left.name))
                    return null;
            } else if(!evaluate(machine, node.right, env)) {
                return null;
            }
        }

        value = machine.value;
        frame.dotReady = false;

        if(operator !== '=' && operator !== '.=' && operator !== '&&=' && operator !== '||=' && operator !== '??=')
            value = this.binaryOperation(operator.slice(0, -1), frame.old, value);

        if(left.type === 'Identifier')
            env.assign(left.name, value, env.strict);
        else
            this.putMember(env, frame.object, frame.key, value);

        machine.yieldValue(value);

        return null;
    };

    INTERPRETER_STEPS.MemberExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        if(!memberReference(machine, frame, frame.node))
            return null;

        machine.yieldValue(this.getMember(frame.env, frame.object, frame.key));

        return null;
    };

    /*
     * Interpreter.prototype.methodValue
     * The callee value of an evaluated member (machine.receiver is its `this`):
     * runtime.HOST for a host object's method, which is called by name.
     */
    Interpreter.prototype.methodValue = function(machine /*:Machine*/, frame /*:object*/) /*:any*/ {
        this.methodOf(frame, frame.object, frame.key);
        machine.receiver    = frame.self;
        machine.receiverKey = frame.hostKey;

        return frame.fn;
    };

    /*
     * Interpreter.prototype.methodOf
     * Sets frame.fn and frame.self for a call of a member reference: a `super`
     * method gets this function's `this`; a host object's method is runtime.HOST,
     * called by name (frame.hostKey).
     */
    Interpreter.prototype.methodOf = function(frame /*:object*/, object /*:any*/, key /*:any*/) /*:void*/ {
        frame.hostKey = null;

        if(object === SUPER) {
            frame.fn   = this.getMember(frame.env, SUPER, key);
            frame.self = thisValue(frame.env);

            return;
        }

        frame.self = object;

        if(key instanceof PrivateName) {
            frame.fn = runtime.privGet(object, key);

            return;
        }

        if(isHost(object)) {
            frame.fn      = runtime.HOST;
            frame.hostKey = runtime.toKey(key);

            return;
        }

        frame.fn = getV(object, typeof key === 'string' ? key : runtime.toKey(key));
    };

    /*
     * Interpreter.prototype.calleeReference
     * The callee of a call and the `this` it gets (§13.3.6.1 EvaluateCall): a
     * member's object, whose method is read now, before the arguments; a `with`
     * object for a name found on it; otherwise undefined. A parenthesized
     * optional chain keeps the object it read from. Resumable; true once
     * frame.fn and frame.self are set.
     */
    Interpreter.prototype.calleeReference = function(machine /*:Machine*/, frame /*:object*/, callee /*:object*/) /*:boolean*/ {
        var env, sub;

        if(frame.calleeState === 2)
            return true;

        if(callee.type === 'MemberExpression') {
            if(!memberReference(machine, frame, callee))
                return false;

            this.methodOf(frame, frame.object, frame.key);
            frame.calleeState = 2;

            return true;
        }

        if(frame.calleeState !== 1) {
            frame.calleeState = 1;
            frame.hostKey     = null;

            if(callee.type === 'Identifier') {
                env = frame.env.find(callee.name);
                frame.self = env != null && env.object != null ? env.object : void null;
                frame.fn   = frame.env.lookup(callee.name);
                frame.calleeState = 2;

                return true;
            }

            if(callee.type === 'OptionalMemberExpression' || callee.type === 'OptionalCallExpression') {
                machine.receiver    = void null;
                machine.receiverKey = null;
                sub = machine.push(callee, frame.env);
                sub.wantThis = true;

                return false;
            }

            if(!evaluate(machine, callee, frame.env))
                return false;

            frame.fn   = machine.value;
            frame.self = void null;
            frame.calleeState = 2;

            return true;
        }

        // A pushed chain finished: its value, and the object it was read from.
        frame.fn      = machine.value;
        frame.self    = machine.receiver;
        frame.hostKey = machine.receiverKey;
        frame.calleeState = 2;

        return true;
    };

    /*
     * Interpreter.prototype.invokeCallee
     * Calls what calleeReference found.
     */
    Interpreter.prototype.invokeCallee = function(frame /*:object*/, args /*:Array*/, callee /*:object*/) /*:any*/ {
        if(frame.fn === runtime.HOST)
            return hostInvoke(frame.self, frame.hostKey, args);

        return this.call(frame.fn, frame.self, args, callee);
    };

    /*
     * argumentList
     * ArgumentListEvaluation (§13.3.8.1), resumable: evaluates `list` into
     * frame.args, spreading iterables (R-SPREAD-1). True once done.
     */
    function argumentList(machine /*:Machine*/, frame /*:object*/, list /*:Array*/) /*:boolean*/ {
        var argument;

        if(frame.args == null) {
            frame.args     = [];
            frame.argIndex = 0;
        } else if(frame.argPending) {
            frame.argPending = false;
            addArgument(frame.args, list[frame.argIndex++], machine.value);
        }

        while(frame.argIndex < list.length) {
            argument = list[frame.argIndex];

            if(!evaluate(machine, argument.type === 'SpreadElement' ? argument.argument : argument, frame.env)) {
                frame.argPending = true;

                return false;
            }

            addArgument(frame.args, argument, machine.value);
            ++frame.argIndex;
        }

        return true;
    }

    function addArgument(args /*:Array*/, argument /*:object*/, value /*:any*/) /*:void*/ {
        var record;

        if(argument.type !== 'SpreadElement') {
            args.push(value);

            return;
        }

        record = runtime.iterator(value);

        while(record.step())
            args.push(record.value);
    }

    var nativeEval = global.eval;

    INTERPRETER_STEPS.CallExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node;

        if(node.callee.type === 'Super')
            return this.superCall(machine, frame);

        // R-CALL-1: the callee and its `this`, then the arguments, then the call.
        if(!this.calleeReference(machine, frame, node.callee))
            return null;

        if(!argumentList(machine, frame, node.arguments))
            return null;

        // A direct eval runs in this scope (§19.2.1.1 PerformEval).
        if(node.callee.type === 'Identifier' && node.callee.name === 'eval' && frame.fn === nativeEval) {
            machine.yieldValue(this.directEval(frame.env, frame.args));

            return null;
        }

        machine.yieldValue(this.invokeCallee(frame, frame.args, node.callee));

        return null;
    };

    INTERPRETER_STEPS.NewExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node;

        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, node.callee, frame.env))
                return null;
        }

        if(frame.state === 1) {
            frame.fn    = machine.value;
            frame.state = 2;
        }

        // R-NEW-1 (§13.3.5.1.1): the arguments, then the constructor check.
        if(!argumentList(machine, frame, node.arguments))
            return null;

        machine.yieldValue(this.construct(frame.fn, frame.args, frame.fn, node.callee));

        return null;
    };

    /*
     * chainLink
     * Evaluates the object or callee of an optional-chain link: an inner link of
     * the same chain is pushed as part of it (§13.3.9.1 OptionalChain).
     */
    function chainLink(machine /*:Machine*/, frame /*:object*/, child /*:object*/, wantThis /*:boolean*/) /*:boolean*/ {
        var sub;

        if(child.type === 'OptionalMemberExpression' || child.type === 'OptionalCallExpression') {
            machine.receiver    = void null;
            machine.receiverKey = null;
            sub = machine.push(child, frame.env);
            sub.inChain  = !child.parenthesized;
            sub.wantThis = wantThis;

            return false;
        }

        return evaluate(machine, child, frame.env);
    }

    /*
     * chainBroken
     * A link found a null or undefined base after `?.`: the whole chain is
     * undefined (true for `delete`), and nothing after it runs.
     */
    function chainBroken(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        machine.receiver    = void null;
        machine.receiverKey = null;
        machine.yieldValue(frame.inChain ? CHAIN_BROKEN : (frame.forDelete ? true : void null));

        return null;
    }

    INTERPRETER_STEPS.OptionalMemberExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node
            , object, key;

        // R-OPT-1 (§13.3.9).
        if(frame.state === 0) {
            frame.state = 1;

            if(!chainLink(machine, frame, node.object, false))
                return null;
        }

        if(frame.state === 1) {
            object = machine.value;

            if(object === CHAIN_BROKEN || (node.optional && object == null))
                return chainBroken(machine, frame);

            frame.object = object;
            frame.state  = 2;

            if(node.property.type === 'PrivateName')
                machine.value = privateNameOf(frame.env, node.property.id.name);
            else if(!node.computed)
                machine.value = node.property.name;
            else if(!evaluate(machine, node.property, frame.env))
                return null;
        }

        key = machine.value;

        if(frame.forDelete) {
            machine.yieldValue(deleteProperty(frame.object, runtime.toKey(key), frame.env.strict));

            return null;
        }

        if(frame.wantThis) {
            frame.key = key;
            machine.yieldValue(this.methodValue(machine, frame));

            return null;
        }

        machine.yieldValue(this.getMember(frame.env, frame.object, key));

        return null;
    };

    INTERPRETER_STEPS.OptionalCallExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node   = frame.node
            , callee = node.callee
            , value;

        if(frame.state === 0) {
            frame.state = 1;
            frame.memberCallee = callee.type === 'MemberExpression';

            if(!frame.memberCallee && !chainLink(machine, frame, callee, true))
                return null;
        }

        if(frame.state === 1) {
            if(frame.memberCallee) {
                if(!memberReference(machine, frame, callee))
                    return null;

                this.methodOf(frame, frame.object, frame.key);
            } else if(callee.type === 'OptionalMemberExpression' || callee.type === 'OptionalCallExpression') {
                frame.fn      = machine.value;
                frame.self    = machine.receiver;
                frame.hostKey = machine.receiverKey;
            } else {
                frame.fn      = machine.value;
                frame.self    = void null;
                frame.hostKey = null;
            }

            if(frame.fn === CHAIN_BROKEN || (node.optional && frame.fn == null))
                return chainBroken(machine, frame);

            frame.state = 2;
        }

        if(!argumentList(machine, frame, node.arguments))
            return null;

        value = this.invokeCallee(frame, frame.args, callee);

        // A call's value has no `this` of its own for a call that follows.
        machine.receiver    = void null;
        machine.receiverKey = null;
        machine.yieldValue(value);

        return null;
    };

    INTERPRETER_STEPS.YieldExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node = frame.node;

        if(frame.state === 0) {
            frame.state = 1;

            if(node.argument == null)
                machine.value = void null;
            else if(!evaluate(machine, node.argument, frame.env))
                return null;
        }

        if(node.delegate)
            return this.delegateStep(machine, frame);

        // §15.5.5 Yield: suspend with the value; next(v) resumes with v. In an
        // async generator the runtime awaits the value first, and a return(v)
        // resumption awaits v before returning (§27.6.3.8).
        if(frame.state === 1) {
            frame.state = 2;

            if(machine.coroutine === 'async-generator')
                frame.handler = asyncYieldResumed;

            return { suspend: 'yield', value: machine.value };
        }

        if(frame.state === 2) {
            frame.handler = null;
            machine.yieldValue(machine.value);

            return null;
        }

        machine.pending = new Completion('return', machine.value, null);

        return null;
    };

    function asyncYieldResumed(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var completion = machine.pending;

        frame.handler = null;

        if(completion.type !== 'return')
            return null;

        machine.pending = null;
        frame.state     = 3;

        return { suspend: 'await', value: completion.value };
    }

    /*
     * getMethod
     * GetMethod (§7.3.10): undefined and null are "no method".
     */
    function getMethod(object /*:any*/, key /*:string*/) /*:?function*/ {
        var method = layerGet(object, key);

        if(method == null)
            return null;

        if(typeof method !== 'function')
            throw new TypeError("'" + key + "' is not a function");

        return method;
    }

    /*
     * Interpreter.prototype.delegateStep
     * yield* (§15.5.5 steps 4-7): each request the generator receives goes to
     * the inner iterator, and each of its results is passed on as it is (an
     * async generator passes its value on, unawaited). States: 10 send the
     * received completion, 11 read the inner result, 12 suspended, 13 an async
     * close awaited, 14 a return value awaited, 15 a return resumption awaited.
     */
    Interpreter.prototype.delegateStep = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var isAsync = machine.coroutine === 'async-generator'
            , record, received, inner, method, value;

        if(frame.state === 1) {
            frame.record   = isAsync ? runtime.asyncIterator(machine.value) : runtime.iterator(machine.value);
            frame.received = new Completion('normal', void null, null);
            frame.state    = 10;
        }

        record = frame.record;

        delegation: while(true) {
            if(frame.state === 12) {
                frame.handler  = null;
                frame.received = new Completion('normal', machine.value, null);
                frame.state    = 10;
            }

            if(frame.state === 15) {
                frame.handler  = null;
                frame.received = new Completion('return', machine.value, null);
                frame.state    = 10;
            }

            if(frame.state === 13) {
                if(!(machine.value instanceof Object))
                    throw new TypeError("Iterator result is not an object");

                throw new TypeError("The iterator does not provide a 'throw' method");
            }

            if(frame.state === 14) {
                machine.pending = new Completion('return', machine.value, null);

                return null;
            }

            if(frame.state === 10) {
                received = frame.received;
                frame.returning = false;

                if(received.type === 'normal') {
                    inner = this.call(record.next, record.iterator, [received.value], null);
                } else if(received.type === 'throw') {
                    method = getMethod(record.iterator, 'throw');

                    if(method == null) {
                        // Close the inner iterator, then a TypeError (step 7.b.iii).
                        method = getMethod(record.iterator, 'return');

                        if(method != null && isAsync) {
                            frame.state = 13;

                            return { suspend: 'await', value: this.call(method, record.iterator, [], null) };
                        }

                        if(method != null && !(this.call(method, record.iterator, [], null) instanceof Object))
                            throw new TypeError("Iterator result is not an object");

                        throw new TypeError("The iterator does not provide a 'throw' method");
                    }

                    inner = this.call(method, record.iterator, [received.value], null);
                } else {
                    method = getMethod(record.iterator, 'return');

                    if(method == null) {
                        if(isAsync) {
                            frame.state = 14;

                            return { suspend: 'await', value: received.value };
                        }

                        machine.pending = received;

                        return null;
                    }

                    inner = this.call(method, record.iterator, [received.value], null);
                    frame.returning = true;
                }

                frame.state = 11;

                if(isAsync)
                    return { suspend: 'await', value: inner };

                machine.value = inner;
            }

            // State 11: the inner result.
            inner = machine.value;

            if(!(inner instanceof Object))
                throw new TypeError("Iterator result " + inner + " is not an object");

            if(layerGet(inner, 'done')) {
                value = layerGet(inner, 'value');

                if(!frame.returning) {
                    machine.yieldValue(value);

                    return null;
                }

                if(isAsync) {
                    frame.state = 14;

                    return { suspend: 'await', value: value };
                }

                machine.pending = new Completion('return', value, null);

                return null;
            }

            frame.state   = 12;
            frame.handler = delegateResumed;

            return { suspend: 'yield', value: isAsync ? layerGet(inner, 'value') : inner, raw: true };
        } // :delegation
    };

    /*
     * delegateResumed / delegateUnwrapped
     * throw() or return() while delegating: becomes the received completion. An
     * async generator awaits a return value first; if that rejects, the
     * rejection is what the inner iterator receives (§27.6.3.8).
     */
    function delegateResumed(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var completion = machine.pending;

        machine.pending = null;
        frame.handler   = null;

        if(completion.type === 'return' && machine.coroutine === 'async-generator') {
            frame.state   = 15;
            frame.handler = delegateUnwrapped;

            return { suspend: 'await', value: completion.value };
        }

        frame.received = completion;
        frame.state    = 10;

        return null;
    }

    function delegateUnwrapped(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        frame.handler   = null;
        frame.received  = machine.pending;
        machine.pending = null;
        frame.state     = 10;

        return null;
    }

    INTERPRETER_STEPS.AwaitExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        // R-ASYNC-1 (§27.7.5.3 Await): the driver resolves the value and resumes
        // with the result, or throws the reason here.
        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, frame.node.argument, frame.env))
                return null;
        }

        if(frame.state === 1) {
            frame.state = 2;

            return { suspend: 'await', value: machine.value };
        }

        machine.yieldValue(machine.value);

        return null;
    };

    INTERPRETER_STEPS.MetaProperty = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var record = this.module;

        // R-META-1: new.target of the enclosing function; import.meta of this module.
        if(frame.node.meta.name === 'new') {
            machine.yieldValue(thisEnvOf(frame.env).newTarget);

            return null;
        }

        if(record.meta == null) {
            record.meta = runtime.withPrototype({}, null);
            record.meta.url = record.path;
        }

        machine.yieldValue(record.meta);

        return null;
    };

    INTERPRETER_STEPS.ImportExpression = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var interpreter = this
            , specifier;

        if(frame.state === 0) {
            frame.state = 1;

            if(!evaluate(machine, frame.node.source, frame.env))
                return null;
        }

        // import() (§13.3.10.1): a promise for the namespace; failures reject it.
        specifier = machine.value;
        machine.yieldValue(PromiseFunction['try'](function() {
            return interpreter.importModule(runtime.toString(specifier));
        }));

        return null;
    };

    /*
     * Interpreter.prototype.directEval / indirectEval
     * PerformEval (§19.2.1.1). A direct call runs the code in the caller's
     * scope; an indirect one — any other call of the global eval — in the
     * global scope, with `this` the global object. Either way the code's
     * lexical names get an environment of their own; its vars and functions
     * go to the caller's var environment (direct) or the global object
     * (indirect), unless the code is strict, which keeps them in its own
     * (EvalDeclarationInstantiation, §19.2.1.3).
     */
    Interpreter.prototype.directEval = function(env /*:Env*/, args /*:Array*/) /*:any*/ {
        var source = args[0]
            , lexEnv;

        if(typeof source !== 'string')
            return source;

        lexEnv = new Env(env);

        return this.evalCode(source, lexEnv, env.strict, varEnvOf(env));
    };

    Interpreter.prototype.indirectEval = function(source /*:any*/) /*:any*/ {
        var lexEnv;

        if(typeof source !== 'string')
            return source;

        lexEnv = new Env(realmEnv());
        lexEnv.strict     = false;
        lexEnv.hasThis    = true;
        lexEnv.thisValue  = global;
        lexEnv.isVarScope = true;
        lexEnv.globalVars = true;

        return this.evalCode(source, lexEnv, false, lexEnv);
    };

    /*
     * evalVarClash
     * Whether a var of sloppy eval code would hoist over a lexical binding of
     * the same name (EvalDeclarationInstantiation step 3): one in an environment
     * between the eval and its var environment, other than a `with` object or a
     * catch parameter (§B.3.4), or a global lexical one when the vars go to the
     * global object.
     */
    function evalVarClash(name /*:string*/, lexEnv /*:Env*/, varEnv /*:Env*/) /*:boolean*/ {
        var key = '$' + name;

        for(var env = lexEnv; env != null; env = env.parent) {
            if(env === varEnv)
                return (env.lexical != null && own(env.lexical, key)) || (!!varEnv.globalVars && own(realmEnv().values, key));

            if(env.object == null && !env.isCatch && own(env.values, key))
                return true;
        }

        return false;
    }

    /*
     * Interpreter.prototype.evalCode
     * The shared work of both evals: parse and check the code, declare its
     * names, and run it to its completion value.
     */
    Interpreter.prototype.evalCode = function(source /*:string*/, lexEnv /*:Env*/, strict /*:boolean*/, varEnv /*:Env*/) /*:any*/ {
        var use = strict ? { strict: true } : {}
            , program, interpreter, machine, frame, outcome, binding;

        program = parse(source, { module: false, use: use, ban: {} });
        analyze(program, source);
        checkSupported(program.body, source, false, false);
        interpreter = new Interpreter(program, source, this.flags, this.module);
        lexEnv.strict = strict || program.strict;

        if(lexEnv.strict) {
            lexEnv.isVarScope = true;
            lexEnv.globalVars = false;
            varEnv = lexEnv;
        }

        bindings: for(var key in program.scope.bindings) {
            if(!own(program.scope.bindings, key))
                continue bindings;

            binding = program.scope.bindings[key];

            // A sloppy eval's var may not hoist over a like-named lexical binding
            // (§19.2.1.3 step 3); a name only Annex B functions declare is left
            // unhoisted instead (§B.3.2.3), the functions staying in their blocks.
            if(!lexEnv.strict && !binding.isLexical() && evalVarClash(binding.name, lexEnv, varEnv)) {
                if(binding.annexBNodes == null)
                    throw inputError(SyntaxError, "Identifier '" + binding.name + "' has already been declared", source, binding.node.start, binding.node.line, binding.node.column);

                for(var item = 0; item < binding.annexBNodes.length; ++item)
                    binding.annexBNodes[item].annexB = null;

                continue bindings;
            }

            if(binding.isLexical())
                lexEnv.declare(binding.name, runtime.UNINIT, binding.kind === 'const' || binding.kind === 'class-name');
            else if(varEnv.globalVars && !(binding.name in global))
                global[binding.name] = void null;
            else if(!varEnv.globalVars && !own(varEnv.values, key))
                varEnv.declare(binding.name, void null, false);
        } // :bindings

        for(var index = 0; index < program.body.length; ++index) {
            var node = program.body[index];

            if(node.type !== 'FunctionDeclaration')
                continue;

            if(varEnv.globalVars)
                global[node.id.name] = interpreter.makeFunction(node, lexEnv, 'normal', null);
            else
                varEnv.values['$' + node.id.name] = interpreter.makeFunction(node, lexEnv, 'normal', null);
        }

        machine = new Machine(interpreter, null);
        frame   = machine.pushStep(statementsStep, program, lexEnv);
        frame.list   = program.body;
        lexEnv.owner = frame;
        outcome = machine.run();

        if(outcome.type === 'throw')
            throw outcome.value;

        return outcome.value === EMPTY ? void null : outcome.value;
    };

    // ---- 8l. Classes (§15.7) ----

    // The heritage of a class without `extends`.
    var NO_HERITAGE = { toString: function() { return '[baseline no heritage]'; } };

    INTERPRETER_STEPS.ClassExpression = classStep;

    /*
     * classStep
     * ClassDefinitionEvaluation (§15.7.14). States: 0 the heritage, in the class
     * scope; 1 the constructor and prototype; 2 the elements in order — methods
     * and accessors defined, computed keys evaluated, fields collected; 3 the
     * class binding, then static fields and static blocks in order. The value
     * is the class.
     */
    function classStep(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var node    = frame.node
            , members = node.body.body
            , member, key, entry, heritage, value;

        // ESX proposal (decorators): the class decorators come before the heritage.
        if(frame.state === 0) {
            if(!decoratorList(machine, frame, node.decorators || [], frame.env, 'classDecorators'))
                return null;

            frame.state    = 1;
            frame.classEnv = this.classEnv(node, frame.env);

            if(node.superClass == null)
                machine.value = NO_HERITAGE;
            else if(!evaluate(machine, node.superClass, frame.classEnv))
                return null;
        }

        if(frame.state === 1) {
            heritage = machine.value;
            this.classConstructor(frame, node, heritage);
            frame.state = 2;
            frame.index = 0;
            frame.phase = 0;

            if(classDecorated(node)) {
                frame.decoration = runtime.decorations(frame.classDecorators, frame.F, heritage === NO_HERITAGE ? null : heritage, node.id != null ? node.id.name : (frame.name ? frame.name : void null));
                frame.F[CODE].fields.decoration = frame.decoration;
            }
        }

        if(frame.state === 2) {
            elements: while(frame.index < members.length) {
                member = members[frame.index];

                if(member.type === 'StaticBlock' || (member.type === 'ClassMethod' && member.kind === 'constructor')) {
                    if(member.type === 'StaticBlock')
                        frame.statics.push(member);

                    ++frame.index;

                    continue elements;
                }

                // An element's decorators are evaluated before its computed key.
                if(frame.phase === 0) {
                    if(!decoratorList(machine, frame, member.decorators || [], frame.classEnv, 'memberDecorators'))
                        return null;

                    frame.phase = 1;

                    if(member.computed && !evaluate(machine, member.key, frame.classEnv))
                        return null;
                }

                if(member.computed)
                    key = runtime.toKey(machine.value);
                else if(member.key.type === 'PrivateName')
                    key = privateNameOf(frame.classEnv, member.key.id.name);
                else
                    key = propertyKey(member.key);

                this.classElement(frame, member, key, frame.memberDecorators);
                frame.memberDecorators = null;
                frame.phase = 0;
                ++frame.index;
            } // :elements

            frame.state = 3;
        }

        // Decorators apply before the static elements; inside the body the class's
        // name is the class decorators' result (R16).
        if(frame.decoration != null)
            frame.decoration.apply();

        if(node.id != null)
            frame.classEnv.initialize(node.id.name, frame.decoration != null ? frame.decoration.Class : frame.F);

        for(var index = 0; index < frame.statics.length; ++index) {
            entry = frame.statics[index];

            if(isArray(entry))
                runtime.defineField(frame.F, entry[0], entry[1], entry[2], entry[3], entry[4]);
            else
                this.staticBlock(entry, frame.classEnv, frame.F, frame.staticHome);
        }

        value = frame.decoration != null ? frame.decoration.finish() : frame.F;
        machine.yieldValue(value);

        return null;
    }

    /*
     * decoratorList
     * Evaluates a list of decorator expressions in order into frame[field],
     * resuming where an expression suspended the machine. Returns false while
     * one is being evaluated.
     */
    function decoratorList(machine /*:Machine*/, frame /*:object*/, list /*:Array*/, env /*:Env*/, field /*:string*/) /*:boolean*/ {
        if(frame[field] == null)
            frame[field] = [];

        while(frame[field].length < list.length) {
            if(frame.decoratorPending) {
                frame.decoratorPending = false;
                frame[field].push(machine.value);

                continue;
            }

            frame.decoratorPending = true;

            if(!evaluate(machine, list[frame[field].length], env))
                return false;
        }

        return true;
    }

    /*
     * classDecorated
     * Whether a class or any of its elements has decorators.
     */
    function classDecorated(node /*:object*/) /*:boolean*/ {
        var members = node.body.body;

        if(node.decorators && node.decorators.length)
            return true;

        for(var index = 0; index < members.length; ++index)
            if(members[index].decorators && members[index].decorators.length)
                return true;

        return false;
    }

    /*
     * Interpreter.prototype.classEnv
     * The class scope (§15.7.14 steps 1-6): the inner, immutable class name in
     * its TDZ, and a new PrivateName for each private name the body declares.
     */
    Interpreter.prototype.classEnv = function(node /*:object*/, outer /*:Env*/) /*:Env*/ {
        var env     = new Env(outer)
            , names   = {}
            , members = node.body.body
            , name;

        env.strict = true;

        if(node.id != null)
            env.declare(node.id.name, runtime.UNINIT, true);

        for(var index = 0; index < members.length; ++index) {
            if(members[index].key == null || members[index].key.type !== 'PrivateName')
                continue;

            name = members[index].key.id.name;

            if(!own(names, '$' + name))
                names['$' + name] = runtime.privateName(name);
        }

        env.privateNames = names;

        return env;
    };

    /*
     * Interpreter.prototype.classConstructor
     * The constructor and the prototype links (§15.7.14 steps 5-18): the
     * heritage must be a constructor or null; the class's prototype inherits
     * its prototype, and its methods' home objects record where `super` looks.
     */
    Interpreter.prototype.classConstructor = function(frame /*:object*/, node /*:object*/, heritage /*:any*/) /*:void*/ {
        var members = node.body.body
            , ctor    = null
            , protoParent, constructorParent, F, code;

        for(var index = 0; index < members.length; ++index)
            if(members[index].type === 'ClassMethod' && members[index].kind === 'constructor')
                ctor = members[index];

        if(heritage === NO_HERITAGE) {
            protoParent       = Object.prototype;
            constructorParent = Function.prototype;
        } else if(heritage === null) {
            protoParent       = null;
            constructorParent = Function.prototype;
        } else {
            if(typeof heritage !== 'function' || heritage[NOT_CONSTRUCTOR] === true)
                throw new TypeError("Class extends value " + heritage + " is not a constructor or null");

            protoParent = layerGet(heritage, 'prototype');

            if(protoParent !== null && !(protoParent instanceof Object))
                throw new TypeError("Class extends value does not have valid prototype property " + protoParent);

            constructorParent = heritage;
        }

        F    = ctor != null ? this.makeFunction(ctor, frame.classEnv, 'constructor', null) : this.defaultConstructorFunction(frame.classEnv);
        code = F[CODE];
        code.classConstructor = true;
        code.derived          = heritage !== NO_HERITAGE;
        code.parentClass      = heritage === NO_HERITAGE ? null : heritage;
        code.fields           = [];
        code.strict           = true;

        // The class's name: its own, or what NamedEvaluation gave it (frame.name).
        runtime.classSetup(F, heritage === NO_HERITAGE ? runtime.noSuper() : heritage, node.id != null ? node.id.name : (frame.name != null ? frame.name : ''));
        code.name = F.name;

        code.home        = { object: F.prototype, parent: protoParent };
        frame.F          = F;
        frame.proto      = F.prototype;
        frame.protoHome  = code.home;
        frame.staticHome = { object: F, parent: constructorParent };
        frame.statics    = [];
    };

    /*
     * Interpreter.prototype.defaultConstructorFunction
     * A class without a constructor gets one with no code (§15.7.14 step 14).
     */
    Interpreter.prototype.defaultConstructorFunction = function(env /*:Env*/) /*:function*/ {
        var interpreter = this
            , fn;

        fn = makeArity(0, function() {
            return interpreter.callFromHost(fn, this, arguments);
        });

        fn[CODE] = new FunctionCode(this, null, env, 'constructor', null, null);
        hide(fn, CODE);

        return fn;
    };

    /*
     * Interpreter.prototype.classElement
     * ClassElementEvaluation (§15.7.13) for one member: a method or accessor is
     * defined (non-enumerable) on the prototype or the class; a private method
     * is recorded on its PrivateName; a field is collected with its
     * initializer, to run for each instance (or, static, at the end).
     */
    Interpreter.prototype.classElement = function(frame /*:object*/, member /*:object*/, key /*:any*/, decorators /*:?Array*/) /*:void*/ {
        var isStatic   = member.isStatic
            , target     = isStatic ? frame.F : frame.proto
            , home       = isStatic ? frame.staticHome : frame.protoHome
            , kind       = member.kind === 'get' ? 'getter' : member.kind === 'set' ? 'setter' : 'method'
            , holder     = isStatic ? frame.F : frame.F[CODE].fields
            , decorated  = decorators != null && decorators.length > 0
            , entry, fn, storage, pair, index, initializer, after = null;

        switch(member.type) {
            case 'ClassMethod': {
                fn = this.makeFunction(member, frame.classEnv, kind, home, key);

                if(kind === 'method')
                    runtime.defineMethod(target, key, fn);
                else
                    runtime.defineAccessor(target, key, kind === 'getter' ? fn : null, kind === 'setter' ? fn : null, false);

                if(decorated)
                    frame.decoration.element(kind, target, key, isStatic, decorators);
            } break;

            case 'ClassPrivateMethod': {
                fn = this.makeFunction(member, frame.classEnv, kind, home, key);
                runtime.privateMethod(key, member.kind, fn, isStatic, holder);

                if(decorated)
                    frame.decoration.element(kind, null, key, isStatic, decorators);
            } break;

            default: {
                initializer = this.fieldInitializer(member, frame.classEnv, home, key);

                // ESX proposal (decorators): `accessor x = v` is a getter and setter
                // over private storage, initialized like a private field (R-DECO-2).
                if(member.type === 'ClassAccessorProperty') {
                    storage = runtime.privateName('accessor storage');
                    pair    = runtime.autoAccessor(storage);

                    if(key instanceof PrivateName) {
                        runtime.privateMethod(key, 'get', pair.get, isStatic, holder);
                        runtime.privateMethod(key, 'set', pair.set, isStatic, holder);
                    } else {
                        runtime.defineAccessor(target, key, pair.get, pair.set, false, true);
                    }
                }

                if(decorated) {
                    index       = frame.decoration.element(storage != null ? 'accessor' : 'field', key instanceof PrivateName ? null : target, key, isStatic, decorators);
                    initializer = frame.decoration.initializer(index, initializer);
                    after       = frame.decoration.after(index);
                }

                entry = [storage != null ? storage : key, initializer, storage != null || member.type === 'ClassPrivateProperty', false, after];

                if(isStatic)
                    frame.statics.push(entry);
                else
                    frame.F[CODE].fields.push(entry);
            } break;
        } // :switch member.type
    };

    /*
     * Interpreter.prototype.fieldInitializer
     * A field's initializer (§15.7.10 ClassFieldDefinitionEvaluation): a function
     * the runtime calls with the instance (or class) as `this`; null for a field
     * without one.
     */
    Interpreter.prototype.fieldInitializer = function(member /*:object*/, classEnv /*:Env*/, home /*:object*/, key /*:any*/) /*:?function*/ {
        var interpreter = this;

        if(member.value == null)
            return null;

        return function() {
            return interpreter.runInitializer(member.value, classEnv, this, home, key);
        };
    };

    /*
     * Interpreter.prototype.methodEnv
     * The environment of a field initializer or static block: like a method's,
     * with `this` the receiver, no new.target, and super from `home`.
     */
    Interpreter.prototype.methodEnv = function(classEnv /*:Env*/, receiver /*:any*/, home /*:object*/) /*:Env*/ {
        var env = new Env(classEnv);

        env.strict     = true;
        env.hasThis    = true;
        env.thisValue  = receiver;
        env.home       = home;
        env.newTarget  = void null;
        env.isVarScope = true;

        return env;
    };

    Interpreter.prototype.runInitializer = function(expression /*:object*/, classEnv /*:Env*/, receiver /*:any*/, home /*:object*/, key /*:any*/) /*:any*/ {
        var machine = new Machine(this, null)
            , outcome;

        // An anonymous function a field holds is named by the field's key (§15.7.10).
        if(isAnonymousFunction(expression))
            machine.push(expression, this.methodEnv(classEnv, receiver, home)).name = key;
        else
            machine.push(expression, this.methodEnv(classEnv, receiver, home));

        outcome = machine.run();

        if(outcome.type === 'throw')
            throw outcome.value;

        return machine.value;
    };

    /*
     * Interpreter.prototype.staticBlock
     * ClassStaticBlockDefinitionEvaluation (§15.7.11): its body runs once, with
     * the class as `this`, in a function-like scope of its own.
     */
    Interpreter.prototype.staticBlock = function(block /*:object*/, classEnv /*:Env*/, F /*:function*/, home /*:object*/) /*:void*/ {
        var env     = this.methodEnv(classEnv, F, home)
            , machine = new Machine(this, null)
            , frame, outcome;

        this.instantiateScope(block.scope, block.body, env, true);
        frame = machine.pushStep(statementsStep, block, env);
        frame.list = block.body;
        env.owner  = frame;
        outcome = machine.run();

        if(outcome.type === 'throw')
            throw outcome.value;
    };

    /*
     * Interpreter.prototype.superCall
     * super(…) (§13.3.7.1): the arguments, then the parent constructs the
     * instance with this constructor's new.target; `this` is bound once, and the
     * class's fields are added.
     */
    Interpreter.prototype.superCall = function(machine /*:Machine*/, frame /*:object*/) /*:?object*/ {
        var env, result;

        if(!argumentList(machine, frame, frame.node.arguments))
            return null;

        env    = thisEnvOf(frame.env);
        result = this.superConstruct(env.code, frame.args, env.newTarget);

        if(env.thisValue !== runtime.UNINIT)
            throw new ReferenceError("Super constructor may only be called once");

        env.thisValue = result;
        runtime.initFields(result, env.code.fields);
        machine.yieldValue(result);

        return null;
    };

    // :interpreter-end

    // ================================================================
    // 9. Runtime
    // ================================================================
    // What compiled code calls through `bl$` (section 6). Every helper follows
    // the spec algorithm it names; PROOF.md cites them as R-RT-… lemmas.

    var runtime = {};

    // -- The property layer (CONTRACT.md §8) --

    /*
     * Accessor
     * The marker stored under a key when an accessor property is defined. Native
     * lookup finds the nearest property up the prototype chain, so the marker
     * gives the spec's shadowing for free.
     */
    function Accessor(get /*:?function*/, set /*:?function*/, enumerable /*:boolean*/) {
        this.get = get;
        this.set = set;
        this.enumerable = enumerable;
    }

    /*
     * Accessor.prototype.read
     * [[Get]] of an accessor property: the getter with the receiver as `this`.
     */
    Accessor.prototype.read = function(receiver /*:any*/) /*:any*/ {
        return this.get == null ? void null : this.get.call(receiver);
    };

    /*
     * Accessor.prototype.write
     * [[Set]] of an accessor property: the setter, or (strict) a TypeError when
     * there is none (§10.1.9.2 OrdinarySetWithOwnDescriptor).
     */
    Accessor.prototype.write = function(receiver /*:any*/, value /*:any*/, strict /*:boolean*/) /*:any*/ {
        if(this.set == null) {
            if(strict)
                throw new TypeError("Cannot set a property that has only a getter");

            return value;
        }

        this.set.call(receiver, value);

        return value;
    };

    runtime.Accessor = Accessor;
    runtime.HOST     = { toString: function() { return '[baseline host]'; } };
    runtime.UNINIT   = { toString: function() { return '[baseline uninitialized]'; } };
    runtime.global   = global;

    /*
     * runtime.globalEval
     * Runs ES3 code natively with only global names around it, and returns its
     * completion value. JScript's eval always runs in its caller's scope, even
     * called indirectly (eval-scope in jscript-quirks.js), so it is called from
     * a function `new Function` made, whose scope is the global one and whose
     * only name is `arguments`. The code's own var and function declarations
     * stay in that function (CONTRACT.md D21).
     */
    runtime.globalEval = new NativeFunction('return eval(arguments[0]);');

    /*
     * runtime.tdz / constWrite / invalidTarget / setGlobal
     * The errors the spec raises for TDZ reads (§9.1.1.1.6), const writes
     * (§9.1.1.1.5), call-expression targets (Node's behavior), and assignments to
     * undeclared names in strict code (§6.2.5.6 PutValue).
     */
    runtime.tdz = function(name /*:string*/) /*:void*/ {
        throw new ReferenceError("Cannot access '" + name + "' before initialization");
    };

    runtime.constWrite = function(name /*:string*/) /*:void*/ {
        throw new TypeError("Assignment to constant variable '" + name + "'");
    };

    runtime.invalidTarget = function() /*:void*/ {
        throw new ReferenceError("Invalid left-hand side in assignment");
    };

    /*
     * runtime.callTarget / callArgs / hostRead / hostPut
     * R-ASSIGN-2: a call as an assignment target, `object.m(args) = value`.
     * JScript assigns through a COM object's parameterized property that way
     * (`dict.Item(key) = value`, `host-call-assignment` in jscript-quirks.js),
     * so a host base keeps its object, key and arguments for a native put, and
     * a compound operator reads the property by calling it. Any other base is
     * the call the expression names, then the ReferenceError (Node's behavior,
     * GRAMMAR.md §8), before the right side runs. The method is read before
     * the arguments are evaluated, as in a call; a COM method cannot be read,
     * which is why a host base is recorded instead.
     */
    runtime.callTarget = function(object /*:any*/, key /*:any*/) /*:object*/ {
        var name = runtime.toKey(key);

        if(object != null && typeof object === 'object' && !(object instanceof Object))
            return { object: object, key: name, args: null, host: true, method: null };

        if(object == null)
            throw new TypeError("Cannot read properties of " + object + " (reading '" + name + "')");

        return { object: object, key: name, args: null, host: false, method: layerGet(object, name) };
    };

    runtime.callArgs = function(target /*:object*/, args /*:Array*/) /*:void*/ {
        if(target.host) {
            target.args = args;

            return;
        }

        if(typeof target.method !== 'function')
            throw new TypeError(String(target.key) + " is not a function");

        functionApply.call(target.method, target.object, args);
        runtime.invalidTarget();
    };

    runtime.hostRead = function(target /*:object*/) /*:any*/ {
        return hostInvoke(target.object, target.key, target.args);
    };

    var hostAssigners = [];

    runtime.hostPut = function(target /*:object*/, value /*:any*/) /*:any*/ {
        var count = target.args.length;

        if(hostAssigners[count] == null)
            hostAssigners[count] = new NativeFunction('o', 'k', 'a', 'v', 'return o[k](' + argumentNames(count) + ') = v;');

        return hostAssigners[count](target.object, target.key, target.args, value);
    };

    // R-THROW-1 (proposal): a throw expression.
    runtime.raise = function(value /*:any*/) /*:void*/ {
        throw value;
    };

    runtime.setGlobal = function(name /*:string*/, value /*:any*/) /*:any*/ {
        if(!(name in global))
            throw new ReferenceError(name + " is not defined");

        global[name] = value;

        return value;
    };

    /*
     * runtime.declareGlobals
     * R-GLOBAL-1: CreateGlobalVarBinding (§9.1.1.4.17) for each name a
     * "use global-scope" Script declares: a property of the global object,
     * undefined unless it already exists.
     */
    runtime.declareGlobals = function(names /*:Array*/) /*:void*/ {
        for(var index = 0; index < names.length; ++index)
            if(!(names[index] in global))
                global[names[index]] = void null;
    };

    /*
     * runtime.strictThis
     * R-STRICT-1: a strict function's `this` is undefined in a plain call. JScript
     * passes the global object, so the global object reads as undefined.
     */
    runtime.strictThis = function(value /*:any*/) /*:any*/ {
        return value === global ? void null : value;
    };

    /*
     * runtime.stringIndex
     * A computed read on a string primitive (§10.4.3.5 StringGetOwnProperty): a
     * canonical index within range reads the character; anything else reads
     * String.prototype natively.
     */
    runtime.stringIndex = function(text /*:string*/, key /*:any*/) /*:any*/ {
        var name = String(key);

        if(/^(0|[1-9][0-9]*)$/.test(name) && +name < text.length)
            return text.charAt(+name);

        return text[name];
    };

    /*
     * runtime.typeOf
     * typeof for values native typeof calls 'object': Symbols and BigInts are
     * runtime objects (CONTRACT.md D6). A host value JScript calls 'unknown'
     * (a COM method, `typeof-unknown` in jscript-quirks.js) stays 'unknown':
     * the spec leaves a host object's typeof to the host (§13.5.3.1), and
     * scripts written for WSH test for it (CONTRACT.md D28).
     */
    runtime.typeOf = function(value /*:any*/) /*:string*/ {
        var type = typeof value;

        if(type === 'object' && value !== null) {
            if(value instanceof SymbolValue)
                return 'symbol';

            if(value instanceof BigIntValue)
                return 'bigint';
        }

        return type;
    };

    /*
     * runtime.typeOfMember
     * R-UNARY-1: `typeof object[key]`. A host object's member is given to
     * native typeof directly, the one use besides a call that a COM method
     * allows (com-guard.js), so a method reads 'unknown'; anything else is read
     * through the property layer.
     */
    runtime.typeOfMember = function(object /*:any*/, key /*:any*/) /*:string*/ {
        var name = runtime.toKey(key);

        if(object != null && typeof object === 'object' && !(object instanceof Object))
            return typeof object[name];

        if(object == null)
            throw new TypeError("Cannot read properties of " + object + " (reading '" + name + "')");

        return runtime.typeOf(layerGet(object, name));
    };

    /*
     * runtime.pow
     * `**` and Math.pow are the same Number::exponentiate (§6.1.6.1.3); captured
     * so user code replacing Math.pow cannot change `**`.
     */
    runtime.pow = (function(pow /*:function*/) /*:function*/ {
        return function(base /*:any*/, exponent /*:any*/) /*:number*/ {
            return pow(+base, +exponent);
        };
    })(Math.pow);

    /*
     * runtime.toString
     * ToString (§7.1.17), which a template literal applies to each substitution:
     * objects convert with hint "string" (toString first); Symbols throw.
     */
    runtime.toString = function(value /*:any*/) /*:string*/ {
        if(value instanceof SymbolValue)
            throw new TypeError("Cannot convert a Symbol value to a string");

        return String(value);
    };

    /*
     * runtime.toKey
     * ToPropertyKey (§7.1.19): a Symbol keys by its internal string; everything
     * else by ToString.
     */
    runtime.toKey = function(value /*:any*/) /*:string*/ {
        if(value instanceof SymbolValue)
            return value.key;

        return String(value);
    };

    /*
     * runtime.instanceOf
     * InstanceofOperator (§13.10.2): the target's Symbol.hasInstance method
     * decides when it has one; otherwise OrdinaryHasInstance, natively.
     */
    runtime.instanceOf = function(value /*:any*/, target /*:any*/) /*:boolean*/ {
        var check;

        if(!(target instanceof Object) && typeof target !== 'function')
            throw new TypeError("Right-hand side of 'instanceof' is not an object");

        check = layerGet(target, SymbolHasInstance.key);

        if(check != null) {
            if(typeof check !== 'function')
                throw new TypeError("Symbol.hasInstance is not a function");

            return !!check.call(target, value);
        }

        if(typeof target !== 'function')
            throw new TypeError("Right-hand side of 'instanceof' is not callable");

        if(!(value instanceof Object) && typeof value !== 'function')
            return false;

        if(!(layerGet(target, 'prototype') instanceof Object))
            throw new TypeError("Function has non-object prototype in instanceof check");

        return value instanceof target;
    };

    /*
     * runtime.coercible
     * RequireObjectCoercible (§7.2.1), for object patterns.
     */
    runtime.coercible = function(value /*:any*/) /*:any*/ {
        if(value == null)
            throw new TypeError("Cannot destructure " + (value === null ? "null" : "undefined"));

        return value;
    };

    /*
     * runtime.get
     * [[Get]] through the property layer, for runtime code.
     */
    function layerGet(object /*:any*/, key /*:string*/) /*:any*/ {
        var value;

        // A primitive reads its prototype's properties natively; a getter there
        // is called with the primitive itself as `this`. A host object is read
        // natively and nothing else.
        if(!(object instanceof Object)) {
            if(typeof object !== 'string' && typeof object !== 'number' && typeof object !== 'boolean')
                return object[key];

            value = typeof object === 'string' ? runtime.stringIndex(object, key) : object[key];

            return value instanceof Accessor ? value.read(object) : value;
        }

        value = object[key];

        return value instanceof Accessor ? value.read(object) : value;
    }

    runtime.get = layerGet;

    // -- Property definitions and enumeration --

    var HIDDEN = '\x01bl\x01hidden';

    /*
     * isHiddenKey
     * Keys the runtime uses internally, and Symbol keys, which for-in and
     * Object.keys never report.
     */
    function isHiddenKey(key /*:string*/) /*:boolean*/ {
        return key.charCodeAt(0) === 1;
    }

    /*
     * runtime.defineData / defineAccessor
     * CreateDataPropertyOrThrow and accessor definitions for object literals and
     * classes. A getter and a setter defined separately join into one marker.
     */
    runtime.defineData = function(object /*:object*/, key /*:string*/, value /*:any*/) /*:any*/ {
        object[key] = value;

        return value;
    };

    runtime.defineAccessor = function(object /*:object*/, key /*:string*/, get /*:?function*/, set /*:?function*/, enumerable /*:boolean*/, named /*:?boolean*/) /*:void*/ {
        var existing = own(object, key) ? object[key] : null;

        // A getter or setter written in a literal or class is named "get x" /
        // "set x" (§15.4.4); Object.defineProperty leaves functions alone.
        if(named) {
            if(get != null)
                runtime.named(get, key, 'get');

            if(set != null)
                runtime.named(set, key, 'set');
        }

        if(existing instanceof Accessor) {
            if(get != null)
                existing.get = get;

            if(set != null)
                existing.set = set;

            return;
        }

        object[key] = new Accessor(get, set, enumerable);

        if(!enumerable)
            hide(object, key);
    };

    /*
     * hide
     * Marks an own property non-enumerable for compiled for-in and the runtime's
     * Object.keys (CONTRACT.md D2).
     */
    function hide(object /*:object*/, key /*:string*/) /*:void*/ {
        object[HIDDEN + key] = true;
    }

    /*
     * isEnumerable
     * Whether an own key is enumerable. Each hidden key has a flag property beside
     * it, so for an inherited key native lookup finds the flag along the
     * prototype chain too (CONTRACT.md D2).
     */
    function isEnumerable(object /*:object*/, key /*:string*/) /*:boolean*/ {
        if(isHiddenKey(key))
            return false;

        return own(object, key) ? !own(object, HIDDEN + key) : object[HIDDEN + key] !== true;
    }

    /*
     * ownKeys
     * An object's own enumerable string keys in spec order (§10.1.11.1
     * OrdinaryOwnPropertyKeys): array indices ascending, then the rest in
     * insertion order — JScript enumerates in insertion order (CONTRACT.md D10).
     */
    function ownKeys(object /*:object*/) /*:Array*/ {
        var indices = []
            , names   = [];

        for(var key in object) {
            if(!own(object, key) || !isEnumerable(object, key))
                continue;

            if(/^(0|[1-9][0-9]*)$/.test(key) && +key < 4294967295)
                indices.push(+key);
            else
                names.push(key);
        }

        indices.sort(function(a, b) {
            return a - b;
        });

        for(var index = 0; index < indices.length; ++index)
            indices[index] = String(indices[index]);

        return indices.concat(names);
    }

    runtime.ownKeys = ownKeys;

    /*
     * runtime.forInKeys / hasKey
     * R-FOR-2: the keys for-in visits — own then inherited, each name once, in
     * spec order, enumerable only (§14.7.5.9 EnumerateObjectProperties); and the
     * check that a key was not deleted during the loop.
     */
    runtime.forInKeys = function(object /*:any*/) /*:Array*/ {
        var keys = []
            , seen = {}
            , all;

        if(object == null)
            return keys;

        if(!(object instanceof Object)) {
            if(typeof object !== 'string')
                return keys;

            for(var position = 0; position < object.length; ++position)
                keys.push(String(position));

            return keys;
        }

        all = [];

        for(var key in object)
            all.push(key);

        var own_ = ownKeys(object);

        for(var index = 0; index < own_.length; ++index) {
            seen['$' + own_[index]] = true;
            keys.push(own_[index]);
        }

        inherited: for(index = 0; index < all.length; ++index) {
            if(own(seen, '$' + all[index]) || own(object, all[index]) || !isEnumerable(object, all[index]))
                continue inherited;

            seen['$' + all[index]] = true;
            keys.push(all[index]);
        }

        return keys;
    };

    runtime.hasKey = function(object /*:any*/, key /*:string*/) /*:boolean*/ {
        if(!(object instanceof Object))
            return typeof object === 'string';

        return key in object;
    };

    /*
     * runtime.copyData
     * CopyDataProperties (§7.3.25) for object spread and rest: own enumerable
     * keys (Symbols included), values read through getters. `excluded` lists keys
     * to skip.
     */
    runtime.copyData = function(target /*:object*/, source /*:any*/, excluded /*:?Array*/) /*:object*/ {
        var skip = {}
            , keys, index;

        if(source == null)
            return target;

        if(excluded != null)
            for(index = 0; index < excluded.length; ++index)
                skip['$' + runtime.toKey(excluded[index])] = true;

        if(typeof source === 'string') {
            for(index = 0; index < source.length; ++index)
                if(!own(skip, '$' + index))
                    target[String(index)] = source.charAt(index);

            return target;
        }

        if(!(source instanceof Object))
            return target;

        keys = ownKeys(source);

        for(index = 0; index < keys.length; ++index)
            if(!own(skip, '$' + keys[index]))
                target[keys[index]] = layerGet(source, keys[index]);

        // Symbol-keyed properties are hidden from ownKeys but still copied.
        for(var key in source)
            if(own(source, key) && key.slice(0, 5) === '\x01sym\x01' && !own(skip, '$' + key) && isSymbolEnumerable(source, key))
                target[key] = layerGet(source, key);

        return target;
    };

    /*
     * runtime.objectRest
     * `{ a, ...rest } = source`: a new object with the remaining keys.
     */
    runtime.objectRest = function(source /*:any*/, excluded /*:Array*/) /*:object*/ {
        return runtime.copyData({}, source, excluded);
    };

    /*
     * runtime.withPrototype
     * `{ __proto__: p, … }` (§B.3.1 / §13.2.5.5): ES3 cannot change an existing
     * object's prototype, so a new object inheriting from `proto` takes over the
     * properties defined so far.
     */
    runtime.withPrototype = function(object /*:object*/, proto /*:any*/) /*:object*/ {
        var Maker, result;

        if(proto !== null && !(proto instanceof Object) && typeof proto !== 'function')
            return object;

        Maker = function() {};
        Maker.prototype = proto === null ? NULL_PROTO : proto;
        result = new Maker();

        for(var key in object)
            if(own(object, key))
                result[key] = object[key];

        return result;
    };

    var NULL_PROTO = {};

    // -- Functions --

    var NOT_CONSTRUCTOR = '\x01bl\x01noconstruct';

    /*
     * runtime.arrow / method
     * Marks a function as not a constructor (§10.2.1: arrows and methods have no
     * [[Construct]]).
     */
    runtime.arrow = function(fn /*:function*/) /*:function*/ {
        fn[NOT_CONSTRUCTOR] = true;

        // An anonymous function's own name is "" until NamedEvaluation names it
        // (§15.3.4 InstantiateArrowFunctionExpression step 1).
        if(!own(fn, 'name'))
            runtime.named(fn, '', null);

        return fn;
    };

    runtime.method = runtime.arrow;

    /*
     * runtime.constructor
     * R-NEW-1: the callee of `new`, after checking it is a constructor.
     */
    runtime.constructor = function(callee /*:any*/) /*:any*/ {
        if(typeof callee === 'function' && callee[NOT_CONSTRUCTOR] === true)
            throw new TypeError("This function is not a constructor");

        return callee;
    };

    /*
     * runtime.construct
     * `new F(...args)`: ES3 cannot spread into `new`, so a constructor stub with
     * F's prototype is called, and an object returned by F replaces the instance.
     */
    runtime.construct = function(Callee /*:function*/, args /*:Array*/) /*:object*/ {
        return nativeConstruct(runtime.constructor(Callee), args);
    };

    var hostCallers  = []
        , constructors = [];

    /*
     * hostInvoke / nativeConstruct
     * `object[name](...args)` and `new F(...args)` for any number of arguments:
     * a host (COM) method cannot be read into a value to apply, and ES3 cannot
     * spread into `new`. One caller per argument count is made on first use.
     */
    function hostInvoke(object /*:any*/, name /*:string*/, args /*:Array*/) /*:any*/ {
        var count = args.length;

        if(hostCallers[count] == null)
            hostCallers[count] = new NativeFunction('o', 'k', 'a', 'return o[k](' + argumentNames(count) + ');');

        return hostCallers[count](object, name, args);
    }

    function nativeConstruct(F /*:function*/, args /*:Array*/) /*:object*/ {
        var count = args.length;

        if(constructors[count] == null)
            constructors[count] = new NativeFunction('F', 'a', 'return new F(' + argumentNames(count) + ');');

        return constructors[count](F, args);
    }

    function argumentNames(count /*:number*/) /*:string*/ {
        var list = [];

        for(var index = 0; index < count; ++index)
            list.push('a[' + index + ']');

        return list.join(', ');
    }

    /*
     * runtime.apply / applyMethod
     * Calls with a spread argument array, through Function.prototype.apply (a host
     * method, which cannot be applied, is called by arity).
     */
    var functionApply = Function.prototype.apply;

    runtime.apply = function(fn /*:any*/, receiver /*:any*/, args /*:Array*/) /*:any*/ {
        if(typeof fn !== 'function')
            throw new TypeError("Not a function");

        return functionApply.call(fn, receiver, args);
    };

    runtime.applyMethod = function(method /*:any*/, receiver /*:any*/, name /*:string*/, args /*:Array*/) /*:any*/ {
        if(method === runtime.HOST)
            return hostInvoke(receiver, name, args);

        return runtime.apply(method, receiver, args);
    };

    /*
     * runtime.unlinkedArguments
     * A strict function's arguments object (§10.4.4.6 CreateUnmappedArguments
     * Object): the same values, not linked to the parameters.
     */
    runtime.unlinkedArguments = function(args /*:object*/) /*:object*/ {
        var copy = {};

        for(var index = 0; index < args.length; ++index)
            copy[index] = args[index];

        copy.length = args.length;
        hide(copy, 'length');
        copy[SymbolIterator.key] = arrayValues;
        hide(copy, SymbolIterator.key);

        return copy;
    };

    /*
     * runtime.rest
     * A rest parameter: the arguments from `start` on, as a new array.
     */
    runtime.rest = function(args /*:object*/, start /*:number*/) /*:Array*/ {
        var out = [];

        for(var index = start; index < args.length; ++index)
            out.push(args[index]);

        return out;
    };

    /*
     * runtime.newTarget
     * new.target, approximated: the function when `this` is an instance created
     * by calling it with `new`, otherwise undefined.
     */
    runtime.newTarget = function(self /*:any*/, args /*:object*/) /*:any*/ {
        var callee = args.callee;

        return self instanceof Object && self instanceof callee && self.constructor === callee ? callee : void null;
    };

    // -- Classes (§15.7) --

    var CLASS_CTOR = '\x01bl\x01class';

    /*
     * runtime.noSuper / classSetup
     * The prototype and static links of a new class (§15.7.14 steps 5-8): with a
     * superclass, C.prototype inherits from its prototype and C copies its static
     * properties (ES3 cannot link constructors; CONTRACT.md D17).
     */
    runtime.noSuper = function() /*:object*/ {
        return NO_SUPER;
    };

    var NO_SUPER = {};

    runtime.classSetup = function(Class /*:function*/, Super /*:any*/, name /*:string*/) /*:void*/ {
        var proto;

        Class[CLASS_CTOR] = true;
        hide(Class, CLASS_CTOR);

        if(Super === NO_SUPER) {
            proto = Class.prototype;
        } else {
            if(Super === null) {
                proto = runtime.withPrototype({}, null);
            } else {
                if(typeof Super !== 'function' || Super[NOT_CONSTRUCTOR] === true)
                    throw new TypeError("Class extends value " + Super + " is not a constructor or null");

                if(Super.prototype !== null && !(Super.prototype instanceof Object))
                    throw new TypeError("Class extends value does not have a valid prototype");

                proto = runtime.withPrototype({}, Super.prototype);

                // The runtime's own keys (and private names) stay behind; a
                // non-enumerable static stays non-enumerable.
                statics: for(var key in Super) {
                    if(!own(Super, key) || key === 'prototype' || /^\x01(bl|priv)\x01/.test(key))
                        continue statics;

                    Class[key] = Super[key];

                    if(own(Super, HIDDEN + key))
                        hide(Class, key);
                } // :statics
            }

            Class.prototype = proto;
        }

        proto.constructor = Class;
        hide(proto, 'constructor');
        Class.displayName = name;
        hide(Class, 'displayName');
        runtime.named(Class, name, null);
    };

    /*
     * runtime.named
     * SetFunctionName (§10.2.9): a function's `name` from its key — "#x" for a
     * private name, "[description]" for a Symbol — with "get" or "set" before an
     * accessor's. Non-enumerable, as `name` is. JScript functions have no `name`
     * of their own, so every naming the spec does is done here.
     */
    runtime.named = function(fn /*:function*/, key /*:any*/, prefix /*:?string*/) /*:function*/ {
        var symbol = key instanceof SymbolValue ? key : (typeof key === 'string' && key.charCodeAt(0) === 1 && own(symbolsByKey, key) ? symbolsByKey[key] : null)
            , name;

        if(key instanceof PrivateName)
            name = '#' + key.name;
        else if(symbol != null)
            name = symbol.description === void null ? '' : '[' + symbol.description + ']';
        else
            name = key == null ? '' : String(key);

        fn.name = prefix != null ? prefix + ' ' + name : name;
        hide(fn, 'name');

        return fn;
    };

    /*
     * runtime.classCheck
     * A class constructor called without `new` throws (§10.2.1 [[Call]] step 2).
     */
    runtime.classCheck = function(self /*:any*/, Class /*:function*/) /*:void*/ {
        if(!(self instanceof Class) || self === Class.prototype)
            throw new TypeError("Class constructor " + (Class.displayName || '') + " cannot be invoked without 'new'");
    };

    /*
     * runtime.defineMethod / defineField
     * Class members: methods are non-enumerable data properties; fields are
     * enumerable data properties (or private fields) defined on the instance or
     * the class (§10.2.8 DefineMethodProperty, §7.3.33 DefineField).
     */
    runtime.defineMethod = function(target /*:object*/, key /*:string*/, fn /*:function*/) /*:void*/ {
        runtime.named(fn, key, null);
        target[key] = fn;
        hide(target, key);
    };

    /*
     * runtime.defineNamed
     * An object literal's method, or an anonymous function under a computed key:
     * named by its key (§13.2.5.5), then defined as an enumerable data property.
     */
    runtime.defineNamed = function(object /*:object*/, key /*:string*/, fn /*:function*/) /*:any*/ {
        return runtime.defineData(object, key, runtime.named(fn, key, null));
    };

    runtime.defineField = function(target /*:object*/, key /*:any*/, initializer /*:?function*/, isPrivate /*:boolean*/, named /*:?boolean*/, after /*:?function*/) /*:void*/ {
        var value = initializer == null ? void null : initializer.call(target);

        // NamedEvaluation by a computed key (§15.7.10 step 1.b).
        if(named)
            runtime.named(value, key, null);

        if(isPrivate) {
            if(own(target, key.key))
                throw new TypeError("Cannot initialize #" + key.name + " twice on the same object");

            target[key.key] = value;
            hide(target, key.key);
        } else {
            if(own(target, key) && target[key] instanceof Accessor)
                delete target[key];

            target[key] = value;
        }

        // A decorated field's added initializers run right after it (R-DECO-1).
        if(after != null)
            after(target);
    };

    /*
     * runtime.initFields
     * Adds a class's private-method brands, then its fields in order, to a new
     * instance (§7.3.34 InitializeInstanceElements). Returns the instance.
     */
    runtime.initFields = function(instance /*:object*/, fields /*:Array*/) /*:object*/ {
        var brands = fields.brands || [];

        for(var index = 0; index < brands.length; ++index) {
            if(own(instance, brands[index].key))
                throw new TypeError("Cannot initialize private methods of a class twice on the same object");

            instance[brands[index].key] = brands[index];
            hide(instance, brands[index].key);
        }

        // A decorated class runs its method decorators' initializers next.
        if(fields.decoration != null)
            fields.decoration.start(instance);

        for(index = 0; index < fields.length; ++index)
            runtime.defineField(instance, fields[index][0], fields[index][1], fields[index][2], fields[index][3], fields[index][4]);

        return instance;
    };

    /*
     * runtime.superConstruct
     * super(args) (§13.3.7.1 SuperCall): the superclass initializes the new
     * instance. JScript's own Error constructors return a new object instead of
     * initializing `this`, so their message and cause are set directly; every
     * other superclass, including a class that extends Error and the runtime's
     * AggregateError, runs on the instance. Arrays cannot be subclassed in ES3
     * (CONTRACT.md §5).
     */
    runtime.superConstruct = function(Super /*:any*/, self /*:object*/, args /*:Array*/) /*:object*/ {
        var result;

        if(Super === null)
            throw new TypeError("Super constructor null of anonymous class is not a constructor");

        if(Super === Array)
            throw new TypeError("Subclassing Array is not supported in ES3 (CONTRACT.md §5)");

        if(Super === Error || Super === TypeError || Super === RangeError || Super === SyntaxError || Super === ReferenceError || Super === EvalError || Super === URIError)
            return initError(self, args[0], args[1]);

        result = functionApply.call(Super, self, args);

        return (result instanceof Object) ? result : self;
    };

    /*
     * runtime.superCalled / thisTDZ / derivedReturn
     * `this` in a derived constructor: bound once by super(), a ReferenceError
     * before that, and what the constructor finally returns.
     */
    runtime.superCalled = function(current /*:any*/, value /*:object*/) /*:object*/ {
        if(current !== runtime.UNINIT)
            throw new ReferenceError("Super constructor may only be called once");

        return value;
    };

    runtime.thisTDZ = function() /*:void*/ {
        throw new ReferenceError("Must call super constructor in derived class before accessing 'this'");
    };

    runtime.derivedReturn = function(value /*:any*/, self /*:any*/) /*:any*/ {
        if(value instanceof Object || (typeof value === 'function'))
            return value;

        if(value !== void null)
            throw new TypeError("Derived constructors may only return object or undefined");

        if(self === runtime.UNINIT)
            runtime.thisTDZ();

        return self;
    };

    /*
     * runtime.superGet / superSet / protoOf
     * super property access (§10.1.8.1 OrdinaryGet / §10.1.9.2 OrdinarySet with a
     * receiver): found from `parent`, getters and setters called on `receiver`.
     */
    runtime.superGet = function(parent /*:any*/, key /*:string*/, receiver /*:any*/) /*:any*/ {
        var value = parent == null ? void null : parent[key];

        return value instanceof Accessor ? value.read(receiver) : value;
    };

    runtime.superSet = function(parent /*:any*/, key /*:string*/, value /*:any*/, receiver /*:any*/, strict /*:boolean*/) /*:any*/ {
        var found = parent == null ? void null : parent[key];

        if(found instanceof Accessor)
            return found.write(receiver, value, strict);

        receiver[key] = value;

        return value;
    };

    runtime.protoOf = function(object /*:any*/) /*:any*/ {
        return Object.getPrototypeOf(object);
    };

    // -- Errors (§20.5) --

    /*
     * initError
     * The own properties an Error constructor gives its object (§20.5.1.1 steps
     * 3-4): a non-enumerable message unless it is undefined, and the cause that
     * InstallErrorCause (§20.5.8.1) copies from the options.
     */
    function initError(self /*:object*/, message /*:any*/, options /*:any*/) /*:object*/ {
        if(message !== void null) {
            self.message = runtime.toString(message);
            hide(self, 'message');
        }

        if(isObject(options) && 'cause' in options) {
            self.cause = layerGet(options, 'cause');
            hide(self, 'cause');
        }

        return self;
    }

    /*
     * errorPrototype / errorSelf
     * The prototype of an Error subclass the runtime defines (§20.5.6.3): it
     * inherits Error.prototype and carries the name and an empty message. The
     * constructor works with or without `new`; without, it makes the object.
     */
    function errorPrototype(Constructor /*:function*/, name /*:string*/) /*:void*/ {
        runtime.named(Constructor, name, null);
        Constructor.prototype = runtime.withPrototype({}, Error.prototype);
        install(Constructor.prototype, 'constructor', Constructor);
        install(Constructor.prototype, 'name', name);
        install(Constructor.prototype, 'message', '');
    }

    function errorSelf(self /*:any*/, Constructor /*:function*/) /*:object*/ {
        return self instanceof Constructor ? self : runtime.withPrototype({}, Constructor.prototype);
    }

    // Repair: JScript's Error.prototype.toString gives "[object Error]" (§20.5.3.4),
    // and each NativeError prototype has its own copy, which the spec does not;
    // deleting them lets them inherit the repaired one.
    delete TypeError.prototype.toString;
    delete RangeError.prototype.toString;
    delete SyntaxError.prototype.toString;
    delete ReferenceError.prototype.toString;
    delete EvalError.prototype.toString;
    delete URIError.prototype.toString;

    install(Error.prototype, 'toString', function() /*:string*/ {
        var name, message;

        if(!isObject(this))
            throw new TypeError("Error.prototype.toString called on a non-object");

        name    = layerGet(this, 'name');
        name    = name === void null ? 'Error' : runtime.toString(name);
        message = layerGet(this, 'message');
        message = message === void null ? '' : runtime.toString(message);

        return !name.length ? message : !message.length ? name : name + ': ' + message;
    });

    // -- using (Explicit Resource Management) --

    /*
     * SuppressedErrorFunction
     * SuppressedError (§20.5.8): a disposal error that hides an earlier one.
     */
    var SuppressedErrorFunction = function(error /*:any*/, suppressed /*:any*/, message /*:any*/) {
        var self = initError(errorSelf(this, SuppressedErrorFunction), message, void null);

        self.error = error;
        hide(self, 'error');
        self.suppressed = suppressed;
        hide(self, 'suppressed');

        return self;
    };

    errorPrototype(SuppressedErrorFunction, 'SuppressedError');
    install(global, 'SuppressedError', SuppressedErrorFunction);

    /*
     * DisposeCapability
     * A DisposeCapability Record (§9.5.4): the resources a scope or a disposable
     * stack holds, and the completion their disposal builds. Each resource is
     * { value, hint, method }, with hint 'sync' or 'async'.
     */
    function DisposeCapability() {
        this.resources  = [];
        this.failed     = false;
        this.error      = void null;
        this.needsAwait = false;
        this.hasAwaited = false;
        this.value      = void null;
    }

    /*
     * DisposeCapability.prototype.add
     * AddDisposableResource (§9.5.5) and CreateDisposableResource (§9.5.6): a
     * value whose dispose method is looked up, or a method given directly (with
     * no value: DisposableStack's adopt and defer). A null or undefined value is
     * skipped under 'sync' and kept under 'async', where it still costs an await.
     */
    DisposeCapability.prototype.add = function(value /*:any*/, hint /*:string*/, method /*:?function*/) /*:void*/ {
        if(method != null) {
            this.resources.push({ value: void null, hint: hint, method: callable(method, "A disposal callback") });

            return;
        }

        if(value == null) {
            if(hint === 'async')
                this.resources.push({ value: void null, hint: hint, method: null });

            return;
        }

        if(!isObject(value))
            throw new TypeError("A disposable resource must be an object, null, or undefined");

        method = disposeMethod(value, hint);

        if(method == null)
            throw new TypeError("The resource has no [Symbol." + (hint === 'async' ? "asyncDispose" : "dispose") + "] method");

        this.resources.push({ value: value, hint: hint, method: method });
    };

    /*
     * disposeMethod
     * GetDisposeMethod (§9.5.7). Under 'async', a value with only a sync dispose
     * method gets a wrapper: the method's result is not awaited, and its throw
     * becomes a rejection, so it is still awaited once.
     */
    function disposeMethod(value /*:object*/, hint /*:string*/) /*:?function*/ {
        var method = hint === 'async' ? getMethod(value, SymbolAsyncDispose.key) : null
            , sync;

        if(method != null || hint !== 'async')
            return method != null ? method : getMethod(value, SymbolDispose.key);

        sync = getMethod(value, SymbolDispose.key);

        if(sync == null)
            return null;

        return function() /*:object*/ {
            var capability = newCapability();

            try {
                sync.call(this);
                capability.resolve(void null);
            } catch(error) {
                capability.reject(error);
            }

            return capability.promise;
        };
    }

    /*
     * getMethod
     * GetMethod (§7.3.10): undefined and null mean none; anything else must be
     * callable.
     */
    function getMethod(object /*:any*/, key /*:string*/) /*:?function*/ {
        var method = layerGet(object, key);

        return method == null ? null : callable(method, "GetMethod");
    }

    /*
     * DisposeCapability.prototype.fail
     * A throw completion joins the pending one: the new error suppresses the
     * earlier one (DisposeResources step 3.e.iii).
     */
    DisposeCapability.prototype.fail = function(error /*:any*/) /*:void*/ {
        this.error  = this.failed ? new SuppressedErrorFunction(error, this.error) : error;
        this.failed = true;
    };

    /*
     * DisposeCapability.prototype.next
     * DisposeResources (§9.5.8) up to its next Await: disposes resources in
     * reverse order and returns true when the caller must await this.value (a
     * rejection goes back through fail()), or false when every resource is done.
     * Null 'async' resources set needsAwait; one Await(undefined) covers them,
     * unless an awaited dispose call has already given the async boundary.
     */
    DisposeCapability.prototype.next = function() /*:boolean*/ {
        var resource, result;

        while(this.resources.length) {
            resource = this.resources.pop();

            if(resource.hint === 'sync' && this.needsAwait && !this.hasAwaited) {
                this.resources.push(resource);
                this.needsAwait = false;
                this.value      = void null;

                return true;
            }

            if(resource.method == null) {
                this.needsAwait = true;

                continue;
            }

            try {
                result = resource.method.call(resource.value);
            } catch(error) {
                this.fail(error);

                continue;
            }

            if(resource.hint === 'async') {
                this.hasAwaited = true;
                this.value      = result;

                return true;
            }
        }

        if(this.needsAwait && !this.hasAwaited) {
            this.needsAwait = false;
            this.value      = void null;

            return true;
        }

        return false;
    };

    /*
     * DisposeCapability.prototype.end
     * The end of DisposeResources: the completion is thrown if it is a throw.
     */
    DisposeCapability.prototype.end = function() /*:void*/ {
        var error = this.error;

        if(this.failed) {
            this.failed = false;
            this.error  = void null;

            throw error;
        }
    };

    /*
     * DisposeCapability.prototype.dispose
     * DisposeResources for 'sync' resources only, which never await.
     */
    DisposeCapability.prototype.dispose = function() /*:void*/ {
        if(this.next())
            throw internalError("a synchronous disposal reached an await");

        this.end();
    };

    /*
     * DisposeCapability.prototype.disposeAsync
     * DisposeResources driven by promise jobs, for AsyncDisposableStack: each
     * Await is one PerformPromiseThen, as in an async function, and `capability`
     * settles when disposal ends.
     */
    DisposeCapability.prototype.disposeAsync = function(capability /*:object*/) /*:void*/ {
        var self = this;

        function advance() /*:void*/ {
            if(self.next()) {
                performThen(promiseResolve(self.value), advance, function(error) {
                    self.fail(error);
                    advance();
                }, null);

                return;
            }

            try {
                self.end();
            } catch(error) {
                capability.reject(error);

                return;
            }

            capability.resolve(void null);
        }

        advance();
    };

    /*
     * runtime.disposalStack
     * R-USING-2: the capability of one block, which compiled code drives —
     * use(value, isAsync) adds a resource, fail(e) records the block's error,
     * and dispose() (sync), or next() / value / end() around an await, runs
     * DisposeResources.
     */
    runtime.disposalStack = function() /*:DisposeCapability*/ {
        return new DisposeCapability();
    };

    DisposeCapability.prototype.use = function(value /*:any*/, isAsync /*:boolean*/) /*:any*/ {
        this.add(value, isAsync ? 'async' : 'sync', null);

        return value;
    };

    // -- Modules (§16.2) --

    var modules   = {}
        , moduleStack = [];

    /*
     * runtime.moduleExports
     * The namespace object of the module being evaluated.
     */
    runtime.moduleExports = function() /*:object*/ {
        return moduleStack.length ? moduleStack[moduleStack.length - 1].exports : runtime.withPrototype({}, null);
    };

    runtime.exportLive = function(exportsObject /*:object*/, name /*:string*/, getter /*:function*/) /*:void*/ {
        exportsObject[name] = new Accessor(getter, null, true);
    };

    runtime.exportValue = function(exportsObject /*:object*/, name /*:string*/, value /*:any*/) /*:void*/ {
        exportsObject[name] = value;
    };

    runtime.reexport = function(exportsObject /*:object*/, name /*:string*/, from /*:object*/, imported /*:string*/) /*:void*/ {
        exportsObject[name] = new Accessor(function() {
            return layerGet(from, imported);
        }, null, true);
    };

    runtime.exportAll = function(exportsObject /*:object*/, from /*:object*/) /*:void*/ {
        for(var key in from)
            if(own(from, key) && key !== 'default' && !isHiddenKey(key) && !own(exportsObject, key))
                exportsObject[key] = (function(name) {
                    return new Accessor(function() {
                        return layerGet(from, name);
                    }, null, true);
                })(key);
    };

    /*
     * runtime.loader
     * How a specifier becomes source text: replaceable by the host. The default
     * reads a file relative to the importing module (WSH: ADODB.Stream as UTF-8).
     */
    runtime.loader = function(path /*:string*/) /*:string*/ {
        var stream = new ActiveXObject("ADODB.Stream")
            , text;

        stream.Type    = 2;
        stream.Charset = "utf-8";
        stream.Open();
        stream.LoadFromFile(path);
        text = stream.ReadText();
        stream.Close();

        return text;
    };

    /*
     * resolveSpecifier
     * A relative specifier against the importing module's folder (`base`, or the
     * module being evaluated).
     */
    function resolveSpecifier(specifier /*:string*/, base /*:?string*/) /*:string*/ {
        if(base == null)
            base = moduleStack.length ? moduleStack[moduleStack.length - 1].path : '';

        if(/^\.\.?[\\\/]/.test(specifier) && base.length)
            return base.replace(/[^\\\/]*$/, '') + specifier.replace(/^\.[\\\/]/, '');

        return specifier;
    }

    /*
     * runtime.importModule
     * Loads and evaluates a module once (keyed by resolved path), and returns its
     * namespace. A module imported during its own evaluation (a cycle) gets the
     * namespace as it is so far. Compiled code compiles the module; the
     * interpreter passes an `evaluator(source, record)` that interprets it, and
     * its own path as `base`.
     */
    runtime.importModule = function(specifier /*:string*/, evaluator /*:?function*/, base /*:?string*/) /*:object*/ {
        var path = resolveSpecifier(specifier, base)
            , record, source;

        if(own(modules, '$' + path))
            return modules['$' + path].exports;

        record = { path: path, exports: runtime.withPrototype({}, null) };
        record.exports[SymbolToStringTag.key] = 'Module';
        hide(record.exports, SymbolToStringTag.key);
        modules['$' + path] = record;
        source = runtime.loader(path);
        moduleStack.push(record);

        try {
            // Without the header's footer: draining jobs belongs to the program
            // that imported it, after it ends.
            if(evaluator != null)
                evaluator(source, record);
            else
                runtime.globalEval(String(baseline(source, { use: ['module'], ban: ['headers'] })));
        } finally {
            moduleStack.pop();
        }

        return record.exports;
    };

    runtime.importDynamic = function(specifier /*:any*/) /*:object*/ {
        return PromiseFunction['try'](function() {
            return runtime.importModule(String(specifier));
        });
    };

    runtime.importMeta = function() /*:object*/ {
        return { url: moduleStack.length ? moduleStack[moduleStack.length - 1].path : '' };
    };

    // -- Private names (§6.2.12) --

    var privateCounter = 0;

    /*
     * PrivateName
     * One class's private name: a hidden key for fields, or a method / accessor
     * kept on the name itself, with the instance carrying a brand.
     */
    function PrivateName(name /*:string*/) {
        this.name   = name;
        this.key    = '\x01priv\x01' + (++privateCounter) + '\x01' + name;
        this.kind   = 'field';
        this.method = null;
        this.getter = null;
        this.setter = null;
    }

    runtime.privateName = function(name /*:string*/) /*:PrivateName*/ {
        return new PrivateName(name);
    };

    /*
     * runtime.privateMethod
     * Records a private method or accessor on its name. Instance members brand
     * instances through the class's field list; static ones brand the class now.
     */
    runtime.privateMethod = function(key /*:PrivateName*/, kind /*:string*/, fn /*:function*/, isStatic /*:boolean*/, Class /*:?function*/) /*:void*/ {
        runtime.named(fn, key, kind === 'get' || kind === 'set' ? kind : null);

        if(kind === 'get') {
            key.kind = 'accessor';
            key.getter = fn;
        } else if(kind === 'set') {
            key.kind = 'accessor';
            key.setter = fn;
        } else {
            key.kind = 'method';
            key.method = fn;
        }

        if(isStatic) {
            Class[key.key] = key;
            hide(Class, key.key);

            return;
        }

        // `Class` is the class's field list here: instances get the brand there.
        if(Class.brands == null)
            Class.brands = [];

        if(indexOf(Class.brands, key) < 0)
            Class.brands.push(key);
    };

    /*
     * runtime.privGet / privSet / privHas
     * PrivateGet / PrivateSet (§7.3.31, §7.3.32) and `#x in o` (§13.10.1): the
     * object must carry the name, or a TypeError follows.
     */
    runtime.privGet = function(object /*:any*/, key /*:PrivateName*/) /*:any*/ {
        if(!(object instanceof Object || typeof object === 'function') || !own(object, key.key))
            throw new TypeError("Cannot read private member #" + key.name + " from an object whose class did not declare it");

        if(key.kind === 'field')
            return object[key.key];

        if(key.kind === 'method')
            return key.method;

        if(key.getter == null)
            throw new TypeError("'#" + key.name + "' was defined without a getter");

        return key.getter.call(object);
    };

    runtime.privSet = function(object /*:any*/, key /*:PrivateName*/, value /*:any*/) /*:any*/ {
        if(!(object instanceof Object || typeof object === 'function') || !own(object, key.key))
            throw new TypeError("Cannot write private member #" + key.name + " to an object whose class did not declare it");

        if(key.kind === 'field') {
            object[key.key] = value;
        } else if(key.kind === 'method') {
            throw new TypeError("Private method #" + key.name + " is not writable");
        } else if(key.setter == null) {
            throw new TypeError("'#" + key.name + "' was defined without a setter");
        } else {
            key.setter.call(object, value);
        }

        return value;
    };

    runtime.privHas = function(object /*:any*/, key /*:PrivateName*/) /*:boolean*/ {
        if(!(object instanceof Object) && typeof object !== 'function')
            throw new TypeError("Cannot use 'in' operator to search for a private field in a non-object");

        return own(object, key.key);
    };

    // -- Decorators (ESX proposal, TC39 stage 2.7, with decorator metadata) --
    // R-DECO-1: a decorated class keeps one Decoration through its evaluation.
    // Element decorators are evaluated with the element (before its computed
    // key) and applied once every element is defined: static methods, getters,
    // setters and auto-accessors, then non-static ones, then static fields, then
    // non-static fields, then the class decorators, each element's decorators
    // last to first with a context of their own. Initializers added through
    // addInitializer run as the proposal places them.

    /*
     * runtime.autoAccessor
     * The getter and setter of `accessor x`, over its private storage.
     */
    runtime.autoAccessor = function(storage /*:PrivateName*/) /*:object*/ {
        return {
            get: function() { return runtime.privGet(this, storage); }
            , set: function(value) { runtime.privSet(this, storage, value); }
        };
    };

    /*
     * Decoration
     * The state of one decorated class's evaluation. `classDecorators` were
     * evaluated before the class heritage; the metadata object inherits the
     * superclass's (Symbol.metadata).
     */
    function Decoration(classDecorators /*:Array*/, Class /*:function*/, Super /*:any*/, name /*:any*/) {
        var parent = typeof Super === 'function' ? layerGet(Super, SymbolMetadata.key) : null;

        this.classDecorators = classDecorators;
        this.Class           = Class;
        this.name            = name;
        this.elements        = [];
        this.staticExtra     = [];
        this.instanceExtra   = [];
        this.classExtra      = [];
        this.metadata        = runtime.withPrototype({}, isObject(parent) ? parent : null);
    }

    runtime.decorations = function(classDecorators /*:Array*/, Class /*:function*/, Super /*:any*/, name /*:any*/) /*:Decoration*/ {
        return new Decoration(classDecorators, Class, Super, name);
    };

    /*
     * Decoration.prototype.element
     * Records an element: kind is method, getter, setter, field or accessor;
     * `key` is a property key or a PrivateName; `target` is the prototype or
     * the class. Returns its index, by which a field's initializer finds it.
     */
    Decoration.prototype.element = function(kind /*:string*/, target /*:object*/, key /*:any*/, isStatic /*:boolean*/, decorators /*:Array*/) /*:number*/ {
        this.elements.push({ kind: kind, target: target, key: key, isStatic: isStatic, isPrivate: key instanceof PrivateName, decorators: decorators, initializers: [], extra: [] });

        return this.elements.length - 1;
    };

    /*
     * Decoration.prototype.initializer / after
     * A decorated field's (or auto-accessor storage's) initializer, which passes
     * the value through the decorators' initializers, outermost first; and the
     * hook defineField calls once the field exists, which runs the initializers
     * that element's decorators added.
     */
    Decoration.prototype.initializer = function(index /*:number*/, initializer /*:?function*/) /*:function*/ {
        var element = this.elements[index];

        return function() {
            var value = initializer == null ? void null : initializer.call(this);

            for(var position = 0; position < element.initializers.length; ++position)
                value = element.initializers[position].call(this, value);

            return value;
        };
    };

    Decoration.prototype.after = function(index /*:number*/) /*:function*/ {
        var element = this.elements[index];

        return function(target) {
            runInitializers(element.extra, target);
        };
    };

    function runInitializers(list /*:Array*/, receiver /*:any*/) /*:void*/ {
        for(var index = 0; index < list.length; ++index)
            list[index].call(receiver);
    }

    /*
     * Decoration.prototype.start
     * Construction's first step after the private methods: the initializers
     * non-static method, getter and setter decorators added.
     */
    Decoration.prototype.start = function(instance /*:object*/) /*:void*/ {
        runInitializers(this.instanceExtra, instance);
    };

    /*
     * decoratorName / decoratorAccess
     * context.name (a private element's is "#name") and context.access: has,
     * and get and set as the kind allows, on any object given to them.
     */
    function decoratorName(key /*:any*/) /*:any*/ {
        if(key instanceof PrivateName)
            return '#' + key.name;

        return typeof key === 'string' && key.charCodeAt(0) === 1 && own(symbolsByKey, key) ? symbolsByKey[key] : key;
    }

    function decoratorAccess(element /*:object*/) /*:object*/ {
        var key    = element.key
            , access = {}
            , kind   = element.kind;

        access.has = function(object) {
            return element.isPrivate ? runtime.privHas(object, key) : (isObject(object) ? key in object : false);
        };

        if(kind !== 'setter') {
            access.get = function(object) {
                return element.isPrivate ? runtime.privGet(object, key) : layerGet(object, key);
            };
        }

        if(kind === 'setter' || kind === 'field' || kind === 'accessor') {
            access.set = function(object, value) {
                var current;

                if(element.isPrivate) {
                    runtime.privSet(object, key, value);

                    return;
                }

                current = object[key];

                if(current instanceof Accessor)
                    current.write(object, value, true);
                else
                    object[key] = value;
            };
        }

        return access;
    }

    /*
     * Decoration.prototype.decorate
     * Applies one element's decorators, last to first. Each gets a fresh
     * context; addInitializer is refused once that element is done. A method,
     * getter or setter decorator returns a replacement function or undefined; a
     * field decorator an initializer or undefined; an accessor decorator an
     * object with get, set and init, each a function or undefined.
     */
    Decoration.prototype.decorate = function(element /*:object*/) /*:void*/ {
        var done       = false
            , kind       = element.kind
            , extra      = element.kind === 'field' || element.kind === 'accessor' ? element.extra : element.isStatic ? this.staticExtra : this.instanceExtra
            , value      = this.currentValue(element)
            , context, result;

        function accept(fn /*:any*/, what /*:string*/) /*:?function*/ {
            if(fn !== void null && typeof fn !== 'function')
                throw new TypeError("A " + kind + " decorator's " + what + " must be a function or undefined");

            return fn;
        }

        for(var index = element.decorators.length - 1; index >= 0; --index) {
            context = {
                kind: kind
                , name: decoratorName(element.key)
                , 'static': element.isStatic
                , 'private': element.isPrivate
                , access: decoratorAccess(element)
                , metadata: this.metadata
                , addInitializer: function(initializer) {
                    if(done)
                        throw new TypeError("Cannot add initializers after decoration has completed");

                    extra.push(callable(initializer, "addInitializer"));
                }
            };

            result = callable(element.decorators[index], "A decorator").call(void null, kind === 'accessor' ? { get: value.get, set: value.set } : value, context);

            if(kind === 'accessor') {
                if(result === void null)
                    continue;

                if(!isObject(result))
                    throw new TypeError("An accessor decorator must return an object or undefined");

                value = { get: accept(layerGet(result, 'get'), 'get') || value.get, set: accept(layerGet(result, 'set'), 'set') || value.set };

                if(accept(layerGet(result, 'init'), 'init') != null)
                    element.initializers.unshift(layerGet(result, 'init'));
            } else if(accept(result, 'result') != null) {
                if(kind === 'field')
                    element.initializers.unshift(result);
                else
                    value = result;
            }
        }

        done = true;
        this.replaceValue(element, value);
    };

    /*
     * Decoration.prototype.currentValue / replaceValue
     * What a decorator receives for an element, and how the final value takes
     * its place: on the target's property, or on the PrivateName record every
     * instance's brand points at.
     */
    Decoration.prototype.currentValue = function(element /*:object*/) /*:any*/ {
        var key = element.key
            , slot;

        if(element.kind === 'field')
            return void null;

        if(element.isPrivate)
            return element.kind === 'method' ? key.method : element.kind === 'getter' ? key.getter : element.kind === 'setter' ? key.setter : { get: key.getter, set: key.setter };

        slot = element.target[key];

        if(element.kind === 'method')
            return slot;

        return element.kind === 'getter' ? slot.get : element.kind === 'setter' ? slot.set : { get: slot.get, set: slot.set };
    };

    Decoration.prototype.replaceValue = function(element /*:object*/, value /*:any*/) /*:void*/ {
        var key = element.key
            , slot;

        if(element.kind === 'field')
            return;

        if(element.isPrivate) {
            if(element.kind === 'method')
                key.method = value;
            else if(element.kind === 'getter')
                key.getter = value;
            else if(element.kind === 'setter')
                key.setter = value;
            else {
                key.getter = value.get;
                key.setter = value.set;
            }

            return;
        }

        if(element.kind === 'method') {
            element.target[key] = value;

            return;
        }

        slot = element.target[key];

        if(element.kind === 'getter')
            slot.get = value;
        else if(element.kind === 'setter')
            slot.set = value;
        else {
            slot.get = value.get;
            slot.set = value.set;
        }
    };

    /*
     * Decoration.prototype.apply
     * Runs at the start of the class's static elements, once every element is
     * defined: the element decorators in their groups, then the class
     * decorators (a class decorator returns a replacement or undefined), then
     * the static method initializers. The metadata lands on the final class.
     */
    Decoration.prototype.apply = function() /*:void*/ {
        var groups = [
                function(element) { return element.isStatic && element.kind !== 'field'; }
                , function(element) { return !element.isStatic && element.kind !== 'field'; }
                , function(element) { return element.isStatic && element.kind === 'field'; }
                , function(element) { return !element.isStatic && element.kind === 'field'; }
            ]
            , self = this
            , done = false
            , result;

        for(var group = 0; group < groups.length; ++group)
            for(var index = 0; index < this.elements.length; ++index)
                if(groups[group](this.elements[index]) && this.elements[index].decorators.length)
                    this.decorate(this.elements[index]);

        for(index = this.classDecorators.length - 1; index >= 0; --index) {
            result = callable(this.classDecorators[index], "A decorator").call(void null, this.Class, {
                kind: 'class'
                , name: this.name
                , metadata: this.metadata
                , addInitializer: function(initializer) {
                    if(done)
                        throw new TypeError("Cannot add initializers after decoration has completed");

                    self.classExtra.push(callable(initializer, "addInitializer"));
                }
            });

            if(result !== void null) {
                if(typeof result !== 'function')
                    throw new TypeError("A class decorator must return a function or undefined");

                this.Class = result;
            }
        }

        done = true;
        this.Class[SymbolMetadata.key] = this.metadata;
        runInitializers(this.staticExtra, this.Class);
    };

    /*
     * Decoration.prototype.finish
     * After the static fields and blocks: the class decorators' initializers,
     * with `this` the final class, which the class expression evaluates to.
     */
    Decoration.prototype.finish = function() /*:function*/ {
        runInitializers(this.classExtra, this.Class);

        return this.Class;
    };

    // -- Templates --

    /*
     * runtime.template
     * A template object (§13.2.8.4 GetTemplateObject): the cooked strings, with
     * the raw strings as `.raw`. Created once per call site by compiled code.
     */
    runtime.template = function(cooked /*:Array*/, raw /*:Array*/) /*:Array*/ {
        cooked.raw = raw;
        hide(cooked, 'raw');

        return cooked;
    };

    // -- Iteration (§7.4) --

    /*
     * IteratorRecord
     * Wraps an iterator for compiled code: step() advances and reports whether a
     * value came (in .value); close() and abort() are IteratorClose for normal and
     * throw completions. A record that finished or threw is never closed again.
     */
    function IteratorRecord(iterator /*:object*/, next /*:any*/) {
        this.iterator = iterator;
        this.next     = next;
        this.done     = false;
        this.value    = void null;
    }

    IteratorRecord.prototype.step = function() /*:boolean*/ {
        var result;

        if(this.done)
            return false;

        try {
            result = this.next.call(this.iterator);

            if(!(result instanceof Object))
                throw new TypeError("Iterator result is not an object");

            if(layerGet(result, 'done')) {
                this.done = true;

                return false;
            }

            this.value = layerGet(result, 'value');
        } catch(error) {
            this.done = true;

            throw error;
        }

        return true;
    };

    IteratorRecord.prototype.rest = function() /*:Array*/ {
        var out = [];

        while(this.step())
            out.push(this.value);

        return out;
    };

    IteratorRecord.prototype.close = function() /*:void*/ {
        var closer, result;

        if(this.done)
            return;

        this.done = true;
        closer = layerGet(this.iterator, 'return');

        if(closer == null)
            return;

        result = closer.call(this.iterator);

        if(!(result instanceof Object))
            throw new TypeError("Iterator return() result is not an object");
    };

    IteratorRecord.prototype.abort = function() /*:void*/ {
        var closer;

        if(this.done)
            return;

        this.done = true;

        try {
            closer = layerGet(this.iterator, 'return');

            if(closer != null)
                closer.call(this.iterator);
        } catch(ignored) {
            // A throw completion wins over errors from return() (§7.4.11 step 5).
        }
    };

    /*
     * runtime.iterator
     * GetIterator(value, sync) (§7.4.3).
     */
    runtime.iterator = function(value /*:any*/) /*:IteratorRecord*/ {
        var method, iterator;

        method = value == null ? null : layerGet(value, SymbolIterator.key);

        if(typeof method !== 'function')
            throw new TypeError((value === null ? "null" : typeof value) + " is not iterable");

        iterator = method.call(value);

        if(!(iterator instanceof Object))
            throw new TypeError("Result of the Symbol.iterator method is not an object");

        return new IteratorRecord(iterator, layerGet(iterator, 'next'));
    };

    /*
     * runtime.spreadInto
     * Appends every value an iterable produces.
     */
    runtime.spreadInto = function(array /*:Array*/, iterable /*:any*/) /*:Array*/ {
        var record = runtime.iterator(iterable);

        while(record.step())
            array.push(record.value);

        return array;
    };

    // -- Symbols (§20.4) --

    var symbolCounter = 0
        , symbolsByKey  = {};

    /*
     * SymbolValue
     * A Symbol: an object whose `key` is a unique internal string, so native
     * property access with it as a key (which converts it with toString) works.
     */
    function SymbolValue(description /*:any*/) {
        this.description = description;
        this.key = '\x01sym\x01' + (++symbolCounter) + '\x01' + (description === void null ? '' : String(description));
        symbolsByKey[this.key] = this;
    }

    SymbolValue.prototype.toString = function() /*:string*/ {
        return this.key;
    };

    /*
     * isSymbolEnumerable
     * Symbol-keyed properties are enumerable unless defined otherwise.
     */
    function isSymbolEnumerable(object /*:object*/, key /*:string*/) /*:boolean*/ {
        return !own(object, HIDDEN + key);
    }

    var SymbolIterator      = new SymbolValue('Symbol.iterator')
        , SymbolAsyncIterator = new SymbolValue('Symbol.asyncIterator')
        , SymbolHasInstance   = new SymbolValue('Symbol.hasInstance')
        , SymbolToStringTag   = new SymbolValue('Symbol.toStringTag')
        , SymbolDispose       = new SymbolValue('Symbol.dispose')
        , SymbolAsyncDispose  = new SymbolValue('Symbol.asyncDispose')
        , SymbolMatch         = new SymbolValue('Symbol.match')
        , SymbolMatchAll      = new SymbolValue('Symbol.matchAll')
        , SymbolReplace       = new SymbolValue('Symbol.replace')
        , SymbolSearch        = new SymbolValue('Symbol.search')
        , SymbolSplit         = new SymbolValue('Symbol.split')
        , SymbolMetadata      = new SymbolValue('Symbol.metadata');

    /*
     * BigIntValue
     * A BigInt: interned by value, so === compares values (CONTRACT.md D5).
     * Arithmetic operators throw through valueOf.
     */
    function BigIntValue(digits /*:string*/) {
        this.digits = digits;
    }

    BigIntValue.prototype.toString = function(radix /*:?number*/) /*:string*/ {
        if(radix == null || radix === 10)
            return this.digits;

        return bigToRadix(this.digits, radix);
    };

    BigIntValue.prototype.valueOf = function() /*:void*/ {
        throw new TypeError("BigInt arithmetic is not supported (CONTRACT.md D5)");
    };

    var bigints = {};

    /*
     * runtime.bigint
     * The interned BigInt for a decimal digit string (with optional '-').
     */
    runtime.bigint = function(digits /*:string*/) /*:BigIntValue*/ {
        var key = '$' + digits;

        if(!own(bigints, key))
            bigints[key] = new BigIntValue(digits);

        return bigints[key];
    };

    /*
     * bigToRadix
     * A non-negative decimal digit string in another radix (BigInt toString).
     */
    function bigToRadix(digits /*:string*/, radix /*:number*/) /*:string*/ {
        var negative = digits.charAt(0) === '-'
            , limbs    = natFromDigits(negative ? digits.slice(1) : digits, 10)
            , out      = ''
            , zero, remainder;

        if(radix < 2 || radix > 36)
            throw new RangeError("toString() radix must be between 2 and 36");

        convert: while(true) {
            remainder = 0;
            zero      = true;

            for(var index = limbs.length - 1; index >= 0; --index) {
                var value = remainder * LIMB + limbs[index];

                limbs[index] = Math.floor(value / radix);
                remainder    = value % radix;

                if(limbs[index] !== 0)
                    zero = false;
            }

            out = '0123456789abcdefghijklmnopqrstuvwxyz'.charAt(remainder) + out;

            if(zero)
                break convert;
        }

        return (negative ? '-' : '') + out;
    }

    // -- Built-ins the runtime installs (CONTRACT.md §8; Phase 4 completes) --

    /*
     * install
     * Sets a global or built-in property, hidden from compiled for-in. A function
     * is named by the key it is first installed under, as the spec names its
     * built-in functions (§10.3.4 CreateBuiltinFunction); JScript functions have
     * no name of their own.
     */
    function install(object /*:object*/, key /*:string*/, value /*:any*/) /*:void*/ {
        object[key] = value;

        if(typeof value === 'function' && !own(value, 'name'))
            runtime.named(value, key, null);

        if(object instanceof Object)
            hide(object, key);
    }

    // -- Iterators (§27.1) --

    /*
     * isObject
     * Whether a value is an Object in the spec's sense. Symbols and BigInts are
     * runtime objects natively (CONTRACT.md D6); host objects are not instances
     * of Object but are objects.
     */
    function isObject(value /*:any*/) /*:boolean*/ {
        var type = runtime.typeOf(value);

        return (type === 'object' && value !== null) || type === 'function';
    }

    /*
     * toNumber
     * ToNumber (§7.1.4), which refuses a Symbol; a BigInt refuses through valueOf.
     */
    function toNumber(value /*:any*/) /*:number*/ {
        if(value instanceof SymbolValue)
            throw new TypeError("Cannot convert a Symbol value to a number");

        return +value;
    }

    /*
     * IteratorPrototype
     * %Iterator.prototype% (§27.1.4). Every built-in iterator inherits it, so its
     * helpers work on array, string, Map, Set and generator iterators alike.
     */
    var IteratorPrototype = {}
        , ITERATOR_STATE    = '\x01bl\x01iter';

    install(IteratorPrototype, SymbolIterator.key, function() {
        return this;
    });

    /*
     * iteratorKind
     * The constructor of one kind of built-in iterator (%ArrayIteratorPrototype%
     * and the others, §23.1.5.2): an instance keeps its step function hidden, and
     * the kind's prototype holds the one shared next().
     */
    function iteratorKind(tag /*:string*/) /*:function*/ {
        var Kind = function(step /*:function*/) {
            this[ITERATOR_STATE] = step;
            hide(this, ITERATOR_STATE);
        };

        Kind.prototype = runtime.withPrototype({}, IteratorPrototype);

        install(Kind.prototype, 'next', function() /*:object*/ {
            if(!(this instanceof Kind) || !own(this, ITERATOR_STATE))
                throw new TypeError(tag + " next method called on an incompatible receiver");

            return this[ITERATOR_STATE]();
        });

        install(Kind.prototype, SymbolToStringTag.key, tag);

        return Kind;
    }

    var ArrayIterator    = iteratorKind('Array Iterator')
        , StringIterator = iteratorKind('String Iterator')
        , MapIterator    = iteratorKind('Map Iterator')
        , SetIterator    = iteratorKind('Set Iterator');

    /*
     * indexable
     * ToObject for the array methods, except that a String object reads as its
     * string: JScript does not index String objects, and methods always receive
     * strings boxed.
     */
    function indexable(value /*:any*/, what /*:string*/) /*:any*/ {
        var object = toObject(value, what);

        return objectToString.call(object) === '[object String]' ? String(object) : object;
    }

    /*
     * listIterator
     * CreateArrayIterator (§23.1.5.1): the keys, values or entries of an
     * array-like, reading its length again at every step.
     */
    function listIterator(target /*:any*/, kind /*:string*/) /*:object*/ {
        var index = 0;

        return new ArrayIterator(function() /*:object*/ {
            if(target == null || index >= lengthOf(target)) {
                target = null;

                return { value: void null, done: true };
            }

            var position = index++;

            return { value: kind === 'keys' ? position : kind === 'values' ? elementAt(target, position) : [position, elementAt(target, position)], done: false };
        });
    }

    function arrayValues() /*:object*/ {
        return listIterator(indexable(this, "Array.prototype.values"), 'values');
    }

    /*
     * stringValues
     * The string iterator, by code point (§22.1.5.1).
     */
    function stringValues() /*:object*/ {
        var text  = thisString(this, "[Symbol.iterator]")
            , index = 0;

        return new StringIterator(function() /*:object*/ {
            var cp;

            if(text == null || index >= text.length) {
                text = null;

                return { value: void null, done: true };
            }

            cp = codePointAt(text, index);
            index += cp > 0xFFFF ? 2 : 1;

            return { value: fromCodePoint(cp), done: false };
        });
    }

    // Array.prototype[Symbol.iterator] is the same function as values (§23.1.3.40).
    runtime.named(arrayValues, 'values', null);
    install(Array.prototype, SymbolIterator.key, arrayValues);
    install(String.prototype, SymbolIterator.key, stringValues);

    /*
     * getIteratorDirect
     * GetIteratorDirect (§7.4.2): an object as its own iterator, its next method
     * read once.
     */
    function getIteratorDirect(object /*:any*/) /*:IteratorRecord*/ {
        if(!isObject(object))
            throw new TypeError("Iterator helper called on a non-object");

        return new IteratorRecord(object, layerGet(object, 'next'));
    }

    /*
     * getIteratorFlattenable
     * GetIteratorFlattenable (§7.4.6): an iterable's iterator, or the object itself
     * when it has no Symbol.iterator method. Strings are iterated only when
     * `strings` is true (Iterator.from); flatMap rejects every primitive.
     */
    function getIteratorFlattenable(value /*:any*/, strings /*:boolean*/) /*:IteratorRecord*/ {
        var method, iterator;

        if(!isObject(value) && !(strings && typeof value === 'string'))
            throw new TypeError(runtime.typeOf(value) + " is not an iterator or iterable");

        method   = layerGet(value, SymbolIterator.key);
        iterator = method == null ? value : callable(method, "Symbol.iterator").call(value);

        if(!isObject(iterator))
            throw new TypeError("Result of the Symbol.iterator method is not an object");

        return getIteratorDirect(iterator);
    }

    /*
     * thisIterator / closeOnError
     * The receiver checks the helpers make (§27.1.4 step 1-4): `this` must be an
     * object, and when an argument is invalid the receiver is closed before the
     * error is thrown (IteratorClose with a throw completion).
     */
    function thisIterator(object /*:any*/, what /*:string*/) /*:object*/ {
        if(!isObject(object))
            throw new TypeError("Iterator.prototype." + what + " called on a non-object");

        return object;
    }

    function closeOnError(object /*:object*/, error /*:Error*/) /*:void*/ {
        new IteratorRecord(object, null).abort();

        throw error;
    }

    function helperFunction(object /*:object*/, fn /*:any*/, what /*:string*/) /*:function*/ {
        if(typeof fn !== 'function')
            closeOnError(object, new TypeError("Iterator.prototype." + what + ": " + runtime.typeOf(fn) + " is not a function"));

        return fn;
    }

    /*
     * helperLimit
     * The take / drop argument (§27.1.4.11 steps 3-7): a number that is not NaN,
     * as an integer at least 0 (or Infinity).
     */
    function helperLimit(object /*:object*/, limit /*:any*/, what /*:string*/) /*:number*/ {
        var number;

        try {
            number = toNumber(limit);
        } catch(error) {
            closeOnError(object, error);
        }

        if(number !== number)
            closeOnError(object, new RangeError("Iterator.prototype." + what + ": " + String(limit) + " must be a number"));

        number = toInteger(number);

        if(number < 0)
            closeOnError(object, new RangeError("Iterator.prototype." + what + ": " + number + " must be positive"));

        return number;
    }

    var DONE = { toString: function() { return '[baseline done]'; } };

    /*
     * IteratorHelper
     * An object of %IteratorHelperPrototype% (§27.1.2.1), written as the generator
     * the spec describes: step(helper) runs the closure up to its next Yield and
     * returns the value or DONE. `inner` is flatMap's current inner iterator,
     * which return() closes before the underlying one.
     */
    function IteratorHelper(record /*:IteratorRecord*/, step /*:function*/) {
        this[ITERATOR_STATE] = { record: record, step: step, inner: null, state: 'start', counter: 0 };
        hide(this, ITERATOR_STATE);
    }

    IteratorHelper.prototype = runtime.withPrototype({}, IteratorPrototype);

    function helperState(object /*:any*/, what /*:string*/) /*:object*/ {
        if(!(object instanceof IteratorHelper) || !own(object, ITERATOR_STATE))
            throw new TypeError("Iterator Helper " + what + " method called on an incompatible receiver");

        return object[ITERATOR_STATE];
    }

    install(IteratorHelper.prototype, 'next', function() /*:object*/ {
        var helper = helperState(this, 'next')
            , value;

        if(helper.state === 'running')
            throw new TypeError("Generator is already running");

        if(helper.state === 'done')
            return { value: void null, done: true };

        helper.state = 'running';

        try {
            value = helper.step(helper);
        } catch(error) {
            helper.state = 'done';

            throw error;
        }

        helper.state = value === DONE ? 'done' : 'suspended';

        return value === DONE ? { value: void null, done: true } : { value: value, done: false };
    });

    // return() (§27.1.2.1.2): before the first next() it closes the underlying
    // iterator; at a Yield it is a return completion there, which closes flatMap's
    // inner iterator and then the underlying one (IfAbruptCloseIterator).
    install(IteratorHelper.prototype, 'return', function() /*:object*/ {
        var helper = helperState(this, 'return')
            , inner;

        if(helper.state === 'running')
            throw new TypeError("Generator is already running");

        if(helper.state === 'done')
            return { value: void null, done: true };

        if(helper.state === 'start') {
            helper.state = 'done';
            helper.record.close();

            return { value: void null, done: true };
        }

        helper.state = 'running';
        inner        = helper.inner;
        helper.inner = null;

        try {
            if(inner != null) {
                try {
                    inner.close();
                } catch(error) {
                    helper.record.abort();

                    throw error;
                }
            }

            helper.record.close();
        } finally {
            helper.state = 'done';
        }

        return { value: void null, done: true };
    });

    install(IteratorHelper.prototype, SymbolToStringTag.key, 'Iterator Helper');

    /*
     * helperCall
     * Calls a helper's function with `this` undefined; a throw closes the
     * iterator first (IfAbruptCloseIterator).
     */
    function helperCall(record /*:IteratorRecord*/, fn /*:function*/, args /*:Array*/) /*:any*/ {
        try {
            return functionApply.call(fn, void null, args);
        } catch(error) {
            record.abort();

            throw error;
        }
    }

    /*
     * IteratorFunction
     * The global Iterator (§27.1.3.1): an abstract class, constructible only as the
     * parent of a subclass. A direct `new Iterator()` gives an object whose
     * constructor is Iterator.prototype's own, so that tells the two apart.
     */
    var IteratorFunction = function() {
        var ctor = this instanceof IteratorFunction ? this.constructor : null;

        if(ctor == null || ctor === IteratorFunction || ctor instanceof Accessor)
            throw new TypeError("Abstract class Iterator not directly constructable");
    };

    IteratorFunction.prototype = IteratorPrototype;

    /*
     * ignorePrototypeSetter
     * SetterThatIgnoresPrototypeProperties (§27.1.4.1, §27.1.4.14): the setter of
     * Iterator.prototype's constructor and Symbol.toStringTag, which refuses to
     * change Iterator.prototype itself but lets an iterator shadow the property.
     */
    function ignorePrototypeSetter(key /*:string*/) /*:function*/ {
        return function(value /*:any*/) /*:void*/ {
            var current;

            if(!isObject(this))
                throw new TypeError("Cannot set " + key + " on a non-object");

            if(this === IteratorPrototype)
                throw new TypeError("Cannot assign to read only property of Iterator.prototype");

            current = own(this, key) ? this[key] : null;

            if(current instanceof Accessor)
                current.write(this, value, true);
            else
                this[key] = value;
        };
    }

    runtime.defineAccessor(IteratorPrototype, 'constructor', function() { return IteratorFunction; }, ignorePrototypeSetter('constructor'), false);
    runtime.defineAccessor(IteratorPrototype, SymbolToStringTag.key, function() { return 'Iterator'; }, ignorePrototypeSetter(SymbolToStringTag.key), false);

    // The lazy helpers (§27.1.4.2-.12): each returns an Iterator Helper whose step
    // is the spec's closure.

    install(IteratorPrototype, 'map', function(mapper /*:function*/) /*:object*/ {
        var object = thisIterator(this, 'map');

        helperFunction(object, mapper, 'map');

        return new IteratorHelper(getIteratorDirect(object), function(helper) {
            if(!helper.record.step())
                return DONE;

            return helperCall(helper.record, mapper, [helper.record.value, helper.counter++]);
        });
    });

    install(IteratorPrototype, 'filter', function(predicate /*:function*/) /*:object*/ {
        var object = thisIterator(this, 'filter');

        helperFunction(object, predicate, 'filter');

        return new IteratorHelper(getIteratorDirect(object), function(helper) {
            while(helper.record.step()) {
                var value = helper.record.value;

                if(helperCall(helper.record, predicate, [value, helper.counter++]))
                    return value;
            }

            return DONE;
        });
    });

    install(IteratorPrototype, 'take', function(limit /*:number*/) /*:object*/ {
        var object    = thisIterator(this, 'take')
            , remaining = helperLimit(object, limit, 'take');

        return new IteratorHelper(getIteratorDirect(object), function(helper) {
            if(remaining === 0) {
                helper.record.close();

                return DONE;
            }

            if(remaining !== Infinity)
                --remaining;

            return helper.record.step() ? helper.record.value : DONE;
        });
    });

    install(IteratorPrototype, 'drop', function(limit /*:number*/) /*:object*/ {
        var object    = thisIterator(this, 'drop')
            , remaining = helperLimit(object, limit, 'drop');

        return new IteratorHelper(getIteratorDirect(object), function(helper) {
            while(remaining > 0) {
                if(remaining !== Infinity)
                    --remaining;

                if(!helper.record.step())
                    return DONE;
            }

            return helper.record.step() ? helper.record.value : DONE;
        });
    });

    install(IteratorPrototype, 'flatMap', function(mapper /*:function*/) /*:object*/ {
        var object = thisIterator(this, 'flatMap');

        helperFunction(object, mapper, 'flatMap');

        return new IteratorHelper(getIteratorDirect(object), function(helper) {
            while(true) {
                if(helper.inner == null) {
                    if(!helper.record.step())
                        return DONE;

                    var mapped = helperCall(helper.record, mapper, [helper.record.value, helper.counter++]);

                    try {
                        helper.inner = getIteratorFlattenable(mapped, false);
                    } catch(error) {
                        helper.record.abort();

                        throw error;
                    }
                }

                try {
                    if(helper.inner.step())
                        return helper.inner.value;
                } catch(error) {
                    helper.inner = null;
                    helper.record.abort();

                    throw error;
                }

                helper.inner = null;
            }
        });
    });

    // The eager helpers (§27.1.4.3-.13).

    install(IteratorPrototype, 'reduce', function(reducer /*:function*/) /*:any*/ {
        var object = thisIterator(this, 'reduce')
            , record, accumulator, counter;

        helperFunction(object, reducer, 'reduce');
        record = getIteratorDirect(object);

        if(arguments.length > 1) {
            accumulator = arguments[1];
            counter     = 0;
        } else {
            if(!record.step())
                throw new TypeError("Reduce of empty iterator with no initial value");

            accumulator = record.value;
            counter     = 1;
        }

        while(record.step())
            accumulator = helperCall(record, reducer, [accumulator, record.value, counter++]);

        return accumulator;
    });

    install(IteratorPrototype, 'toArray', function() /*:Array*/ {
        return getIteratorDirect(thisIterator(this, 'toArray')).rest();
    });

    install(IteratorPrototype, 'forEach', function(fn /*:function*/) /*:void*/ {
        var object = thisIterator(this, 'forEach')
            , record, counter = 0;

        helperFunction(object, fn, 'forEach');
        record = getIteratorDirect(object);

        while(record.step())
            helperCall(record, fn, [record.value, counter++]);
    });

    /*
     * searchBy
     * some / every / find (§27.1.4.4, .6, .12): stop at the first value the
     * predicate decides on, closing the iterator normally.
     */
    function searchBy(object /*:any*/, predicate /*:any*/, kind /*:string*/) /*:any*/ {
        var record, counter = 0, value;

        thisIterator(object, kind);
        helperFunction(object, predicate, kind);
        record = getIteratorDirect(object);

        // `some` and `find` stop at a true answer, `every` at a false one.
        while(record.step()) {
            value = record.value;

            if(!!helperCall(record, predicate, [value, counter++]) !== (kind === 'every')) {
                record.close();

                return kind === 'some' ? true : kind === 'every' ? false : value;
            }
        }

        return kind === 'some' ? false : kind === 'every' ? true : void null;
    }

    install(IteratorPrototype, 'some', function(predicate) { return searchBy(this, predicate, 'some'); });
    install(IteratorPrototype, 'every', function(predicate) { return searchBy(this, predicate, 'every'); });
    install(IteratorPrototype, 'find', function(predicate) { return searchBy(this, predicate, 'find'); });

    /*
     * WrapForValidIterator
     * %WrapForValidIteratorPrototype% (§27.1.3.2.1.1): what Iterator.from returns
     * for an iterator that does not inherit Iterator.prototype.
     */
    function WrapForValidIterator(record /*:IteratorRecord*/) {
        this[ITERATOR_STATE] = record;
        hide(this, ITERATOR_STATE);
    }

    WrapForValidIterator.prototype = runtime.withPrototype({}, IteratorPrototype);

    function wrappedRecord(object /*:any*/) /*:IteratorRecord*/ {
        if(!(object instanceof WrapForValidIterator) || !own(object, ITERATOR_STATE))
            throw new TypeError("next method called on an incompatible receiver");

        return object[ITERATOR_STATE];
    }

    install(WrapForValidIterator.prototype, 'next', function() /*:any*/ {
        var record = wrappedRecord(this);

        return callable(record.next, "next").call(record.iterator);
    });

    install(WrapForValidIterator.prototype, 'return', function() /*:any*/ {
        var iterator = wrappedRecord(this).iterator
            , closer   = layerGet(iterator, 'return');

        if(closer == null)
            return { value: void null, done: true };

        return callable(closer, "return").call(iterator);
    });

    install(IteratorFunction, 'from', function(value /*:any*/) /*:object*/ {
        var record = getIteratorFlattenable(value, true);

        if(record.iterator instanceof IteratorFunction)
            return record.iterator;

        return new WrapForValidIterator(record);
    });

    install(global, 'Iterator', IteratorFunction);

    /*
     * DisposableStackFunction / AsyncDisposableStackFunction
     * DisposableStack (§27.3) and AsyncDisposableStack (§27.4): a capability
     * the program adds to by hand and disposes once; afterwards every method
     * but dispose throws a ReferenceError.
     */
    var STACK_STATE = '\x01bl\x01stack';

    var DisposableStackFunction = function() {
        return newStack(this, DisposableStackFunction, "DisposableStack");
    };

    var AsyncDisposableStackFunction = function() {
        return newStack(this, AsyncDisposableStackFunction, "AsyncDisposableStack");
    };

    function newStack(self /*:any*/, Constructor /*:function*/, name /*:string*/) /*:object*/ {
        if(!(self instanceof Constructor) || own(self, STACK_STATE))
            throw new TypeError("Constructor " + name + " requires 'new'");

        self[STACK_STATE] = { kind: Constructor, disposed: false, capability: new DisposeCapability() };
        hide(self, STACK_STATE);

        return self;
    }

    /*
     * stackState
     * The receiver's state: it must be a stack of the given kind, and, unless
     * `disposedOk`, not yet disposed.
     */
    function stackState(object /*:any*/, Constructor /*:function*/, what /*:string*/, disposedOk /*:boolean*/) /*:object*/ {
        var state = isObject(object) && own(object, STACK_STATE) ? object[STACK_STATE] : null;

        if(state == null || state.kind !== Constructor)
            throw new TypeError(what + " called on an incompatible receiver");

        if(state.disposed && !disposedOk)
            throw new ReferenceError(what + ": the stack has already been disposed");

        return state;
    }

    (function() {
        var kinds = [[DisposableStackFunction, 'DisposableStack', 'sync', 'dispose', SymbolDispose], [AsyncDisposableStackFunction, 'AsyncDisposableStack', 'async', 'disposeAsync', SymbolAsyncDispose]];

        for(var index = 0; index < kinds.length; ++index)
            stackMethods(kinds[index][0], kinds[index][1], kinds[index][2], kinds[index][3], kinds[index][4]);

        function stackMethods(Constructor /*:function*/, name /*:string*/, hint /*:string*/, disposer /*:string*/, symbol /*:SymbolValue*/) /*:void*/ {
            var proto = Constructor.prototype;

            install(proto, 'use', function(value /*:any*/) /*:any*/ {
                stackState(this, Constructor, name + ".prototype.use", false).capability.add(value, hint, null);

                return value;
            });

            install(proto, 'adopt', function(value /*:any*/, onDispose /*:function*/) /*:any*/ {
                var capability = stackState(this, Constructor, name + ".prototype.adopt", false).capability;

                callable(onDispose, name + ".prototype.adopt");
                capability.add(void null, hint, function() {
                    return onDispose.call(void null, value);
                });

                return value;
            });

            install(proto, 'defer', function(onDispose /*:function*/) /*:void*/ {
                stackState(this, Constructor, name + ".prototype.defer", false).capability.add(void null, hint, callable(onDispose, name + ".prototype.defer"));
            });

            install(proto, 'move', function() /*:object*/ {
                var state  = stackState(this, Constructor, name + ".prototype.move", false)
                    , result = new Constructor();

                result[STACK_STATE].capability = state.capability;
                state.capability = new DisposeCapability();
                state.disposed   = true;

                return result;
            });

            runtime.defineAccessor(proto, 'disposed', function() {
                return stackState(this, Constructor, "get " + name + ".prototype.disposed", true).disposed;
            }, null, false);

            install(proto, SymbolToStringTag.key, name);
            install(proto, disposer, hint === 'sync' ? function() /*:void*/ {
                var state = stackState(this, Constructor, name + ".prototype.dispose", true);

                if(state.disposed)
                    return;

                state.disposed = true;
                state.capability.dispose();
            } : function() /*:object*/ {
                var capability = newCapability()
                    , state;

                try {
                    state = stackState(this, Constructor, name + ".prototype.disposeAsync", true);
                } catch(error) {
                    capability.reject(error);

                    return capability.promise;
                }

                if(state.disposed) {
                    capability.resolve(void null);
                } else {
                    state.disposed = true;
                    state.capability.disposeAsync(capability);
                }

                return capability.promise;
            });

            install(proto, symbol.key, proto[disposer]);
            install(global, name, Constructor);
        }
    })();

    /*
     * SymbolFunction
     * The global Symbol (§20.4.1): a function, not a constructor.
     */
    var SymbolFunction = function(description /*:any*/) /*:SymbolValue*/ {
        if(this instanceof SymbolFunction)
            throw new TypeError("Symbol is not a constructor");

        return new SymbolValue(description === void null ? void null : String(description));
    };

    SymbolFunction.iterator      = SymbolIterator;
    SymbolFunction.asyncIterator = SymbolAsyncIterator;
    SymbolFunction.hasInstance   = SymbolHasInstance;
    SymbolFunction.toStringTag   = SymbolToStringTag;
    SymbolFunction.dispose       = SymbolDispose;
    SymbolFunction.asyncDispose  = SymbolAsyncDispose;
    SymbolFunction.match         = SymbolMatch;
    SymbolFunction.matchAll      = SymbolMatchAll;
    SymbolFunction.replace       = SymbolReplace;
    SymbolFunction.search        = SymbolSearch;
    SymbolFunction.split         = SymbolSplit;
    SymbolFunction.metadata      = SymbolMetadata;
    SymbolFunction.prototype     = SymbolValue.prototype;
    install(global, 'Symbol', SymbolFunction);

    /*
     * BigIntFunction
     * The global BigInt (§21.2.1): BigInt(value) for integers and integer strings.
     */
    var BigIntFunction = function(value /*:any*/) /*:BigIntValue*/ {
        var text;

        if(this instanceof BigIntFunction)
            throw new TypeError("BigInt is not a constructor");

        if(value instanceof BigIntValue)
            return value;

        if(typeof value === 'number') {
            if(value !== Math.floor(value) || value !== value || value === Infinity || value === -Infinity)
                throw new RangeError("The number " + value + " cannot be converted to a BigInt");

            text = value < 0 ? '-' + natToDecimal(natFromDigits(String(-value), 10)) : String(value);

            if(Math.abs(value) > MAX_SAFE)
                text = (value < 0 ? '-' : '') + exactInteger(Math.abs(value));

            return runtime.bigint(text);
        }

        text = String(value).replace(/^\s+|\s+$/g, function($0, $$, $_) {
            return '';
        });

        if(!/^-?[0-9]+$/.test(text))
            throw new SyntaxError("Cannot convert " + text + " to a BigInt");

        return runtime.bigint(text.replace(/^(-?)0+(?=\d)/, function($0, $1, $$, $_) {
            return $1;
        }));
    };

    BigIntFunction.prototype = BigIntValue.prototype;
    install(global, 'BigInt', BigIntFunction);

    /*
     * exactInteger
     * The exact decimal digits of an integral Number above 2^53.
     */
    function exactInteger(value /*:number*/) /*:string*/ {
        var limbs = [0]
            , bits  = value.toString(2);

        return natToDecimal(natFromDigits(bits, 2));
    }

    // -- Spec'd built-ins (CONTRACT.md §8) --
    // Each is installed unconditionally, replacing any earlier polyfill, and
    // reads user objects through the property layer where the spec does a [[Get]].

    /*
     * toObject / toLength / toInteger / callable
     * ToObject (§7.1.18), ToLength (§7.1.20), ToIntegerOrInfinity (§7.1.5), and the
     * IsCallable check the array methods make.
     */
    function toObject(value /*:any*/, what /*:string*/) /*:object*/ {
        if(value == null)
            throw new TypeError(what + " called on null or undefined");

        return (value instanceof Object) ? value : Object(value);
    }

    function toInteger(value /*:any*/) /*:number*/ {
        var number = +value;

        if(number !== number)
            return 0;

        if(number === Infinity || number === -Infinity)
            return number;

        return number < 0 ? -Math.floor(-number) : Math.floor(number);
    }

    function toLength(value /*:any*/) /*:number*/ {
        var length = toInteger(value);

        return length <= 0 ? 0 : Math.min(length, MAX_SAFE);
    }

    function callable(fn /*:any*/, what /*:string*/) /*:function*/ {
        if(typeof fn !== 'function')
            throw new TypeError(what + ": " + (fn === null ? "null" : typeof fn) + " is not a function");

        return fn;
    }

    /*
     * lengthOf / elementAt / hasElement
     * The length and elements of an array-like, read through the layer; strings
     * index by character.
     */
    function lengthOf(object /*:any*/) /*:number*/ {
        return toLength(typeof object === 'string' ? object.length : layerGet(object, 'length'));
    }

    function elementAt(object /*:any*/, index /*:number*/) /*:any*/ {
        return typeof object === 'string' ? object.charAt(index) : layerGet(object, String(index));
    }

    function hasElement(object /*:any*/, index /*:number*/) /*:boolean*/ {
        return typeof object === 'string' ? index < object.length : String(index) in object;
    }

    /*
     * relativeIndex
     * A relative start/end argument clamped to [0, length] (§23.1.3 steps).
     */
    function relativeIndex(value /*:any*/, length /*:number*/, missing /*:number*/) /*:number*/ {
        var relative = value === void null ? missing : toInteger(value);

        return relative < 0 ? Math.max(length + relative, 0) : Math.min(relative, length);
    }

    var ArrayProto  = Array.prototype
        , StringProto = String.prototype
        , nativeSplice  = ArrayProto.splice
        , nativeUnshift = ArrayProto.unshift
        , nativeConcat  = ArrayProto.concat;

    // Array.prototype (§23.1.3)

    install(ArrayProto, 'forEach', function(fn /*:function*/, self /*:any*/) /*:void*/ {
        var object = toObject(this, "Array.prototype.forEach")
            , length = lengthOf(object);

        callable(fn, "Array.prototype.forEach");

        for(var index = 0; index < length; ++index)
            if(hasElement(object, index))
                fn.call(self, elementAt(object, index), index, object);
    });

    install(ArrayProto, 'map', function(fn /*:function*/, self /*:any*/) /*:Array*/ {
        var object = toObject(this, "Array.prototype.map")
            , length = lengthOf(object)
            , out    = new Array(length);

        callable(fn, "Array.prototype.map");

        for(var index = 0; index < length; ++index)
            if(hasElement(object, index))
                out[index] = fn.call(self, elementAt(object, index), index, object);

        return out;
    });

    install(ArrayProto, 'filter', function(fn /*:function*/, self /*:any*/) /*:Array*/ {
        var object = toObject(this, "Array.prototype.filter")
            , length = lengthOf(object)
            , out    = [];

        callable(fn, "Array.prototype.filter");

        for(var index = 0; index < length; ++index) {
            if(!hasElement(object, index))
                continue;

            var value = elementAt(object, index);

            if(fn.call(self, value, index, object))
                out.push(value);
        }

        return out;
    });

    /*
     * reduceBy
     * reduce / reduceRight (§23.1.3.24, §23.1.3.25): the first present element seeds
     * the accumulator when no initial value is given.
     */
    function reduceBy(object /*:object*/, fn /*:function*/, args /*:object*/, step /*:number*/, what /*:string*/) /*:any*/ {
        var length = lengthOf(object)
            , index  = step > 0 ? 0 : length - 1
            , value, found = args.length > 1;

        callable(fn, what);

        if(found) {
            value = args[1];
        } else {
            seek: for(; index >= 0 && index < length; index += step) {
                if(hasElement(object, index)) {
                    value = elementAt(object, index);
                    found = true;
                    index += step;

                    break seek;
                }
            }

            if(!found)
                throw new TypeError(what + " of an empty array with no initial value");
        }

        for(; index >= 0 && index < length; index += step)
            if(hasElement(object, index))
                value = fn(value, elementAt(object, index), index, object);

        return value;
    }

    install(ArrayProto, 'reduce', function(fn /*:function*/) /*:any*/ {
        return reduceBy(toObject(this, "Array.prototype.reduce"), fn, arguments, 1, "Array.prototype.reduce");
    });

    install(ArrayProto, 'reduceRight', function(fn /*:function*/) /*:any*/ {
        return reduceBy(toObject(this, "Array.prototype.reduceRight"), fn, arguments, -1, "Array.prototype.reduceRight");
    });

    /*
     * findBy
     * find / findIndex / findLast / findLastIndex / some / every (§23.1.3), which
     * visit holes as undefined (find*) or skip them (some / every).
     */
    function findBy(object /*:object*/, fn /*:function*/, self /*:any*/, step /*:number*/, kind /*:string*/) /*:any*/ {
        var length = lengthOf(object)
            , index  = step > 0 ? 0 : length - 1
            , value;

        callable(fn, "Array.prototype." + kind);

        for(; index >= 0 && index < length; index += step) {
            if((kind === 'some' || kind === 'every') && !hasElement(object, index))
                continue;

            value = elementAt(object, index);

            if(kind === 'every') {
                if(!fn.call(self, value, index, object))
                    return false;
            } else if(fn.call(self, value, index, object)) {
                return kind === 'some' ? true : (kind.indexOf('Index') >= 0 ? index : value);
            }
        }

        return kind === 'every' ? true : kind === 'some' ? false : (kind.indexOf('Index') >= 0 ? -1 : void null);
    }

    install(ArrayProto, 'find', function(fn, self) { return findBy(toObject(this, "find"), fn, self, 1, 'find'); });
    install(ArrayProto, 'findIndex', function(fn, self) { return findBy(toObject(this, "findIndex"), fn, self, 1, 'findIndex'); });
    install(ArrayProto, 'findLast', function(fn, self) { return findBy(toObject(this, "findLast"), fn, self, -1, 'findLast'); });
    install(ArrayProto, 'findLastIndex', function(fn, self) { return findBy(toObject(this, "findLastIndex"), fn, self, -1, 'findLastIndex'); });
    install(ArrayProto, 'some', function(fn, self) { return findBy(toObject(this, "some"), fn, self, 1, 'some'); });
    install(ArrayProto, 'every', function(fn, self) { return findBy(toObject(this, "every"), fn, self, 1, 'every'); });

    /*
     * sameValueZero
     * SameValueZero (§7.2.10), for includes / Map / Set.
     */
    function sameValueZero(a /*:any*/, b /*:any*/) /*:boolean*/ {
        return a === b || (a !== a && b !== b);
    }

    install(ArrayProto, 'indexOf', function(search /*:any*/, from /*:any*/) /*:number*/ {
        var object = toObject(this, "Array.prototype.indexOf")
            , length = lengthOf(object);

        for(var index = relativeIndex(from, length, 0); index < length; ++index)
            if(hasElement(object, index) && elementAt(object, index) === search)
                return index;

        return -1;
    });

    install(ArrayProto, 'lastIndexOf', function(search /*:any*/) /*:number*/ {
        var object = toObject(this, "Array.prototype.lastIndexOf")
            , length = lengthOf(object)
            , index  = arguments.length > 1 ? toInteger(arguments[1]) : length - 1;

        index = index < 0 ? length + index : Math.min(index, length - 1);

        for(; index >= 0; --index)
            if(hasElement(object, index) && elementAt(object, index) === search)
                return index;

        return -1;
    });

    install(ArrayProto, 'includes', function(search /*:any*/, from /*:any*/) /*:boolean*/ {
        var object = toObject(this, "Array.prototype.includes")
            , length = lengthOf(object);

        for(var index = relativeIndex(from, length, 0); index < length; ++index)
            if(sameValueZero(elementAt(object, index), search))
                return true;

        return false;
    });

    install(ArrayProto, 'at', function(position /*:any*/) /*:any*/ {
        var object = toObject(this, "Array.prototype.at")
            , length = lengthOf(object)
            , index  = toInteger(position);

        index = index < 0 ? length + index : index;

        return index < 0 || index >= length ? void null : elementAt(object, index);
    });

    install(ArrayProto, 'fill', function(value /*:any*/, start /*:any*/, end /*:any*/) /*:object*/ {
        var object = toObject(this, "Array.prototype.fill")
            , length = lengthOf(object);

        for(var index = relativeIndex(start, length, 0), stop = relativeIndex(end, length, length); index < stop; ++index)
            object[index] = value;

        return object;
    });

    /*
     * flatten
     * FlattenIntoArray (§23.1.3.13.1).
     */
    function flatten(target /*:Array*/, source /*:any*/, depth /*:number*/, fn /*:?function*/, self /*:any*/) /*:Array*/ {
        var length = lengthOf(source);

        for(var index = 0; index < length; ++index) {
            if(!hasElement(source, index))
                continue;

            var value = elementAt(source, index);

            if(fn != null)
                value = fn.call(self, value, index, source);

            if(depth > 0 && isArray(value))
                flatten(target, value, depth - 1, null, null);
            else
                target.push(value);
        }

        return target;
    }

    install(ArrayProto, 'flat', function(depth /*:any*/) /*:Array*/ {
        return flatten([], toObject(this, "Array.prototype.flat"), depth === void null ? 1 : toInteger(depth), null, null);
    });

    install(ArrayProto, 'flatMap', function(fn /*:function*/, self /*:any*/) /*:Array*/ {
        return flatten([], toObject(this, "Array.prototype.flatMap"), 1, callable(fn, "Array.prototype.flatMap"), self);
    });

    install(ArrayProto, 'keys', function() { return listIterator(indexable(this, "Array.prototype.keys"), 'keys'); });
    install(ArrayProto, 'values', arrayValues);
    install(ArrayProto, 'entries', function() { return listIterator(indexable(this, "Array.prototype.entries"), 'entries'); });

    // ES2023 copying methods.
    install(ArrayProto, 'toReversed', function() /*:Array*/ {
        var object = toObject(this, "toReversed")
            , out    = [];

        for(var index = lengthOf(object) - 1; index >= 0; --index)
            out.push(elementAt(object, index));

        return out;
    });

    install(ArrayProto, 'toSorted', function(compare /*:?function*/) /*:Array*/ {
        var out = ArrayProto.slice.call(toObject(this, "toSorted"), 0);

        return compare === void null ? out.sort() : out.sort(callable(compare, "toSorted"));
    });

    install(ArrayProto, 'with', function(position /*:any*/, value /*:any*/) /*:Array*/ {
        var object = toObject(this, "with")
            , length = lengthOf(object)
            , index  = toInteger(position)
            , out    = [];

        index = index < 0 ? length + index : index;

        if(index < 0 || index >= length)
            throw new RangeError("Invalid index");

        for(var item = 0; item < length; ++item)
            out.push(item === index ? value : elementAt(object, item));

        return out;
    });

    // JScript repairs (jscript-quirks.js): splice(start) removes to the end, and
    // unshift returns the new length.
    install(ArrayProto, 'splice', function(start /*:any*/, count /*:any*/) /*:Array*/ {
        var args = [];

        for(var index = 0; index < arguments.length; ++index)
            args.push(arguments[index]);

        if(args.length === 1)
            args.push(lengthOf(this) - relativeIndex(start, lengthOf(this), 0));

        return nativeSplice.apply(this, args);
    });

    install(ArrayProto, 'unshift', function() /*:number*/ {
        nativeUnshift.apply(this, arguments);

        return lengthOf(this);
    });

    // Array (§23.1.2)

    install(Array, 'isArray', isArray);

    install(Array, 'of', function() /*:Array*/ {
        var out = [];

        for(var index = 0; index < arguments.length; ++index)
            out.push(arguments[index]);

        return out;
    });

    install(Array, 'from', function(items /*:any*/, fn /*:?function*/, self /*:any*/) /*:Array*/ {
        var out = []
            , method, record, length;

        if(fn !== void null)
            callable(fn, "Array.from");

        if(items == null)
            throw new TypeError("Array.from requires an array-like or iterable");

        method = layerGet(items, SymbolIterator.key);

        if(method != null) {
            record = runtime.iterator(items);

            for(var index = 0; record.step(); ++index)
                out.push(fn !== void null ? fn.call(self, record.value, index) : record.value);

            return out;
        }

        length = lengthOf(items);

        for(index = 0; index < length; ++index)
            out.push(fn !== void null ? fn.call(self, elementAt(items, index), index) : elementAt(items, index));

        return out;
    });

    // Object (§20.1.2)

    install(Object, 'keys', function(object /*:any*/) /*:Array*/ {
        return ownKeys(toObject(object, "Object.keys"));
    });

    install(Object, 'values', function(object /*:any*/) /*:Array*/ {
        var target = toObject(object, "Object.values")
            , keys   = ownKeys(target)
            , out    = [];

        for(var index = 0; index < keys.length; ++index)
            out.push(layerGet(target, keys[index]));

        return out;
    });

    install(Object, 'entries', function(object /*:any*/) /*:Array*/ {
        var target = toObject(object, "Object.entries")
            , keys   = ownKeys(target)
            , out    = [];

        for(var index = 0; index < keys.length; ++index)
            out.push([keys[index], layerGet(target, keys[index])]);

        return out;
    });

    install(Object, 'assign', function(target /*:any*/) /*:object*/ {
        var to = toObject(target, "Object.assign");

        for(var index = 1; index < arguments.length; ++index)
            runtime.copyData(to, arguments[index], null);

        return to;
    });

    install(Object, 'fromEntries', function(iterable /*:any*/) /*:object*/ {
        var out    = {}
            , record = runtime.iterator(iterable);

        while(record.step())
            out[runtime.toKey(layerGet(record.value, '0'))] = layerGet(record.value, '1');

        return out;
    });

    /*
     * sameValue
     * SameValue (§7.2.9), for Object.is and the RegExp methods.
     */
    function sameValue(a /*:any*/, b /*:any*/) /*:boolean*/ {
        if(a === b)
            return a !== 0 || 1 / a === 1 / b;

        return a !== a && b !== b;
    }

    install(Object, 'is', function(a /*:any*/, b /*:any*/) /*:boolean*/ {
        return sameValue(a, b);
    });

    install(Object, 'hasOwn', function(object /*:any*/, key /*:any*/) /*:boolean*/ {
        return own(toObject(object, "Object.hasOwn"), runtime.toKey(key));
    });

    install(Object, 'getOwnPropertyNames', function(object /*:any*/) /*:Array*/ {
        var target = toObject(object, "Object.getOwnPropertyNames")
            , out    = ownKeys(target);

        for(var key in target)
            if(own(target, key) && key.slice(0, HIDDEN.length) === HIDDEN && own(target, key.slice(HIDDEN.length)) && !isHiddenKey(key.slice(HIDDEN.length)))
                out.push(key.slice(HIDDEN.length));

        if(isArray(target) || typeof object === 'string')
            out.push('length');

        return out;
    });

    install(Object, 'getOwnPropertySymbols', function(object /*:any*/) /*:Array*/ {
        var target = toObject(object, "Object.getOwnPropertySymbols")
            , out    = [];

        for(var key in target)
            if(own(target, key) && key.slice(0, 5) === '\x01sym\x01' && own(symbolsByKey, key))
                out.push(symbolsByKey[key]);

        return out;
    });

    install(Object, 'defineProperty', function(object /*:any*/, key /*:any*/, descriptor /*:any*/) /*:object*/ {
        var name, get, set;

        if(!(object instanceof Object) && typeof object !== 'function')
            throw new TypeError("Object.defineProperty called on a non-object or a host object (CONTRACT.md D3)");

        name = runtime.toKey(key);

        if(!(descriptor instanceof Object))
            throw new TypeError("Property description must be an object");

        get = layerGet(descriptor, 'get');
        set = layerGet(descriptor, 'set');

        if(get !== void null || set !== void null) {
            if('value' in descriptor || 'writable' in descriptor)
                throw new TypeError("A property cannot be both an accessor and have a value");

            runtime.defineAccessor(object, name, get == null ? null : callable(get, "getter"), set == null ? null : callable(set, "setter"), !!layerGet(descriptor, 'enumerable'));

            return object;
        }

        if('value' in descriptor) {
            if(own(object, name) && object[name] instanceof Accessor)
                delete object[name];

            object[name] = layerGet(descriptor, 'value');
        }

        if(!layerGet(descriptor, 'enumerable'))
            hide(object, name);

        return object;
    });

    install(Object, 'defineProperties', function(object /*:any*/, properties /*:any*/) /*:object*/ {
        var keys = ownKeys(toObject(properties, "Object.defineProperties"));

        for(var index = 0; index < keys.length; ++index)
            Object.defineProperty(object, keys[index], layerGet(properties, keys[index]));

        return object;
    });

    install(Object, 'getOwnPropertyDescriptor', function(object /*:any*/, key /*:any*/) /*:any*/ {
        var target = toObject(object, "Object.getOwnPropertyDescriptor")
            , name   = runtime.toKey(key)
            , value;

        if(!own(target, name))
            return void null;

        value = target[name];

        if(value instanceof Accessor)
            return { get: value.get == null ? void null : value.get, set: value.set == null ? void null : value.set, enumerable: isEnumerable(target, name), configurable: true };

        return { value: value, writable: true, enumerable: isEnumerable(target, name), configurable: true };
    });

    install(Object, 'create', function(proto /*:any*/, properties /*:any*/) /*:object*/ {
        var object = runtime.withPrototype({}, proto);

        if(properties !== void null)
            Object.defineProperties(object, properties);

        return object;
    });

    install(Object, 'getPrototypeOf', function(object /*:any*/) /*:any*/ {
        var target = toObject(object, "Object.getPrototypeOf")
            , ctor   = target.constructor;

        // ES3 has no [[Prototype]] access; the constructor's prototype is the best
        // available answer (CONTRACT.md D14).
        if(typeof ctor === 'function' && ctor.prototype !== target)
            return ctor.prototype;

        return target === Object.prototype ? null : Object.prototype;
    });

    /*
     * integrity
     * The integrity level Object.freeze / seal / preventExtensions recorded on an
     * object: 3 frozen, 2 sealed, 1 not extensible, 0 none. The levels are
     * reported, not enforced (CONTRACT.md D27).
     */
    var INTEGRITY = '\x01bl\x01integrity';

    function integrity(object /*:any*/) /*:number*/ {
        if(!isObject(object))
            return 3;

        if(!(object instanceof Object) && typeof object !== 'function')
            return 0;

        return own(object, INTEGRITY) ? object[INTEGRITY] : 0;
    }

    function setIntegrity(object /*:any*/, level /*:number*/) /*:any*/ {
        if((object instanceof Object || typeof object === 'function') && integrity(object) < level) {
            object[INTEGRITY] = level;
            hide(object, INTEGRITY);
        }

        return object;
    }

    install(Object, 'freeze', function(object) { return setIntegrity(object, 3); });
    install(Object, 'seal', function(object) { return setIntegrity(object, 2); });
    install(Object, 'preventExtensions', function(object) { return setIntegrity(object, 1); });
    install(Object, 'isFrozen', function(object) { return integrity(object) >= 3; });
    install(Object, 'isSealed', function(object) { return integrity(object) >= 2; });
    install(Object, 'isExtensible', function(object) { return integrity(object) < 1; });

    install(Object, 'groupBy', function(items /*:any*/, fn /*:function*/) /*:object*/ {
        var out = runtime.withPrototype({}, null);

        groupBy(items, fn, "Object.groupBy", runtime.toKey, function(key, value) {
            if(!own(out, key))
                out[key] = [];

            out[key].push(value);
        });

        return out;
    });

    // Object.prototype.toString reads Symbol.toStringTag (§20.1.3.6). JScript passes
    // the global object for a null or undefined receiver, so those two cannot be
    // told apart from it here (toString-null, CONTRACT.md D15).
    var nativeObjectToString = Object.prototype.toString;

    install(Object.prototype, 'toString', function() /*:string*/ {
        if(this instanceof Object && SymbolToStringTag.key in this) {
            var tag = layerGet(this, SymbolToStringTag.key);

            if(typeof tag === 'string')
                return '[object ' + tag + ']';
        }

        // An engine RegExp has [[RegExpMatcher]] (builtinTag "RegExp").
        if(this instanceof Object && own(this, '\x01bl\x01regex'))
            return '[object RegExp]';

        return nativeObjectToString.call(this);
    });

    // String.prototype (§22.1.3)

    /*
     * thisString
     * RequireObjectCoercible(this) then ToString (the String.prototype methods).
     */
    function thisString(value /*:any*/, what /*:string*/) /*:string*/ {
        if(value == null)
            throw new TypeError("String.prototype." + what + " called on null or undefined");

        return String(value);
    }

    var WHITESPACE = '[\\x09\\x0A\\x0B\\x0C\\x0D\\x20\\xA0\\u1680\\u2000-\\u200A\\u202F\\u205F\\u3000\\uFEFF' + fromCharCode(0x2028) + fromCharCode(0x2029) + ']';
    var LEADING    = new NativeRegExp('^' + WHITESPACE + '+')
        , TRAILING   = new NativeRegExp(WHITESPACE + '+$');

    install(StringProto, 'trim', function() /*:string*/ {
        return thisString(this, 'trim').replace(LEADING, '').replace(TRAILING, '');
    });

    install(StringProto, 'trimStart', function() /*:string*/ {
        return thisString(this, 'trimStart').replace(LEADING, '');
    });

    install(StringProto, 'trimEnd', function() /*:string*/ {
        return thisString(this, 'trimEnd').replace(TRAILING, '');
    });

    /*
     * padWith
     * padStart / padEnd (§22.1.3.17.2 StringPad).
     */
    function padWith(text /*:string*/, length /*:any*/, filler /*:any*/, atStart /*:boolean*/) /*:string*/ {
        var target = toLength(length)
            , fill   = filler === void null ? ' ' : String(filler)
            , pad    = '';

        if(target <= text.length || !fill.length)
            return text;

        while(pad.length < target - text.length)
            pad += fill;

        pad = pad.slice(0, target - text.length);

        return atStart ? pad + text : text + pad;
    }

    install(StringProto, 'padStart', function(length, filler) { return padWith(thisString(this, 'padStart'), length, filler, true); });
    install(StringProto, 'padEnd', function(length, filler) { return padWith(thisString(this, 'padEnd'), length, filler, false); });

    install(StringProto, 'startsWith', function(search /*:any*/, position /*:any*/) /*:boolean*/ {
        var text  = thisString(this, 'startsWith')
            , what  = String(search)
            , start = Math.min(Math.max(toInteger(position), 0), text.length);

        if(isRegExp(search))
            throw new TypeError("startsWith does not accept a regular expression");

        return text.slice(start, start + what.length) === what;
    });

    install(StringProto, 'endsWith', function(search /*:any*/, position /*:any*/) /*:boolean*/ {
        var text = thisString(this, 'endsWith')
            , what = String(search)
            , end  = position === void null ? text.length : Math.min(Math.max(toInteger(position), 0), text.length);

        if(isRegExp(search))
            throw new TypeError("endsWith does not accept a regular expression");

        return end - what.length >= 0 && text.slice(end - what.length, end) === what;
    });

    install(StringProto, 'includes', function(search /*:any*/, position /*:any*/) /*:boolean*/ {
        if(isRegExp(search))
            throw new TypeError("includes does not accept a regular expression");

        return thisString(this, 'includes').indexOf(String(search), toInteger(position)) >= 0;
    });

    install(StringProto, 'repeat', function(count /*:any*/) /*:string*/ {
        var times = toInteger(count);

        if(times < 0 || times === Infinity)
            throw new RangeError("Invalid count value");

        return repeat(thisString(this, 'repeat'), times);
    });

    install(StringProto, 'at', function(position /*:any*/) /*:any*/ {
        var text  = thisString(this, 'at')
            , index = toInteger(position);

        index = index < 0 ? text.length + index : index;

        return index < 0 || index >= text.length ? void null : text.charAt(index);
    });

    install(StringProto, 'codePointAt', function(position /*:any*/) /*:any*/ {
        var text  = thisString(this, 'codePointAt')
            , index = toInteger(position);

        return index < 0 || index >= text.length ? void null : codePointAt(text, index);
    });

    // Repair: substr with a negative start (substr-negative, §B.2.2.1).
    var nativeSubstr = StringProto.substr;

    install(StringProto, 'substr', function(start /*:any*/, length /*:any*/) /*:string*/ {
        var text  = thisString(this, 'substr')
            , begin = toInteger(start);

        if(begin < 0)
            begin = Math.max(text.length + begin, 0);

        return length === void null ? nativeSubstr.call(text, begin) : nativeSubstr.call(text, begin, length);
    });

    /*
     * nativeRegExpSplit
     * RegExp.prototype[Symbol.split] for a native RegExp (§22.2.6.14), on
     * JScript's matcher: it keeps the empty pieces and captures JScript's own
     * split drops (split-captures, split-empty-match).
     */
    var nativeSplit = StringProto.split;

    function nativeRegExpSplit(text /*:string*/, separator /*:RegExp*/, max /*:number*/) /*:Array*/ {
        var out = []
            , pattern, last, match, position;

        if(max === 0)
            return out;

        pattern = new NativeRegExp(separator.source, 'g' + (separator.ignoreCase ? 'i' : '') + (separator.multiline ? 'm' : ''));

        if(!text.length)
            return pattern.test(text) ? out : [text];

        last = 0;

        scan: for(position = 0; position < text.length; ) {
            pattern.lastIndex = position;
            match = pattern.exec(text);

            if(match == null)
                break scan;

            var end = match.index + match[0].length;

            if(end === last || match.index >= text.length || (match[0].length === 0 && match.index === last && position !== match.index)) {
                position = match.index + 1;

                continue scan;
            }

            if(match[0].length === 0 && match.index === 0) {
                position = 1;

                continue scan;
            }

            out.push(text.slice(last, match.index));

            if(out.length === max)
                return out;

            for(var group = 1; group < match.length; ++group) {
                out.push(match[group]);

                if(out.length === max)
                    return out;
            }

            last = end;
            position = end === match.index ? end + 1 : end;
        }

        out.push(text.slice(last));

        return out;
    }

    // -- Regular expressions (§22.2) --
    // A pattern JScript runs as the spec does stays a native RegExp. Any other —
    // the flags d, s, u, v and y, named groups, lookbehind, modifiers, and capture
    // groups whose results JScript gets wrong (CONTRACT.md D12) — runs on the
    // matcher below: the spec's pattern semantics (§22.2.2) as continuation-
    // passing closures over the PatternParser tree (section 4a). A matcher is
    // m(x, c): x is the state { e: end index, c: captures }, c the continuation;
    // it returns the final state or null. Indices are code units; in unicode mode
    // a character is read as a whole code point.

    var REGEX_STATE = '\x01bl\x01regex';

    /*
     * isLineTerminator / isRegexSpace / isBasicWord
     * The character sets of §22.2.2.9: LineTerminator, WhiteSpace plus
     * LineTerminator (\s), and the basic word characters (\w).
     */
    function isLineTerminator(cp /*:number*/) /*:boolean*/ {
        return cp === 10 || cp === 13 || cp === 0x2028 || cp === 0x2029;
    }

    function isRegexSpace(cp /*:number*/) /*:boolean*/ {
        return (cp >= 9 && cp <= 13) || cp === 32 || cp === 0xA0 || cp === 0x1680 || (cp >= 0x2000 && cp <= 0x200A) || cp === 0x2028 || cp === 0x2029 || cp === 0x202F || cp === 0x205F || cp === 0x3000 || cp === 0xFEFF;
    }

    function isBasicWord(cp /*:number*/) /*:boolean*/ {
        return (cp >= 48 && cp <= 57) || (cp >= 65 && cp <= 90) || (cp >= 97 && cp <= 122) || cp === 95;
    }

    /*
     * codePointBefore
     * The code point that ends at `index`, for matching backwards.
     */
    function codePointBefore(text /*:string*/, index /*:number*/) /*:number*/ {
        var low = text.charCodeAt(index - 1)
            , high;

        if(low >= 0xDC00 && low <= 0xDFFF && index >= 2) {
            high = text.charCodeAt(index - 2);

            if(high >= 0xD800 && high <= 0xDBFF)
                return (high - 0xD800) * 0x400 + (low - 0xDC00) + 0x10000;
        }

        return low;
    }

    /*
     * canonicalizer
     * Canonicalize(rer, ch) (§22.2.2.7.3). Without ignoreCase a character is
     * itself. With unicode, simple case folding; without, toUppercase, keeping a
     * character that maps to several, or from outside ASCII into it. Both use
     * JScript's case mapping of single code units (CONTRACT.md D12); results are
     * kept per character.
     */
    var foldCache  = {}
        , upperCache = {};

    function canonicalizer(rer /*:object*/) /*:function*/ {
        if(!rer.ignoreCase)
            return function(cp) { return cp; };

        return rer.unicode ? simpleFold : legacyUpper;
    }

    function legacyUpper(cp /*:number*/) /*:number*/ {
        var key = '$' + cp
            , upper, result;

        if(own(upperCache, key))
            return upperCache[key];

        result = cp;

        if(cp <= 0xFFFF) {
            upper = fromCharCode(cp).toUpperCase();

            if(upper.length === 1 && !(cp >= 128 && upper.charCodeAt(0) < 128))
                result = upper.charCodeAt(0);
        }

        upperCache[key] = result;

        return result;
    }

    // CaseFolding.txt simple (C and S) entries that are not lower(upper(c)):
    // symbols that fold into letters, and Greek and Cyrillic variant forms.
    // Cherokee folds to its capitals, which compare the same either way.
    var FOLD_EXTRA = {
        '$8486': 0x3C9, '$8490': 0x6B, '$8491': 0xE5, '$7838': 0xDF, '$962': 0x3C3, '$976': 0x3B2, '$977': 0x3B8
        , '$981': 0x3C6, '$982': 0x3C0, '$1008': 0x3BA, '$1009': 0x3C1, '$1013': 0x3B5, '$7835': 0x1E61, '$8126': 0x3B9
        , '$837': 0x3B9, '$383': 0x73, '$7296': 0x432, '$7297': 0x434, '$7298': 0x43E, '$7299': 0x441, '$7300': 0x442
        , '$7301': 0x442, '$7302': 0x44A, '$7303': 0x463, '$7304': 0xA64B
    };

    function simpleFold(cp /*:number*/) /*:number*/ {
        var key = '$' + cp
            , upper, lower, result;

        if(own(foldCache, key))
            return foldCache[key];

        if(own(FOLD_EXTRA, key))
            return foldCache[key] = simpleFold(FOLD_EXTRA[key]);

        result = cp;

        if(cp <= 0xFFFF) {
            upper = fromCharCode(cp).toUpperCase();
            lower = (upper.length === 1 ? upper : fromCharCode(cp)).toLowerCase();

            if(lower.length === 1)
                result = lower.charCodeAt(0);
        }

        foldCache[key] = result;

        return result;
    }

    /*
     * wordTest
     * WordCharacters(rer) (§22.2.2.9.4): with unicode and ignoreCase it adds the
     * two characters that fold into the basic set (U+017F, U+212A).
     */
    function wordTest(rer /*:object*/) /*:function*/ {
        var extra = rer.unicode && rer.ignoreCase;

        return function(cp) {
            return isBasicWord(cp) || (extra && (cp === 0x17F || cp === 0x212A));
        };
    }

    function regexIdentity(state /*:object*/) /*:object*/ {
        return state;
    }

    /*
     * RegexCompiler
     * Builds the matcher of one pattern. `program.text` holds the input while a
     * match runs; no callback can start another match of the same program
     * meanwhile, so the program can be shared by every RegExp with its source.
     */
    function RegexCompiler(program /*:object*/) {
        this.program = program;
    }

    RegexCompiler.prototype.compile = function(node /*:object*/, rer /*:object*/, forward /*:boolean*/) /*:function*/ {
        var compiler = this
            , program  = this.program
            , list, index;

        switch(node.kind) {
            case 'disjunction': {
                list = [];

                for(index = 0; index < node.alternatives.length; ++index)
                    list.push(this.compile(node.alternatives[index], rer, forward));

                if(list.length === 1)
                    return list[0];

                return function(x, c) {
                    for(var alternative = 0; alternative < list.length; ++alternative) {
                        var result = list[alternative](x, c);

                        if(result != null)
                            return result;
                    }

                    return null;
                };
            } break;

            case 'alternative': {
                list = [];

                for(index = 0; index < node.terms.length; ++index)
                    list.push(this.compile(node.terms[index], rer, forward));

                // A backward match (lookbehind) runs its terms right to left (§22.2.2.3).
                if(!forward)
                    list.reverse();

                return regexSequence(list);
            } break;

            case 'anchor': {
                return node.value === '^' ? function(x, c) {
                    var e = x.e;

                    return e === 0 || (rer.multiline && isLineTerminator(program.text.charCodeAt(e - 1))) ? c(x) : null;
                } : function(x, c) {
                    var e = x.e;

                    return e === program.text.length || (rer.multiline && isLineTerminator(program.text.charCodeAt(e))) ? c(x) : null;
                };
            } break;

            case 'escape': {
                if(node.letter === 'b' || node.letter === 'B')
                    return this.boundary(node.letter === 'b', rer);

                return this.characterMatcher(this.escapeTest(node.letter, rer), rer, forward);
            } break;

            case 'char':
            case 'dot':
            case 'class':
            case 'set': {
                return this.characterMatcher(this.setTest(node, rer), rer, forward);
            } break;

            case 'property': {
                throw inputError(UnsupportedError, "Unicode property escapes (\\" + (node.negated ? 'P' : 'p') + "{" + node.name + "}) need Unicode tables the runtime does not carry yet (CONTRACT.md §5)", null, null, null, null);
            } break;

            case 'group': {
                return this.group(node, rer, forward);
            } break;

            case 'look': {
                var body = this.compile(node.body, rer, !node.behind);

                if(node.negated) {
                    return function(x, c) {
                        return body(x, regexIdentity) != null ? null : c(x);
                    };
                }

                return function(x, c) {
                    var result = body(x, regexIdentity);

                    return result == null ? null : c({ e: x.e, c: result.c });
                };
            } break;

            case 'backref': {
                return this.backreference(node, rer, forward);
            } break;

            case 'quantifier': {
                return this.quantifier(node, rer, forward);
            } break;
        } // :switch kind

        throw internalError("the regex compiler received a " + node.kind + " node");
    };

    /*
     * regexSequence
     * Terms one after another: each continues into the rest.
     */
    function regexSequence(list /*:Array*/) /*:function*/ {
        var first, rest;

        if(!list.length)
            return function(x, c) { return c(x); };

        if(list.length === 1)
            return list[0];

        first = list[0];
        rest  = regexSequence(list.slice(1));

        return function(x, c) {
            return first(x, function(y) {
                return rest(y, c);
            });
        };
    }

    /*
     * RegexCompiler.prototype.characterMatcher
     * CharacterSetMatcher (§22.2.2.7.1): one character in the match direction,
     * accepted when test(cp) holds.
     */
    RegexCompiler.prototype.characterMatcher = function(test /*:function*/, rer /*:object*/, forward /*:boolean*/) /*:function*/ {
        var program = this.program
            , unicode = rer.unicode;

        var matcher = function(x, c) {
            var text = program.text
                , e    = x.e
                , cp;

            if(forward) {
                if(e >= text.length)
                    return null;

                cp = unicode ? codePointAt(text, e) : text.charCodeAt(e);

                return test(cp) ? c({ e: e + (cp > 0xFFFF ? 2 : 1), c: x.c }) : null;
            }

            if(e <= 0)
                return null;

            cp = unicode ? codePointBefore(text, e) : text.charCodeAt(e - 1);

            return test(cp) ? c({ e: e - (cp > 0xFFFF ? 2 : 1), c: x.c }) : null;
        };

        matcher.single = true;

        return matcher;
    };

    /*
     * RegexCompiler.prototype.escapeTest
     * CharacterClassEscape (§22.2.2.9.3): \d \D \s \S \w \W.
     */
    RegexCompiler.prototype.escapeTest = function(letter /*:string*/, rer /*:object*/) /*:function*/ {
        var lower = letter.toLowerCase()
            , test  = lower === 'd' ? function(cp) { return cp >= 48 && cp <= 57; } : lower === 's' ? isRegexSpace : wordTest(rer);

        return letter === lower ? test : function(cp) { return !test(cp); };
    };

    /*
     * RegexCompiler.prototype.setTest
     * The membership test of a character, '.', a class or a v-flag set. With
     * ignoreCase a character matches when some member canonicalizes as it does
     * (§22.2.2.7.1 step 1.c): members are canonicalized ahead of time, and a
     * class escape or a wide range is tried on the character's case variants.
     */
    RegexCompiler.prototype.setTest = function(node /*:object*/, rer /*:object*/) /*:function*/ {
        var canon = canonicalizer(rer)
            , set, wanted;

        if(node.kind === 'dot')
            return function(cp) { return rer.dotAll || !isLineTerminator(cp); };

        if(node.kind === 'char') {
            wanted = canon(node.cp);

            return rer.ignoreCase ? function(cp) { return canon(cp) === wanted; } : function(cp) { return cp === node.cp; };
        }

        set = node.kind === 'set' ? this.unicodeSet(node.raw, rer) : this.classSet(node.items, rer);

        if(rer.ignoreCase)
            set = caseClosedSet(set, canon);

        return node.negated ? function(cp) { return !set.has(cp); } : function(cp) { return set.has(cp); };
    };

    /*
     * CharSet
     * A set of code points: single points, ranges, and tests (class escapes).
     */
    function CharSet() {
        this.points = {};
        this.ranges = [];
        this.tests  = [];
    }

    CharSet.prototype.has = function(cp /*:number*/) /*:boolean*/ {
        var index;

        if(own(this.points, '$' + cp))
            return true;

        for(index = 0; index < this.ranges.length; ++index)
            if(cp >= this.ranges[index][0] && cp <= this.ranges[index][1])
                return true;

        for(index = 0; index < this.tests.length; ++index)
            if(this.tests[index](cp))
                return true;

        return false;
    };

    CharSet.prototype.addRange = function(from /*:number*/, to /*:number*/) /*:void*/ {
        if(to - from < 64) {
            for(var cp = from; cp <= to; ++cp)
                this.points['$' + cp] = true;
        } else {
            this.ranges.push([from, to]);
        }
    };

    /*
     * caseClosedSet
     * The set of characters that canonicalize as some member does: points and
     * narrow ranges by their canonical forms, wide ranges and tests through the
     * case variants of the character being matched.
     */
    function caseClosedSet(set /*:CharSet*/, canon /*:function*/) /*:object*/ {
        var canonical = {};

        for(var key in set.points)
            if(own(set.points, key))
                canonical['$' + canon(+key.slice(1))] = true;

        for(var index = 0; index < set.ranges.length; ++index)
            if(set.ranges[index][1] - set.ranges[index][0] <= 0x4000)
                for(var cp = set.ranges[index][0]; cp <= set.ranges[index][1]; ++cp)
                    canonical['$' + canon(cp)] = true;

        return {
            has: function(cp /*:number*/) /*:boolean*/ {
                var wanted = canon(cp)
                    , variants, variant;

                if(own(canonical, '$' + wanted))
                    return true;

                if(cp > 0xFFFF)
                    return set.has(cp);

                variants = [cp, wanted, fromCharCode(cp).toLowerCase(), fromCharCode(cp).toUpperCase(), fromCharCode(wanted).toUpperCase()];

                for(var position = 0; position < variants.length; ++position) {
                    variant = variants[position];

                    if(typeof variant === 'string') {
                        if(variant.length !== 1)
                            continue;

                        variant = variant.charCodeAt(0);
                    }

                    if(canon(variant) === wanted && set.has(variant))
                        return true;
                }

                return false;
            }
        };
    }

    /*
     * RegexCompiler.prototype.classSet
     * The members of a '[…]' class (§22.2.2.9 CompileToCharSet).
     */
    RegexCompiler.prototype.classSet = function(items /*:Array*/, rer /*:object*/) /*:CharSet*/ {
        var set = new CharSet();

        for(var index = 0; index < items.length; ++index) {
            var item = items[index];

            if(item.kind === 'char')
                set.points['$' + item.cp] = true;
            else if(item.kind === 'range')
                set.addRange(item.from, item.to);
            else if(item.kind === 'escape')
                set.tests.push(this.escapeTest(item.letter, rer));
            else
                this.compile(item, rer, true);
        }

        return set;
    };

    /*
     * RegexCompiler.prototype.unicodeSet
     * A v-flag class (§22.2.1 ClassSetExpression): a union, an intersection
     * (&&) or a difference (--) of operands, where an operand may be a nested
     * class. Strings in classes (\q{…}) and property escapes are refused with
     * UnsupportedError; the syntax errors are the spec's early errors.
     */
    RegexCompiler.prototype.unicodeSet = function(raw /*:string*/, rer /*:object*/) /*:object*/ {
        var compiler = this
            , pos      = 0;

        function fail(message /*:string*/) /*:void*/ {
            throw new SyntaxError("Invalid regular expression: /" + raw + "/v: " + message);
        }

        function peek(length /*:number*/) /*:string*/ {
            return raw.slice(pos, pos + length);
        }

        // One ClassSetCharacter (§22.2.1), as a code point.
        function character() /*:number*/ {
            var char = raw.charAt(pos)
                , cp, parser;

            if(char === '\\') {
                if(/^\\[dDsSwW]/.test(peek(2)) || /^\\[pPq]/.test(peek(2)))
                    return -1;

                if(raw.charAt(pos + 1) === 'b') {
                    pos += 2;

                    return 8;
                }

                if(/[&\-!#%,:;<=>@`~]/.test(raw.charAt(pos + 1))) {
                    pos += 2;

                    return raw.charCodeAt(pos - 1);
                }

                parser = new PatternParser(raw.slice(pos), 'u', false, function(message) { fail(message); });
                cp = parser.characterEscape(true);
                pos += parser.pos;

                return cp;
            }

            if(/[()\[\]{}\/\-|]/.test(char) || /^(&&|!!|##|\$\$|%%|\*\*|\+\+|,,|\.\.|::|;;|<<|==|>>|\?\?|@@|\^\^|``|~~)/.test(peek(2)))
                fail("Invalid set operation in character class");

            cp = codePointAt(raw, pos);
            pos += cp > 0xFFFF ? 2 : 1;

            return cp;
        }

        // A ClassSetOperand: a nested class, a class escape, or a character.
        function operand() /*:object*/ {
            var set, cp;

            if(raw.charAt(pos) === '[')
                return nested();

            if(raw.charAt(pos) === '\\' && /[dDsSwW]/.test(raw.charAt(pos + 1))) {
                set = new CharSet();
                set.tests.push(compiler.escapeTest(raw.charAt(pos + 1), rer));
                pos += 2;

                return set;
            }

            if(raw.charAt(pos) === '\\' && /[pPq]/.test(raw.charAt(pos + 1)))
                throw inputError(UnsupportedError, "Strings and property escapes in v-flag classes are not supported yet (CONTRACT.md §5)", null, null, null, null);

            set = new CharSet();
            cp  = character();
            set.points['$' + cp] = true;
            set.single = cp;

            return set;
        }

        // A bracketed class: its contents, maybe negated.
        function nested() /*:object*/ {
            var negated, contents, result;

            ++pos;
            negated  = raw.charAt(pos) === '^';

            if(negated)
                ++pos;

            contents = expression();

            if(raw.charAt(pos) !== ']')
                fail("Unterminated character class");

            ++pos;
            result = new CharSet();
            result.tests.push(negated ? function(cp) { return !contents.has(cp); } : function(cp) { return contents.has(cp); });

            return result;
        }

        // ClassSetExpression: the first operand decides whether it is a union,
        // an intersection or a difference; the operators cannot be mixed.
        function expression() /*:object*/ {
            var first, operator, operands, union, item, to;

            if(raw.charAt(pos) === ']')
                return new CharSet();

            first    = operand();
            operator = peek(2) === '&&' || peek(2) === '--' ? peek(2) : null;

            if(operator != null) {
                operands = [first];

                while(peek(2) === operator) {
                    pos += 2;

                    if(raw.charAt(pos) === '&' && operator === '&&')
                        fail("Invalid set operation in character class");

                    operands.push(operand());
                }

                if(raw.charAt(pos) !== ']')
                    fail("Invalid set operation in character class");

                item = new CharSet();
                item.tests.push(operator === '&&' ? function(cp) {
                    for(var index = 0; index < operands.length; ++index)
                        if(!operands[index].has(cp))
                            return false;

                    return true;
                } : function(cp) {
                    if(!operands[0].has(cp))
                        return false;

                    for(var index = 1; index < operands.length; ++index)
                        if(operands[index].has(cp))
                            return false;

                    return true;
                });

                return item;
            }

            union = new CharSet();
            item  = first;

            items: while(true) {
                // A range: two single characters around '-'.
                if(item.single != null && raw.charAt(pos) === '-' && raw.charAt(pos + 1) !== '-') {
                    ++pos;
                    to = operand();

                    if(to.single == null || to.single < item.single)
                        fail("Invalid character class range");

                    union.addRange(item.single, to.single);
                } else {
                    for(var key in item.points)
                        if(own(item.points, key))
                            union.points[key] = true;

                    union.ranges = union.ranges.concat(item.ranges);
                    union.tests  = union.tests.concat(item.tests);
                }

                if(raw.charAt(pos) === ']' || pos >= raw.length)
                    break items;

                if(peek(2) === '&&' || peek(2) === '--')
                    fail("Invalid set operation in character class");

                item = operand();
            }

            return union;
        }

        var result = nested();

        if(pos !== raw.length)
            fail("Unterminated character class");

        return result;
    };

    /*
     * RegexCompiler.prototype.boundary
     * \b and \B (§22.2.2.6): whether a word character sits on exactly one side.
     */
    RegexCompiler.prototype.boundary = function(wanted /*:boolean*/, rer /*:object*/) /*:function*/ {
        var program = this.program
            , isWord  = wordTest(rer);

        return function(x, c) {
            var text   = program.text
                , e      = x.e
                , before = e > 0 && isWord(text.charCodeAt(e - 1))
                , after  = e < text.length && isWord(text.charCodeAt(e));

            return (before !== after) === wanted ? c(x) : null;
        };
    };

    /*
     * RegexCompiler.prototype.group
     * A group: modifiers change the flags of its body (§22.2.2.8 UpdateModifiers);
     * a capturing one records where its body matched (§22.2.2.8).
     */
    RegexCompiler.prototype.group = function(node /*:object*/, rer /*:object*/, forward /*:boolean*/) /*:function*/ {
        var inner = rer
            , index = node.index
            , body;

        if(node.add || node.remove) {
            inner = { ignoreCase: rer.ignoreCase, multiline: rer.multiline, dotAll: rer.dotAll, unicode: rer.unicode };

            if(node.add.indexOf('i') >= 0) inner.ignoreCase = true;
            if(node.add.indexOf('m') >= 0) inner.multiline = true;
            if(node.add.indexOf('s') >= 0) inner.dotAll = true;
            if(node.remove.indexOf('i') >= 0) inner.ignoreCase = false;
            if(node.remove.indexOf('m') >= 0) inner.multiline = false;
            if(node.remove.indexOf('s') >= 0) inner.dotAll = false;
        }

        body = this.compile(node.body, inner, forward);

        if(!node.capturing)
            return body;

        return function(x, c) {
            return body(x, function(y) {
                var captures = y.c.slice(0);

                captures[index] = forward ? [x.e, y.e] : [y.e, x.e];

                return c({ e: y.e, c: captures });
            });
        };
    };

    /*
     * RegexCompiler.prototype.backreference
     * BackreferenceMatcher (§22.2.2.7.2): the text a group captured, again. A
     * name may belong to several groups (in different alternatives); at most one
     * of them has taken part. One that has not matches the empty string.
     */
    RegexCompiler.prototype.backreference = function(node /*:object*/, rer /*:object*/, forward /*:boolean*/) /*:function*/ {
        var program = this.program
            , canon   = canonicalizer(rer)
            , indices = node.name != null ? this.program.names['$' + node.name] : [node.index];

        return function(x, c) {
            var text  = program.text
                , range = null
                , start, length, e, f, g;

            for(var index = 0; index < indices.length; ++index)
                if(x.c[indices[index]] != null)
                    range = x.c[indices[index]];

            if(range == null)
                return c(x);

            start  = range[0];
            length = range[1] - range[0];
            e      = x.e;
            f      = forward ? e + length : e - length;

            if(f < 0 || f > text.length)
                return null;

            g = forward ? e : f;

            for(var offset = 0; offset < length; ++offset)
                if(canon(text.charCodeAt(start + offset)) !== canon(text.charCodeAt(g + offset)))
                    return null;

            return c({ e: f, c: x.c });
        };
    };

    /*
     * RegexCompiler.prototype.quantifier
     * RepeatMatcher (§22.2.2.3.1): each iteration first clears the captures
     * inside the atom; an iteration that matches the empty string past the
     * minimum fails. A single-character atom without groups is repeated in a
     * loop instead, which is the same search without nested continuations.
     */
    RegexCompiler.prototype.quantifier = function(node /*:object*/, rer /*:object*/, forward /*:boolean*/) /*:function*/ {
        var body   = this.compile(node.body, rer, forward)
            , min    = node.min
            , max    = node.max < 0 ? Infinity : node.max
            , greedy = node.greedy
            , groups = groupRange(node.body);

        if(body.single && groups.count === 0)
            return function(x, c) {
                var positions = [x.e]
                    , state     = x
                    , result, count;

                if(greedy) {
                    while(positions.length - 1 < max && (state = body(state, regexIdentity)) != null)
                        positions.push(state.e);

                    for(count = positions.length - 1; count >= min; --count)
                        if((result = c({ e: positions[count], c: x.c })) != null)
                            return result;

                    return null;
                }

                for(count = 0; count <= max; ++count) {
                    if(count >= min && (result = c(state)) != null)
                        return result;

                    if(count === max || (state = body(state, regexIdentity)) == null)
                        return null;
                }

                return null;
            };

        function repeat(x /*:object*/, c /*:function*/, low /*:number*/, high /*:number*/) /*:?object*/ {
            var captures, start, result;

            if(high === 0)
                return c(x);

            function next(y /*:object*/) /*:?object*/ {
                if(low === 0 && y.e === x.e)
                    return null;

                return repeat(y, c, low === 0 ? 0 : low - 1, high === Infinity ? Infinity : high - 1);
            }

            captures = x.c;

            if(groups.count) {
                captures = captures.slice(0);

                for(var index = groups.first; index < groups.first + groups.count; ++index)
                    captures[index] = void null;
            }

            start = { e: x.e, c: captures };

            if(low !== 0)
                return body(start, next);

            if(!greedy) {
                result = c(x);

                return result != null ? result : body(start, next);
            }

            result = body(start, next);

            return result != null ? result : c(x);
        }

        return function(x, c) {
            return repeat(x, c, min, max);
        };
    };

    /*
     * groupRange
     * The capturing groups inside a node: the first index and how many (they
     * are numbered consecutively, by their opening parentheses).
     */
    function groupRange(node /*:object*/) /*:object*/ {
        var range = { first: 0, count: 0 };

        regexWalk(node, function(inner) {
            if(inner.kind === 'group' && inner.capturing) {
                if(range.count === 0 || inner.index < range.first)
                    range.first = inner.index;

                ++range.count;
            }
        });

        return range;
    }

    /*
     * regexWalk
     * Visits a pattern tree.
     */
    function regexWalk(node /*:object*/, visit /*:function*/) /*:void*/ {
        var index;

        visit(node);

        if(node.alternatives != null)
            for(index = 0; index < node.alternatives.length; ++index)
                regexWalk(node.alternatives[index], visit);

        if(node.terms != null)
            for(index = 0; index < node.terms.length; ++index)
                regexWalk(node.terms[index], visit);

        if(node.body != null)
            regexWalk(node.body, visit);

        if(node.items != null)
            for(index = 0; index < node.items.length; ++index)
                regexWalk(node.items[index], visit);
    }

    /*
     * regexNative
     * Whether JScript's own RegExp runs a pattern exactly as the spec does: flags
     * g, i and m only; none of the ES2018+ syntax; and every capture group in a
     * place where it takes part in any successful match, so JScript's '' for a
     * group that did not take part, and its kept captures across repetitions,
     * cannot show (regex-unmatched-group, regex-quantified-group-reset, D12).
     * A group under an alternative, a quantifier that may skip it, or a negative
     * lookaround is such a place.
     */
    function regexNative(parsed /*:object*/, flags /*:string*/) /*:boolean*/ {
        var features = parsed.features;

        if(/[^gim]/.test(flags) || features.namedGroups || features.lookbehind || features.properties || features.modifiers || features.unicodeSets)
            return false;

        return !riskyGroup(parsed.tree, false);
    }

    function riskyGroup(node /*:object*/, optional /*:boolean*/) /*:boolean*/ {
        var index;

        if(node.kind === 'group' && node.capturing && optional)
            return true;

        if(node.kind === 'disjunction') {
            for(index = 0; index < node.alternatives.length; ++index)
                if(riskyGroup(node.alternatives[index], optional || node.alternatives.length > 1))
                    return true;

            return false;
        }

        if(node.kind === 'alternative') {
            for(index = 0; index < node.terms.length; ++index)
                if(riskyGroup(node.terms[index], optional))
                    return true;

            return false;
        }

        if(node.body != null)
            return riskyGroup(node.body, optional || (node.kind === 'quantifier' && node.min === 0) || (node.kind === 'look' && node.negated));

        return false;
    }

    /*
     * regexProgram
     * The compiled form of a pattern and its flags, kept by both: the matcher,
     * the group count, each group name's indices, and whether JScript's RegExp
     * can run it instead. A bad pattern is a SyntaxError; a property escape an
     * UnsupportedError.
     */
    var regexPrograms = {}
        , regexProgramCount = 0;

    function regexProgram(source /*:string*/, flags /*:string*/) /*:object*/ {
        var key = flags + '/' + source
            , parsed, program, rer;

        if(own(regexPrograms, key))
            return regexPrograms[key];

        parsed = parsePattern(source, flags, function(message, offset) {
            throw new SyntaxError("Invalid regular expression: /" + source + "/" + flags + ": " + message);
        });

        program = { text: '', groups: parsed.groups, names: {}, nameList: [], native: regexNative(parsed, flags) && escapePattern(source) === source, matcher: null, tree: parsed.tree, rer: null };

        regexWalk(parsed.tree, function(node) {
            if(node.kind === 'group' && node.name != null) {
                if(!own(program.names, '$' + node.name)) {
                    program.names['$' + node.name] = [];
                    program.nameList.push(node.name);
                }

                program.names['$' + node.name].push(node.index);
            }
        });

        program.rer = { ignoreCase: flags.indexOf('i') >= 0, multiline: flags.indexOf('m') >= 0, dotAll: flags.indexOf('s') >= 0, unicode: /[uv]/.test(flags) };

        if(!program.native)
            regexMatcher(program);

        if(++regexProgramCount > 512) {
            regexPrograms     = {};
            regexProgramCount = 1;
        }

        regexPrograms[key] = program;

        return program;
    }

    /*
     * regexMatcher
     * A program's matcher, compiled on first need: at once for a pattern only
     * the matcher can run, later for one a RegExp subclass runs.
     */
    function regexMatcher(program /*:object*/) /*:function*/ {
        if(program.matcher == null)
            program.matcher = new RegexCompiler(program).compile(program.tree, program.rer, true);

        return program.matcher;
    }

    /*
     * checkRegexFlags
     * The flags RegExpInitialize accepts (§22.2.3.1 step 6): d g i m s u v y,
     * each at most once, and not both u and v.
     */
    function checkRegexFlags(flags /*:string*/) /*:void*/ {
        for(var index = 0; index < flags.length; ++index)
            if('dgimsuvy'.indexOf(flags.charAt(index)) < 0 || flags.indexOf(flags.charAt(index)) !== index)
                throw new SyntaxError("Invalid regular expression flags '" + flags + "'");

        if(flags.indexOf('u') >= 0 && flags.indexOf('v') >= 0)
            throw new SyntaxError("Invalid regular expression flags '" + flags + "'");
    }

    /*
     * escapePattern
     * EscapeRegExpPattern (§22.2.6.13.1): the source as a literal would write it.
     */
    function escapePattern(source /*:string*/) /*:string*/ {
        var out     = ''
            , inClass = false;

        if(!source.length)
            return '(?:)';

        for(var index = 0; index < source.length; ++index) {
            var char = source.charAt(index);

            if(char === '\\') {
                out += char + source.charAt(++index);
            } else if(char === '/' && !inClass) {
                out += '\\/';
            } else if(char === '\n' || char === '\r' || char === '\u2028' || char === '\u2029') {
                out += char === '\n' ? '\\n' : char === '\r' ? '\\r' : char === '\u2028' ? '\\u2028' : '\\u2029';
            } else {
                if(char === '[')
                    inClass = true;
                else if(char === ']')
                    inClass = false;

                out += char;
            }
        }

        return out;
    }

    /*
     * EngineRegExp / createRegExp
     * RegExpCreate (§22.2.3.1): a native RegExp when JScript runs the pattern as
     * the spec does, otherwise an object of RegExp.prototype run by the matcher,
     * with the own properties a native RegExp has (source, global, ignoreCase,
     * multiline, lastIndex) and the newer flags beside them. `self` is a
     * subclass instance to initialize instead.
     */
    function EngineRegExp() {}

    EngineRegExp.prototype = NativeRegExp.prototype;

    function createRegExp(source /*:string*/, flags /*:string*/, self /*:?object*/) /*:object*/ {
        var program, regex;

        checkRegexFlags(flags);
        program = regexProgram(source, flags);

        if(program.native && self == null)
            return new NativeRegExp(source, flags);

        // A subclass instance cannot become a native RegExp, so it runs on the
        // matcher even when the pattern would not need it.
        regexMatcher(program);
        regex = self != null ? self : new EngineRegExp();
        regex[REGEX_STATE] = { source: source, flags: flags, program: program };
        hide(regex, REGEX_STATE);

        regex.lastIndex = 0;
        hide(regex, 'lastIndex');

        return regex;
    }

    /*
     * runtime.regexField
     * R-PROP-4: global, ignoreCase, multiline or source of any value. JScript's
     * RegExp.prototype has them as read-only properties, which no object that
     * inherits it can shadow, so an engine RegExp answers from its state; any
     * other value is read through the property layer. (Native code reading them
     * on an engine RegExp sees RegExp.prototype's: CONTRACT.md D12.)
     */
    var REGEX_FIELDS = { global: 'g', ignoreCase: 'i', multiline: 'm', source: '' };

    runtime.regexField = function(object /*:any*/, key /*:string*/) /*:any*/ {
        var state = regexState(object);

        if(state == null)
            return layerGet(object, key);

        return key === 'source' ? escapePattern(state.source) : state.flags.indexOf(REGEX_FIELDS[key]) >= 0;
    };

    /*
     * runtime.regex
     * R-REGEX-2: a regular expression literal JScript cannot run as written. A
     * literal makes a new RegExp each time it is evaluated (§13.2.7.3).
     */
    runtime.regex = function(source /*:string*/, flags /*:string*/) /*:object*/ {
        return createRegExp(source, flags, null);
    };

    /*
     * regexState / isNativeRegExp
     * The matcher state of an engine RegExp (or null), and whether a value is one
     * of JScript's own RegExp objects.
     */
    function regexState(value /*:any*/) /*:?object*/ {
        return value instanceof Object && own(value, REGEX_STATE) ? value[REGEX_STATE] : null;
    }

    function isNativeRegExp(value /*:any*/) /*:boolean*/ {
        return value instanceof Object && objectToString.call(value) === '[object RegExp]';
    }

    /*
     * advanceStringIndex
     * AdvanceStringIndex (§22.2.7.3): past a whole code point in unicode mode.
     */
    function advanceStringIndex(text /*:string*/, index /*:number*/, unicode /*:boolean*/) /*:number*/ {
        if(!unicode || index + 1 >= text.length)
            return index + 1;

        return index + (codePointAt(text, index) > 0xFFFF ? 2 : 1);
    }

    /*
     * engineExec
     * RegExpBuiltinExec (§22.2.7.2) on the matcher: the match from lastIndex
     * (only there when sticky), its captures, groups and, with d, indices.
     */
    function engineExec(regex /*:object*/, state /*:object*/, text /*:string*/) /*:?Array*/ {
        var flags     = state.flags
            , program   = state.program
            , global    = flags.indexOf('g') >= 0
            , sticky    = flags.indexOf('y') >= 0
            , unicode   = /[uv]/.test(flags)
            , lastIndex = global || sticky ? toLength(layerGet(regex, 'lastIndex')) : 0
            , result, match, groups, indices, value;

        searching: while(true) {
            if(lastIndex > text.length) {
                if(global || sticky)
                    regex.lastIndex = 0;

                return null;
            }

            program.text = text;
            result = program.matcher({ e: lastIndex, c: [] }, regexIdentity);
            program.text = '';

            if(result != null)
                break searching;

            if(sticky) {
                regex.lastIndex = 0;

                return null;
            }

            lastIndex = advanceStringIndex(text, lastIndex, unicode);
        }

        if(global || sticky)
            regex.lastIndex = result.e;

        match = [text.slice(lastIndex, result.e)];
        match.index = lastIndex;
        match.input = text;
        indices = flags.indexOf('d') >= 0 ? [[lastIndex, result.e]] : null;

        for(var index = 1; index <= program.groups; ++index) {
            value = result.c[index];
            match[index] = value == null ? void null : text.slice(value[0], value[1]);

            if(indices != null)
                indices[index] = value == null ? void null : [value[0], value[1]];
        }

        groups = void null;

        if(program.nameList.length) {
            groups = runtime.withPrototype({}, null);

            if(indices != null)
                indices.groups = runtime.withPrototype({}, null);

            for(index = 0; index < program.nameList.length; ++index) {
                var name    = program.nameList[index]
                    , numbers = program.names['$' + name]
                    , found   = numbers[0];

                for(var position = 0; position < numbers.length; ++position)
                    if(result.c[numbers[position]] != null)
                        found = numbers[position];

                groups[name] = match[found];

                if(indices != null)
                    indices.groups[name] = indices[found];
            }
        } else if(indices != null) {
            indices.groups = void null;
        }

        match.groups = groups;

        if(indices != null)
            match.indices = indices;

        return match;
    }

    /*
     * regexpExec
     * RegExp.prototype.exec (§22.2.6.2): the matcher for an engine RegExp,
     * JScript's for a native one — whose lastIndex after an empty global match
     * is put back where the spec leaves it (regex-empty-lastIndex), and whose
     * result gets the `groups` the spec gives every match.
     */
    var nativeExec    = NativeRegExp.prototype.exec
        , nativeReplace = StringProto.replace
        , nativeMatch   = StringProto.match
        , nativeSearch  = StringProto.search;

    function regexpExec(text /*:any*/) /*:?Array*/ {
        var state = regexState(this)
            , string, match;

        if(state == null && !isNativeRegExp(this))
            throw new TypeError("RegExp.prototype.exec called on an incompatible receiver");

        string = runtime.toString(text);

        if(state != null)
            return engineExec(this, state, string);

        match = nativeExec.call(this, string);

        if(match != null) {
            if(this.global && !match[0].length)
                this.lastIndex = match.index;

            match.groups = void null;
        }

        return match;
    }

    /*
     * regExpExec
     * RegExpExec (§22.2.7.1): a user exec method wins over the built-in one.
     */
    function regExpExec(regex /*:object*/, text /*:string*/) /*:?object*/ {
        var exec = layerGet(regex, 'exec')
            , result;

        if(typeof exec === 'function' && exec !== regexpExec) {
            result = exec.call(regex, text);

            if(result !== null && !isObject(result))
                throw new TypeError("The result of a RegExp exec method must be an object or null");

            return result;
        }

        return regexpExec.call(regex, text);
    }

    /*
     * plainNative
     * Whether a RegExp is native with the built-in exec, so the String methods
     * may hand it to JScript's own, which give the spec's results for the
     * patterns regexNative lets stay native.
     */
    function plainNative(regex /*:any*/) /*:boolean*/ {
        return isNativeRegExp(regex) && !own(regex, 'exec') && NativeRegExp.prototype.exec === regexpExec;
    }

    /*
     * regexFlags
     * The flags getter (§22.2.6.4): each flag property read in this order.
     */
    function regexFlags(regex /*:any*/) /*:string*/ {
        var out  = ''
            , keys = [['hasIndices', 'd'], ['global', 'g'], ['ignoreCase', 'i'], ['multiline', 'm'], ['dotAll', 's'], ['unicode', 'u'], ['unicodeSets', 'v'], ['sticky', 'y']];

        if(!isObject(regex))
            throw new TypeError("RegExp.prototype.flags getter called on a non-object");

        for(var index = 0; index < keys.length; ++index)
            if(own(REGEX_FIELDS, keys[index][0]) ? runtime.regexField(regex, keys[index][0]) : layerGet(regex, keys[index][0]))
                out += keys[index][1];

        return out;
    }

    /*
     * getSubstitution
     * GetSubstitution (§22.1.3.19.1): $$, $&, $`, $', $n / $nn and $<name>.
     */
    function getSubstitution(matched /*:string*/, text /*:string*/, position /*:number*/, captures /*:Array*/, named /*:any*/, template /*:string*/) /*:string*/ {
        var out    = ''
            , index  = 0
            , tail   = Math.min(position + matched.length, text.length)
            , char, digits, number, close, value;

        while(index < template.length) {
            char = template.charAt(index);

            if(char !== '$' || index + 1 >= template.length) {
                out += char;
                ++index;

                continue;
            }

            char = template.charAt(index + 1);

            if(char === '$') {
                out += '$';
                index += 2;
            } else if(char === '&') {
                out += matched;
                index += 2;
            } else if(char === '`') {
                out += text.slice(0, position);
                index += 2;
            } else if(char === "'") {
                out += text.slice(tail);
                index += 2;
            } else if(char >= '0' && char <= '9') {
                digits = /^\d\d?/.exec(template.slice(index + 1))[0];
                number = +digits;

                if(digits.length === 2 && number > captures.length) {
                    digits = digits.charAt(0);
                    number = +digits;
                }

                if(number >= 1 && number <= captures.length) {
                    value = captures[number - 1];
                    out  += value === void null ? '' : value;
                } else {
                    out += '$' + digits;
                }

                index += 1 + digits.length;
            } else if(char === '<') {
                close = template.indexOf('>', index);

                if(close < 0 || named === void null) {
                    out += '$<';
                    index += 2;
                } else {
                    value = layerGet(named, template.slice(index + 2, close));
                    out  += value === void null ? '' : runtime.toString(value);
                    index = close + 1;
                }
            } else {
                out += '$';
                ++index;
            }
        }

        return out;
    }

    var RegExpPrototype = NativeRegExp.prototype;

    install(RegExpPrototype, 'exec', regexpExec);

    install(RegExpPrototype, 'test', function(text /*:any*/) /*:boolean*/ {
        if(!isObject(this))
            throw new TypeError("RegExp.prototype.test called on a non-object");

        return regExpExec(this, runtime.toString(text)) !== null;
    });

    install(RegExpPrototype, 'toString', function() /*:string*/ {
        if(!isObject(this))
            throw new TypeError("RegExp.prototype.toString called on a non-object");

        return '/' + runtime.toString(runtime.regexField(this, 'source')) + '/' + runtime.toString(layerGet(this, 'flags'));
    });

    runtime.defineAccessor(RegExpPrototype, 'flags', function() { return regexFlags(this); }, null, false);

    (function() {
        var flags = [['hasIndices', 'd'], ['dotAll', 's'], ['unicode', 'u'], ['unicodeSets', 'v'], ['sticky', 'y']];

        for(var index = 0; index < flags.length; ++index)
            runtime.defineAccessor(RegExpPrototype, flags[index][0], flagGetter(flags[index][1]), null, false);

        // The newer flags (§22.2.6.3 and the others): false on a native RegExp,
        // undefined on RegExp.prototype itself.
        function flagGetter(letter /*:string*/) /*:function*/ {
            return function() {
                var state = regexState(this);

                if(state != null)
                    return state.flags.indexOf(letter) >= 0;

                // JScript's RegExp.prototype is itself a RegExp, so it is tested first.
                if(this === RegExpPrototype)
                    return void null;

                if(isNativeRegExp(this))
                    return false;

                throw new TypeError("RegExp flag getter called on an incompatible receiver");
            };
        }
    })();

    // RegExp.prototype[Symbol.match] (§22.2.6.8)
    install(RegExpPrototype, SymbolMatch.key, function(text /*:any*/) /*:any*/ {
        var string = runtime.toString(text)
            , flags, unicode, out, result, matched;

        if(!isObject(this))
            throw new TypeError("RegExp.prototype[Symbol.match] called on a non-object");

        if(plainNative(this))
            return nativeMatch.call(string, this);

        flags = runtime.toString(layerGet(this, 'flags'));

        if(flags.indexOf('g') < 0)
            return regExpExec(this, string);

        unicode = /[uv]/.test(flags);
        this.lastIndex = 0;
        out = [];

        while((result = regExpExec(this, string)) !== null) {
            matched = runtime.toString(layerGet(result, '0'));
            out.push(matched);

            if(!matched.length)
                this.lastIndex = advanceStringIndex(string, toLength(layerGet(this, 'lastIndex')), unicode);
        }

        return out.length ? out : null;
    });

    // RegExp.prototype[Symbol.replace] (§22.2.6.11)
    install(RegExpPrototype, SymbolReplace.key, function(text /*:any*/, replaceValue /*:any*/) /*:string*/ {
        var string     = runtime.toString(text)
            , functional = typeof replaceValue === 'function'
            , results    = []
            , out        = ''
            , next       = 0
            , flags, global, unicode, result, matched, position, captures, named, replacement, args, count;

        if(!isObject(this))
            throw new TypeError("RegExp.prototype[Symbol.replace] called on a non-object");

        if(!functional)
            replaceValue = runtime.toString(replaceValue);

        // JScript's replace matches as the spec does for a native pattern, but
        // reads "$0" as the match, so a template is expanded here (GetSubstitution).
        if(plainNative(this)) {
            return nativeReplace.call(string, this, functional ? replaceValue : function(matched) {
                var count = arguments.length - 3;

                return getSubstitution(matched, string, arguments[count + 1], ArrayProto.slice.call(arguments, 1, count + 1), void null, replaceValue);
            });
        }

        flags   = runtime.toString(layerGet(this, 'flags'));
        global  = flags.indexOf('g') >= 0;
        unicode = /[uv]/.test(flags);

        if(global)
            this.lastIndex = 0;

        collect: while((result = regExpExec(this, string)) !== null) {
            results.push(result);

            if(!global)
                break collect;

            if(!runtime.toString(layerGet(result, '0')).length)
                this.lastIndex = advanceStringIndex(string, toLength(layerGet(this, 'lastIndex')), unicode);
        }

        for(var index = 0; index < results.length; ++index) {
            result   = results[index];
            count    = Math.max(lengthOf(result) - 1, 0);
            matched  = runtime.toString(layerGet(result, '0'));
            position = Math.max(Math.min(toInteger(layerGet(result, 'index')), string.length), 0);
            captures = [];

            for(var group = 1; group <= count; ++group) {
                var capture = layerGet(result, String(group));

                captures.push(capture === void null ? capture : runtime.toString(capture));
            }

            named = layerGet(result, 'groups');

            if(functional) {
                args = [matched].concat(captures, [position, string]);

                if(named !== void null)
                    args.push(named);

                replacement = runtime.toString(functionApply.call(replaceValue, void null, args));
            } else {
                replacement = getSubstitution(matched, string, position, captures, named === void null ? named : toObject(named, "groups"), replaceValue);
            }

            if(position >= next) {
                out += string.slice(next, position) + replacement;
                next = position + matched.length;
            }
        }

        return next >= string.length ? out : out + string.slice(next);
    });

    // RegExp.prototype[Symbol.search] (§22.2.6.12)
    install(RegExpPrototype, SymbolSearch.key, function(text /*:any*/) /*:number*/ {
        var string = runtime.toString(text)
            , previous, result;

        if(!isObject(this))
            throw new TypeError("RegExp.prototype[Symbol.search] called on a non-object");

        if(plainNative(this))
            return nativeSearch.call(string, this);

        previous = layerGet(this, 'lastIndex');

        if(!sameValue(previous, 0))
            this.lastIndex = 0;

        result = regExpExec(this, string);

        if(!sameValue(layerGet(this, 'lastIndex'), previous))
            this.lastIndex = previous;

        return result === null ? -1 : layerGet(result, 'index');
    });

    // RegExp.prototype[Symbol.split] (§22.2.6.14), with the splitter made from
    // %RegExp% (the runtime has no Symbol.species, CONTRACT.md D8).
    install(RegExpPrototype, SymbolSplit.key, function(text /*:any*/, limit /*:any*/) /*:Array*/ {
        var string = runtime.toString(text)
            , max    = limit === void null ? 4294967295 : (toNumber(limit) >>> 0)
            , out    = []
            , flags, unicode, splitter, size, p, q, z, e;

        if(!isObject(this))
            throw new TypeError("RegExp.prototype[Symbol.split] called on a non-object");

        if(plainNative(this))
            return nativeRegExpSplit(string, this, max);

        flags    = runtime.toString(layerGet(this, 'flags'));
        unicode  = /[uv]/.test(flags);
        splitter = new RegExpFunction(this, flags.indexOf('y') >= 0 ? flags : flags + 'y');
        size     = string.length;

        if(max === 0)
            return out;

        if(size === 0)
            return regExpExec(splitter, string) !== null ? out : [string];

        p = 0;
        q = 0;

        while(q < size) {
            splitter.lastIndex = q;
            z = regExpExec(splitter, string);

            if(z === null) {
                q = advanceStringIndex(string, q, unicode);

                continue;
            }

            e = Math.min(toLength(layerGet(splitter, 'lastIndex')), size);

            if(e === p) {
                q = advanceStringIndex(string, q, unicode);

                continue;
            }

            out.push(string.slice(p, q));

            if(out.length === max)
                return out;

            p = e;

            for(var index = 1, count = Math.max(lengthOf(z) - 1, 0); index <= count; ++index) {
                out.push(layerGet(z, String(index)));

                if(out.length === max)
                    return out;
            }

            q = p;
        }

        out.push(string.slice(p, size));

        return out;
    });

    /*
     * RegExpStringIterator
     * %RegExpStringIteratorPrototype% (§22.2.9): the matches matchAll yields.
     */
    var RegExpStringIterator = iteratorKind('RegExp String Iterator');

    // RegExp.prototype[Symbol.matchAll] (§22.2.6.9)
    install(RegExpPrototype, SymbolMatchAll.key, function(text /*:any*/) /*:object*/ {
        var string = runtime.toString(text)
            , flags, matcher, global, unicode, done = false;

        if(!isObject(this))
            throw new TypeError("RegExp.prototype[Symbol.matchAll] called on a non-object");

        flags   = runtime.toString(layerGet(this, 'flags'));
        matcher = new RegExpFunction(this, flags);
        matcher.lastIndex = toLength(layerGet(this, 'lastIndex'));
        global  = flags.indexOf('g') >= 0;
        unicode = /[uv]/.test(flags);

        return new RegExpStringIterator(function() /*:object*/ {
            var match;

            if(done)
                return { value: void null, done: true };

            match = regExpExec(matcher, string);

            if(match === null || !global) {
                done = true;

                return match === null ? { value: void null, done: true } : { value: match, done: false };
            }

            if(!runtime.toString(layerGet(match, '0')).length)
                matcher.lastIndex = advanceStringIndex(string, toLength(layerGet(matcher, 'lastIndex')), unicode);

            return { value: match, done: false };
        });
    });

    /*
     * isRegExp
     * IsRegExp (§7.2.6): Symbol.match decides when an object has it.
     */
    function isRegExp(value /*:any*/) /*:boolean*/ {
        var matcher;

        if(!isObject(value))
            return false;

        matcher = layerGet(value, SymbolMatch.key);

        if(matcher !== void null)
            return !!matcher;

        return regexState(value) != null || isNativeRegExp(value);
    }

    /*
     * RegExpFunction
     * The global RegExp (§22.2.4.1). A subclass instance is initialized in
     * place, as an engine RegExp.
     */
    var RegExpFunction = function(pattern /*:any*/, flags /*:any*/) {
        var subclass = this instanceof RegExpFunction && this !== RegExpPrototype && !own(this, REGEX_STATE) && this.constructor !== RegExpFunction && !isNativeRegExp(this)
            , called   = !(this instanceof RegExpFunction)
            , patternIsRegExp = isRegExp(pattern)
            , state    = regexState(pattern)
            , source, text;

        if(called && patternIsRegExp && flags === void null && layerGet(pattern, 'constructor') === RegExpFunction)
            return pattern;

        if(state != null) {
            source = state.source;
            text   = flags === void null ? state.flags : flags;
        } else if(isNativeRegExp(pattern)) {
            source = pattern.source;
            text   = flags === void null ? (pattern.global ? 'g' : '') + (pattern.ignoreCase ? 'i' : '') + (pattern.multiline ? 'm' : '') : flags;
        } else if(patternIsRegExp) {
            source = layerGet(pattern, 'source');
            text   = flags === void null ? layerGet(pattern, 'flags') : flags;
        } else {
            source = pattern;
            text   = flags;
        }

        return createRegExp(source === void null ? '' : runtime.toString(source), text === void null ? '' : runtime.toString(text), subclass ? this : null);
    };

    runtime.named(RegExpFunction, 'RegExp', null);
    RegExpFunction.prototype = RegExpPrototype;
    install(RegExpPrototype, 'constructor', RegExpFunction);

    // RegExp.escape (ES2025 §22.2.5.1)
    install(RegExpFunction, 'escape', function(text /*:any*/) /*:string*/ {
        var out = ''
            , cp, char, hex;

        if(typeof text !== 'string')
            throw new TypeError("RegExp.escape requires a string");

        for(var index = 0; index < text.length; index += cp > 0xFFFF ? 2 : 1) {
            cp   = codePointAt(text, index);
            char = fromCodePoint(cp);

            if(!out.length && isBasicWord(cp) && cp !== 95) {
                out += '\\x' + cp.toString(16);
            } else if('^$\\.*+?()[]{}|/'.indexOf(char) >= 0) {
                out += '\\' + char;
            } else if(cp >= 9 && cp <= 13) {
                out += '\\' + 'tnvfr'.charAt(cp - 9);
            } else if(",-=<>#&!%:;@~'`\"".indexOf(char) >= 0 || isRegexSpace(cp) || (cp >= 0xD800 && cp <= 0xDFFF)) {
                hex = cp.toString(16);
                out += cp <= 0xFF ? '\\x' + ('00' + hex).slice(-2) : '\\u' + ('0000' + hex).slice(-4);
            } else {
                out += char;
            }
        }

        return out;
    });

    install(global, 'RegExp', RegExpFunction);

    // The String methods that take a pattern (§22.1.3) hand it to its Symbol
    // method (§22.2.6), so an engine RegExp, or any object with one, works.

    /*
     * patternMethod
     * GetMethod(value, key) for a pattern argument that is neither undefined
     * nor null.
     */
    function patternMethod(value /*:any*/, key /*:string*/) /*:?function*/ {
        return value == null ? null : getMethod(value, key);
    }

    install(StringProto, 'match', function(regexp /*:any*/) /*:any*/ {
        var method = patternMethod(regexp, SymbolMatch.key)
            , string, rx;

        if(method != null)
            return method.call(regexp, this);

        string = thisString(this, 'match');
        rx     = createRegExp(regexp === void null ? '' : runtime.toString(regexp), '', null);

        return layerGet(rx, SymbolMatch.key).call(rx, string);
    });

    install(StringProto, 'matchAll', function(regexp /*:any*/) /*:object*/ {
        var method, string, flags, rx;

        if(this == null)
            throw new TypeError("String.prototype.matchAll called on null or undefined");

        if(regexp != null) {
            if(isRegExp(regexp)) {
                flags = layerGet(regexp, 'flags');

                if(flags == null || runtime.toString(flags).indexOf('g') < 0)
                    throw new TypeError("String.prototype.matchAll called with a non-global RegExp");
            }

            method = patternMethod(regexp, SymbolMatchAll.key);

            if(method != null)
                return method.call(regexp, this);
        }

        string = thisString(this, 'matchAll');
        rx     = createRegExp(regexp === void null ? '' : runtime.toString(regexp), 'g', null);

        return layerGet(rx, SymbolMatchAll.key).call(rx, string);
    });

    install(StringProto, 'search', function(regexp /*:any*/) /*:number*/ {
        var method = patternMethod(regexp, SymbolSearch.key)
            , string, rx;

        if(method != null)
            return method.call(regexp, this);

        string = thisString(this, 'search');
        rx     = createRegExp(regexp === void null ? '' : runtime.toString(regexp), '', null);

        return layerGet(rx, SymbolSearch.key).call(rx, string);
    });

    /*
     * replaceString
     * The string search of replace and replaceAll (§22.1.3.19 steps 3-14,
     * §22.1.3.20 steps 3-16): the first occurrence, or every one.
     */
    function replaceString(string /*:string*/, search /*:string*/, replaceValue /*:any*/, all /*:boolean*/) /*:string*/ {
        var functional = typeof replaceValue === 'function'
            , positions  = []
            , out        = ''
            , last       = 0
            , position, replacement;

        if(!functional)
            replaceValue = runtime.toString(replaceValue);

        // StringIndexOf (§6.1.4.1) finds nothing past the end, where JScript's
        // indexOf would find an empty string at the end again.
        for(position = string.indexOf(search, 0); position >= 0; position = all && position + Math.max(search.length, 1) <= string.length ? string.indexOf(search, position + Math.max(search.length, 1)) : -1)
            positions.push(position);

        for(var index = 0; index < positions.length; ++index) {
            position    = positions[index];
            replacement = functional ? runtime.toString(replaceValue.call(void null, search, position, string)) : getSubstitution(search, string, position, [], void null, replaceValue);
            out        += string.slice(last, position) + replacement;
            last        = position + search.length;
        }

        return out + string.slice(last);
    }

    install(StringProto, 'replace', function(searchValue /*:any*/, replaceValue /*:any*/) /*:string*/ {
        var method = patternMethod(searchValue, SymbolReplace.key);

        if(method != null)
            return method.call(searchValue, this, replaceValue);

        return replaceString(thisString(this, 'replace'), runtime.toString(searchValue), replaceValue, false);
    });

    install(StringProto, 'replaceAll', function(searchValue /*:any*/, replaceValue /*:any*/) /*:string*/ {
        var method, flags;

        if(this == null)
            throw new TypeError("String.prototype.replaceAll called on null or undefined");

        if(searchValue != null) {
            if(isRegExp(searchValue)) {
                flags = layerGet(searchValue, 'flags');

                if(flags == null || runtime.toString(flags).indexOf('g') < 0)
                    throw new TypeError("String.prototype.replaceAll called with a non-global RegExp");
            }

            method = patternMethod(searchValue, SymbolReplace.key);

            if(method != null)
                return method.call(searchValue, this, replaceValue);
        }

        return replaceString(thisString(this, 'replaceAll'), runtime.toString(searchValue), replaceValue, true);
    });

    install(StringProto, 'split', function(separator /*:any*/, limit /*:any*/) /*:Array*/ {
        var method = patternMethod(separator, SymbolSplit.key)
            , string, max;

        if(method != null)
            return method.call(separator, this, limit);

        string = thisString(this, 'split');
        max    = limit === void null ? 4294967295 : (toNumber(limit) >>> 0);

        return nativeSplit.call(string, separator === void null ? void null : runtime.toString(separator), max);
    });

    install(String, 'fromCodePoint', function() /*:string*/ {
        var out = '';

        for(var index = 0; index < arguments.length; ++index) {
            var cp = +arguments[index];

            if(cp !== Math.floor(cp) || cp < 0 || cp > 0x10FFFF)
                throw new RangeError("Invalid code point " + arguments[index]);

            out += fromCodePoint(cp);
        }

        return out;
    });

    install(String, 'raw', function(template /*:any*/) /*:string*/ {
        var raw    = toObject(layerGet(toObject(template, "String.raw"), 'raw'), "String.raw")
            , length = lengthOf(raw)
            , out    = '';

        for(var index = 0; index < length; ++index) {
            out += String(elementAt(raw, index));

            if(index + 1 < length && index + 1 < arguments.length)
                out += String(arguments[index + 1]);
        }

        return out;
    });

    // -- JSON (§25.5) --
    // JScript has no JSON object; these are the spec's algorithms, reading
    // objects through the property layer, so getters and toJSON methods run.

    var JSONObject = {};

    /*
     * JSONParser
     * The JSON text grammar (ECMA-404, §25.5.1 step 2): any other text is a
     * SyntaxError. Members are created as data properties, so a `__proto__`
     * key is an ordinary own property; a later duplicate key wins.
     */
    function JSONParser(text /*:string*/) {
        this.text = text;
        this.pos  = 0;
    }

    JSONParser.prototype.fail = function(what /*:string*/) /*:void*/ {
        throw new SyntaxError("JSON.parse: " + what + " at position " + this.pos);
    };

    JSONParser.prototype.space = function() /*:void*/ {
        var char;

        while(this.pos < this.text.length && ((char = this.text.charAt(this.pos)) === ' ' || char === '\t' || char === '\n' || char === '\r'))
            ++this.pos;
    };

    JSONParser.prototype.value = function() /*:any*/ {
        var text = this.text
            , char, match, out, key, first;

        this.space();
        char = text.charAt(this.pos);

        if(char === '{') {
            ++this.pos;
            out   = {};
            first = true;
            this.space();

            if(text.charAt(this.pos) === '}') {
                ++this.pos;

                return out;
            }

            members: while(true) {
                this.space();

                if(text.charAt(this.pos) !== '"')
                    this.fail("expected a string key");

                key = this.string();
                this.space();

                if(text.charAt(this.pos) !== ':')
                    this.fail("expected ':'");

                ++this.pos;

                if(own(out, key) && out[key] instanceof Accessor)
                    delete out[key];

                out[key] = this.value();
                this.space();
                char = text.charAt(this.pos++);

                if(char === '}')
                    break members;

                if(char !== ',')
                    this.fail("expected ',' or '}'");
            }

            return out;
        }

        if(char === '[') {
            ++this.pos;
            out = [];
            this.space();

            if(text.charAt(this.pos) === ']') {
                ++this.pos;

                return out;
            }

            elements: while(true) {
                out.push(this.value());
                this.space();
                char = text.charAt(this.pos++);

                if(char === ']')
                    break elements;

                if(char !== ',')
                    this.fail("expected ',' or ']'");
            }

            return out;
        }

        if(char === '"')
            return this.string();

        match = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(text.slice(this.pos));

        if(match != null && match[0].length) {
            this.pos += match[0].length;

            return +match[0];
        }

        for(var index = 0, words = ['true', 'false', 'null'], values = [true, false, null]; index < words.length; ++index) {
            if(text.slice(this.pos, this.pos + words[index].length) === words[index]) {
                this.pos += words[index].length;

                return values[index];
            }
        }

        this.fail(this.pos >= text.length ? "unexpected end of input" : "unexpected '" + char + "'");
    };

    JSONParser.prototype.string = function() /*:string*/ {
        var text   = this.text
            , out    = ''
            , simple = { '"': '"', '\\': '\\', '/': '/', 'b': '\b', 'f': '\f', 'n': '\n', 'r': '\r', 't': '\t' }
            , char, code;

        ++this.pos;

        while(true) {
            if(this.pos >= text.length)
                this.fail("unterminated string");

            char = text.charAt(this.pos++);
            code = char.charCodeAt(0);

            if(char === '"')
                return out;

            if(code < 0x20)
                this.fail("control character in string");

            if(char !== '\\') {
                out += char;

                continue;
            }

            char = text.charAt(this.pos++);

            if(own(simple, char)) {
                out += simple[char];
            } else if(char === 'u' && /^[0-9a-fA-F]{4}/.test(text.slice(this.pos))) {
                out += fromCharCode(parseInt(text.slice(this.pos, this.pos + 4), 16));
                this.pos += 4;
            } else {
                this.fail("invalid escape");
            }
        }
    };

    /*
     * internalize
     * InternalizeJSONProperty (§25.5.1.1): the reviver sees each value, deepest
     * first; undefined deletes the property.
     */
    function internalize(holder /*:object*/, name /*:string*/, reviver /*:function*/) /*:any*/ {
        var value = layerGet(holder, name)
            , keys, element;

        if(isObject(value)) {
            if(isArray(value)) {
                keys = [];

                for(var index = 0, length = lengthOf(value); index < length; ++index)
                    keys.push(String(index));
            } else {
                keys = ownKeys(value);
            }

            for(index = 0; index < keys.length; ++index) {
                element = internalize(value, keys[index], reviver);

                if(element === void null)
                    delete value[keys[index]];
                else
                    value[keys[index]] = element;
            }
        }

        return reviver.call(holder, name, value);
    }

    install(JSONObject, 'parse', function(text /*:any*/, reviver /*:any*/) /*:any*/ {
        var parser = new JSONParser(runtime.toString(text))
            , value  = parser.value()
            , root;

        parser.space();

        if(parser.pos < parser.text.length)
            parser.fail("unexpected text after the value");

        if(typeof reviver !== 'function')
            return value;

        root = { '': value };

        return internalize(root, '', reviver);
    });

    /*
     * quoteJSON
     * QuoteJSONString (§25.5.2.3): the short escapes, \u00XX for other control
     * characters, and \uXXXX for a lone surrogate (well-formed stringify).
     */
    function quoteJSON(text /*:string*/) /*:string*/ {
        var out    = '"'
            , simple = { 8: '\\b', 9: '\\t', 10: '\\n', 12: '\\f', 13: '\\r', 34: '\\"', 92: '\\\\' }
            , code, next;

        for(var index = 0; index < text.length; ++index) {
            code = text.charCodeAt(index);

            if(own(simple, code)) {
                out += simple[code];
            } else if(code < 0x20) {
                out += '\\u' + ('0000' + code.toString(16)).slice(-4);
            } else if(code >= 0xD800 && code <= 0xDBFF && (next = text.charCodeAt(index + 1)) >= 0xDC00 && next <= 0xDFFF) {
                out += text.charAt(index) + text.charAt(index + 1);
                ++index;
            } else if(code >= 0xD800 && code <= 0xDFFF) {
                out += '\\u' + code.toString(16);
            } else {
                out += text.charAt(index);
            }
        }

        return out + '"';
    }

    /*
     * serializeJSON
     * SerializeJSONProperty (§25.5.2.2) and its object and array forms
     * (§25.5.2.5-6), with the state of one JSON.stringify call: the replacer
     * function or property list, the gap, the indent and the stack of objects
     * being serialized (a cycle is a TypeError).
     */
    function serializeJSON(state /*:object*/, key /*:string*/, holder /*:object*/) /*:any*/ {
        var value = layerGet(holder, key)
            , type, toJSON, tag;

        if(isObject(value) || value instanceof BigIntValue) {
            toJSON = layerGet(value, 'toJSON');

            if(typeof toJSON === 'function')
                value = toJSON.call(value, key);
        }

        if(state.replacer != null)
            value = state.replacer.call(holder, key, value);

        if(isObject(value)) {
            tag = objectToString.call(value);

            if(tag === '[object Number]')
                value = toNumber(value);
            else if(tag === '[object String]')
                value = runtime.toString(value);
            else if(tag === '[object Boolean]')
                value = value.valueOf();
        }

        type = runtime.typeOf(value);

        if(value === null)
            return 'null';

        if(type === 'boolean')
            return value ? 'true' : 'false';

        if(type === 'string')
            return quoteJSON(value);

        if(type === 'number')
            return isFinite(value) ? String(value) : 'null';

        if(type === 'bigint')
            throw new TypeError("Do not know how to serialize a BigInt");

        if(type !== 'object')
            return void null;

        return isArray(value) ? serializeJSONArray(state, value) : serializeJSONObject(state, value);
    }

    function enterJSON(state /*:object*/, value /*:object*/) /*:string*/ {
        if(indexOf(state.stack, value) >= 0)
            throw new TypeError("Converting circular structure to JSON");

        state.stack.push(value);

        var stepback = state.indent;

        state.indent += state.gap;

        return stepback;
    }

    function joinJSON(state /*:object*/, parts /*:Array*/, open /*:string*/, close /*:string*/, stepback /*:string*/) /*:string*/ {
        state.stack.pop();
        state.indent = stepback;

        if(!parts.length)
            return open + close;

        if(!state.gap.length)
            return open + parts.join(',') + close;

        return open + '\n' + state.indent + state.gap + parts.join(',\n' + state.indent + state.gap) + '\n' + state.indent + close;
    }

    function serializeJSONObject(state /*:object*/, value /*:object*/) /*:string*/ {
        var stepback = enterJSON(state, value)
            , keys     = state.keys != null ? state.keys : (value instanceof Object ? ownKeys(value) : [])
            , parts    = []
            , text;

        for(var index = 0; index < keys.length; ++index) {
            text = serializeJSON(state, keys[index], value);

            if(text !== void null)
                parts.push(quoteJSON(keys[index]) + ':' + (state.gap.length ? ' ' : '') + text);
        }

        return joinJSON(state, parts, '{', '}', stepback);
    }

    function serializeJSONArray(state /*:object*/, value /*:Array*/) /*:string*/ {
        var stepback = enterJSON(state, value)
            , parts    = []
            , text;

        for(var index = 0, length = lengthOf(value); index < length; ++index) {
            text = serializeJSON(state, String(index), value);
            parts.push(text === void null ? 'null' : text);
        }

        return joinJSON(state, parts, '[', ']', stepback);
    }

    install(JSONObject, 'stringify', function(value /*:any*/, replacer /*:any*/, space /*:any*/) /*:any*/ {
        var state = { replacer: null, keys: null, gap: '', indent: '', stack: [] }
            , seen  = {}
            , item, tag, count;

        // The replacer: a function, or a list of the keys to keep (§25.5.2 step 4).
        if(typeof replacer === 'function') {
            state.replacer = replacer;
        } else if(isArray(replacer)) {
            state.keys = [];

            for(var index = 0, length = lengthOf(replacer); index < length; ++index) {
                item = layerGet(replacer, String(index));
                tag  = isObject(item) ? objectToString.call(item) : null;

                if(typeof item === 'string' || typeof item === 'number' || tag === '[object String]' || tag === '[object Number]') {
                    item = runtime.toString(item);

                    if(!own(seen, '$' + item)) {
                        seen['$' + item] = true;
                        state.keys.push(item);
                    }
                }
            }
        }

        // The gap: up to ten spaces, or the first ten characters of a string.
        if(isObject(space)) {
            tag = objectToString.call(space);

            if(tag === '[object Number]')
                space = toNumber(space);
            else if(tag === '[object String]')
                space = runtime.toString(space);
        }

        if(typeof space === 'number') {
            count = Math.min(10, toInteger(space));
            state.gap = count >= 1 ? repeat(' ', count) : '';
        } else if(typeof space === 'string') {
            state.gap = space.slice(0, 10);
        }

        return serializeJSON(state, '', { '': value });
    });

    install(JSONObject, SymbolToStringTag.key, 'JSON');
    install(global, 'JSON', JSONObject);

    // Date.prototype.toISOString and toJSON (§21.4.4.36-37), which JScript lacks.
    function pad(value /*:number*/, width /*:number*/) /*:string*/ {
        var text = String(value);

        while(text.length < width)
            text = '0' + text;

        return text;
    }

    install(Date.prototype, 'toISOString', function() /*:string*/ {
        var time, year;

        if(objectToString.call(this) !== '[object Date]')
            throw new TypeError("Date.prototype.toISOString called on an incompatible receiver");

        time = this.getTime();

        if(!isFinite(time))
            throw new RangeError("Invalid time value");

        year = this.getUTCFullYear();

        return (year >= 0 && year <= 9999 ? pad(year, 4) : (year < 0 ? '-' : '+') + pad(Math.abs(year), 6))
            + '-' + pad(this.getUTCMonth() + 1, 2) + '-' + pad(this.getUTCDate(), 2)
            + 'T' + pad(this.getUTCHours(), 2) + ':' + pad(this.getUTCMinutes(), 2) + ':' + pad(this.getUTCSeconds(), 2)
            + '.' + pad(this.getUTCMilliseconds(), 3) + 'Z';
    });

    install(Date.prototype, 'toJSON', function(key /*:any*/) /*:any*/ {
        var object = toObject(this, "Date.prototype.toJSON")
            , primitive = objectToString.call(object) === '[object Date]' ? object.getTime() : object.valueOf()
            , method;

        if(typeof primitive === 'number' && !isFinite(primitive))
            return null;

        method = layerGet(object, 'toISOString');

        return callable(method, "toISOString").call(object);
    });

    // Number and Math (§21.1, §21.3)

    install(Number, 'EPSILON', Math.pow(2, -52));
    install(Number, 'MAX_SAFE_INTEGER', MAX_SAFE);
    install(Number, 'MIN_SAFE_INTEGER', -MAX_SAFE);
    install(Number, 'isNaN', function(value) { return typeof value === 'number' && value !== value; });
    install(Number, 'isFinite', function(value) { return typeof value === 'number' && isFinite(value); });
    install(Number, 'isInteger', function(value) { return typeof value === 'number' && isFinite(value) && Math.floor(value) === value; });
    install(Number, 'isSafeInteger', function(value) { return typeof value === 'number' && isFinite(value) && Math.floor(value) === value && Math.abs(value) <= MAX_SAFE; });
    install(Number, 'parseFloat', parseFloat);

    // Repair: parseInt reads "08" as 8 (parseInt-leading-zero, §19.2.5).
    var nativeParseInt = parseInt;

    install(global, 'parseInt', function(text /*:any*/, radix /*:any*/) /*:number*/ {
        var value = String(text).replace(LEADING, '');

        if(radix === void null || +radix === 0)
            radix = /^[+-]?0[xX]/.test(value) ? 16 : 10;

        return nativeParseInt(value, radix);
    });

    install(Number, 'parseInt', global.parseInt);

    install(Math, 'trunc', function(x) {
        x = +x;

        if(x !== x || x === 0 || x === Infinity || x === -Infinity)
            return x;

        return x < 0 ? Math.ceil(x) : Math.floor(x);
    });
    install(Math, 'sign', function(x) { x = +x; return x > 0 ? 1 : x < 0 ? -1 : x; });
    install(Math, 'cbrt', function(x) { x = +x; return x < 0 ? -Math.pow(-x, 1 / 3) : Math.pow(x, 1 / 3); });
    install(Math, 'log2', function(x) { return Math.log(x) / Math.LN2; });
    install(Math, 'log10', function(x) { return Math.log(x) / Math.LN10; });
    install(Math, 'log1p', function(x) { x = +x; return Math.abs(x) < 1e-5 ? x - x * x / 2 + x * x * x / 3 : Math.log(1 + x); });
    install(Math, 'expm1', function(x) { x = +x; return Math.abs(x) < 1e-5 ? x + x * x / 2 + x * x * x / 6 : Math.exp(x) - 1; });
    install(Math, 'hypot', function() { var sum = 0; for(var index = 0; index < arguments.length; ++index) sum += arguments[index] * arguments[index]; return Math.sqrt(sum); });
    install(Math, 'clz32', function(x) { x = x >>> 0; for(var bits = 0; bits < 32 && !(x & 0x80000000); ++bits) x <<= 1; return bits; });
    install(Math, 'imul', multiply32);
    install(Math, 'sinh', function(x) { return (Math.exp(x) - Math.exp(-x)) / 2; });
    install(Math, 'cosh', function(x) { return (Math.exp(x) + Math.exp(-x)) / 2; });
    install(Math, 'tanh', function(x) { var a = Math.exp(+x), b = Math.exp(-x); return a === Infinity ? 1 : b === Infinity ? -1 : (a - b) / (a + b); });

    install(Date, 'now', function() { return +new Date; });

    // Function.prototype.bind (§20.2.3.2): a bound function constructs like the
    // target when called with `new`.
    install(Function.prototype, 'bind', function(self /*:any*/) /*:function*/ {
        var target = callable(this, "Function.prototype.bind")
            , bound  = []
            , result;

        for(var index = 1; index < arguments.length; ++index)
            bound.push(arguments[index]);

        result = function() {
            var args = bound.slice(0);

            for(var item = 0; item < arguments.length; ++item)
                args.push(arguments[item]);

            if(this instanceof result)
                return runtime.construct(target, args);

            return functionApply.call(target, self, args);
        };

        result.prototype = target.prototype;

        return result;
    });

    // Map, Set, WeakMap, WeakSet (§24): insertion-ordered entries; lookups by
    // SameValueZero through a key index for primitives and a stamp for objects.

    var STAMP = '\x01bl\x01id'
        , stampCounter = 0;

    /*
     * entryKey
     * An index key for a Map/Set member: primitives by type and value, objects by
     * a hidden stamp (host objects, which cannot carry one, by a slow scan).
     */
    function entryKey(value /*:any*/) /*:?string*/ {
        var type = typeof value;

        if(value instanceof Object) {
            if(!own(value, STAMP)) {
                value[STAMP] = ++stampCounter;
                hide(value, STAMP);
            }

            return 'o' + value[STAMP];
        }

        if(type === 'object' && value !== null)
            return null;

        if(type === 'number')
            return value !== value ? 'nan' : 'n' + (value === 0 ? 0 : value);

        return type.charAt(0) + String(value);
    }

    /*
     * Collection
     * The shared storage of Map and Set: entries [key, value] with deletion holes,
     * so iterators keep their place as the spec requires (§24.1.5.1).
     */
    function Collection(owner /*:?object*/) {
        this.entries = [];
        this.index   = {};
        this.size    = 0;
        this.owner   = owner;
    }

    /*
     * Collection.prototype.resized
     * A Map's or Set's `size` is a getter (§24.1.3.10), which native code reads as
     * its marker (D1); so each instance also keeps an own, hidden `size` in step,
     * which native code reads as a number (CONTRACT.md D26).
     */
    Collection.prototype.resized = function() /*:void*/ {
        if(this.owner != null)
            this.owner.size = this.size;
    };

    Collection.prototype.find = function(key /*:any*/) /*:number*/ {
        var slot = entryKey(key);

        if(slot != null)
            return own(this.index, slot) ? this.index[slot] : -1;

        for(var position = 0; position < this.entries.length; ++position)
            if(this.entries[position] != null && this.entries[position][0] === key)
                return position;

        return -1;
    };

    Collection.prototype.set = function(key /*:any*/, value /*:any*/) /*:void*/ {
        var position = this.find(key)
            , slot;

        if(position >= 0) {
            this.entries[position][1] = value;

            return;
        }

        if(key === 0)
            key = 0;

        slot = entryKey(key);
        this.entries.push([key, value]);

        if(slot != null)
            this.index[slot] = this.entries.length - 1;

        ++this.size;
        this.resized();
    };

    Collection.prototype.remove = function(key /*:any*/) /*:boolean*/ {
        var position = this.find(key)
            , slot;

        if(position < 0)
            return false;

        slot = entryKey(key);

        if(slot != null)
            delete this.index[slot];

        this.entries[position] = null;
        --this.size;
        this.resized();

        return true;
    };

    Collection.prototype.clear = function() /*:void*/ {
        for(var position = 0; position < this.entries.length; ++position)
            this.entries[position] = null;

        this.index = {};
        this.size  = 0;
        this.resized();
    };

    /*
     * collectionIterator
     * Iterates live entries, skipping deleted ones and seeing added ones; a Map
     * Iterator or a Set Iterator by the store's kind (§24.1.5.1, §24.2.6.1).
     */
    function collectionIterator(store /*:Collection*/, kind /*:string*/) /*:object*/ {
        var position = 0
            , Kind     = store.owner != null && store.owner['\x01bl\x01kind'] === 'Set' ? SetIterator : MapIterator;

        return new Kind(function() /*:object*/ {
            while(store != null && position < store.entries.length) {
                var entry = store.entries[position++];

                if(entry != null)
                    return { value: kind === 'keys' ? entry[0] : kind === 'values' ? entry[1] : [entry[0], entry[1]], done: false };
            }

            store = null;

            return { value: void null, done: true };
        });
    }

    /*
     * storeOf
     * The Collection behind a Map / Set, or a TypeError for other receivers.
     */
    function storeOf(object /*:any*/, type /*:string*/) /*:Collection*/ {
        if(!(object instanceof Object) || !(object['\x01bl\x01store'] instanceof Collection) || object['\x01bl\x01kind'] !== type)
            throw new TypeError(type + " method called on an incompatible receiver");

        return object['\x01bl\x01store'];
    }

    /*
     * initCollection
     * Gives a new Map / Set its storage and fills it from an iterable.
     */
    function initCollection(object /*:object*/, type /*:string*/, iterable /*:any*/) /*:object*/ {
        var record;

        object['\x01bl\x01store'] = new Collection(type === 'Map' || type === 'Set' ? object : null);
        object['\x01bl\x01kind']  = type;
        hide(object, '\x01bl\x01store');
        hide(object, '\x01bl\x01kind');

        if(type === 'Map' || type === 'Set') {
            object.size = 0;
            hide(object, 'size');
        }

        if(iterable != null) {
            record = runtime.iterator(iterable);

            while(record.step()) {
                if(type === 'Map' || type === 'WeakMap') {
                    if(!(record.value instanceof Object)) {
                        record.abort();

                        throw new TypeError("Iterator value " + record.value + " is not an entry object");
                    }

                    object.set(layerGet(record.value, '0'), layerGet(record.value, '1'));
                } else {
                    object.add(record.value);
                }
            }
        }

        return object;
    }

    var MapFunction = function(iterable /*:any*/) {
        if(!(this instanceof MapFunction))
            throw new TypeError("Constructor Map requires 'new'");

        return initCollection(this, 'Map', iterable);
    };

    var SetFunction = function(iterable /*:any*/) {
        if(!(this instanceof SetFunction))
            throw new TypeError("Constructor Set requires 'new'");

        return initCollection(this, 'Set', iterable);
    };

    var WeakMapFunction = function(iterable /*:any*/) {
        if(!(this instanceof WeakMapFunction))
            throw new TypeError("Constructor WeakMap requires 'new'");

        return initCollection(this, 'WeakMap', iterable);
    };

    var WeakSetFunction = function(iterable /*:any*/) {
        if(!(this instanceof WeakSetFunction))
            throw new TypeError("Constructor WeakSet requires 'new'");

        return initCollection(this, 'WeakSet', iterable);
    };

    /*
     * getSetRecord
     * GetSetRecord (§24.2.1.2): the size, has and keys an argument of the Set
     * methods must have, each read once and in this order.
     */
    function getSetRecord(object /*:any*/) /*:object*/ {
        var size, has, keys;

        if(!isObject(object))
            throw new TypeError("The argument of a Set method must be a set-like object");

        size = toNumber(layerGet(object, 'size'));

        if(size !== size)
            throw new TypeError("The 'size' of a set-like object is not a number");

        size = toInteger(size);

        if(size < 0)
            throw new RangeError("The 'size' of a set-like object is negative");

        has = layerGet(object, 'has');

        if(typeof has !== 'function')
            throw new TypeError("The 'has' of a set-like object is not a function");

        keys = layerGet(object, 'keys');

        if(typeof keys !== 'function')
            throw new TypeError("The 'keys' of a set-like object is not a function");

        return { set: object, size: size, has: has, keys: keys };
    }

    /*
     * setLikeKeys / setLikeHas
     * GetIteratorFromMethod (§7.4.4) on a set record's keys, and a call of its has.
     */
    function setLikeKeys(record /*:object*/) /*:IteratorRecord*/ {
        var iterator = record.keys.call(record.set);

        if(!isObject(iterator))
            throw new TypeError("The 'keys' of a set-like object returned a non-object");

        return new IteratorRecord(iterator, layerGet(iterator, 'next'));
    }

    function setLikeHas(record /*:object*/, value /*:any*/) /*:boolean*/ {
        return !!record.has.call(record.set, value);
    }

    /*
     * copySet
     * A new Set (OrdinaryObjectCreate(%Set.prototype%), not through a subclass)
     * holding a store's values, in order.
     */
    function copySet(store /*:?Collection*/) /*:object*/ {
        var result = new SetFunction()
            , copy   = storeOf(result, 'Set');

        for(var position = 0; store != null && position < store.entries.length; ++position)
            if(store.entries[position] != null)
                copy.set(store.entries[position][0], store.entries[position][0]);

        return result;
    }

    /*
     * groupBy
     * GroupBy (§7.3.35) for Object.groupBy (property keys) and Map.groupBy (any
     * key, -0 as +0); `add(key, value)` adds to the key's group.
     */
    function groupBy(items /*:any*/, fn /*:any*/, what /*:string*/, toKey /*:function*/, add /*:function*/) /*:void*/ {
        var record;

        if(items == null)
            throw new TypeError(what + " called on null or undefined");

        callable(fn, what);
        record = runtime.iterator(items);

        for(var index = 0; record.step(); ++index)
            add(helperCall(record, function(value, position) { return toKey(fn(value, position)); }, [record.value, index]), record.value);
    }

    /*
     * weakKey
     * WeakMap / WeakSet keys must be objects (§24.3.3.5 CanBeHeldWeakly).
     */
    function weakKey(key /*:any*/) /*:any*/ {
        if(!canBeHeldWeakly(key))
            throw new TypeError("Invalid value used as weak collection key");

        return key;
    }

    (function() {
        var map = MapFunction.prototype
            , set = SetFunction.prototype
            , weakMap = WeakMapFunction.prototype
            , weakSet = WeakSetFunction.prototype;

        install(map, 'get', function(key) { var store = storeOf(this, 'Map'), position = store.find(key); return position < 0 ? void null : store.entries[position][1]; });
        install(map, 'set', function(key, value) { storeOf(this, 'Map').set(key, value); return this; });
        install(map, 'has', function(key) { return storeOf(this, 'Map').find(key) >= 0; });
        install(map, 'delete', function(key) { return storeOf(this, 'Map').remove(key); });
        install(map, 'clear', function() { storeOf(this, 'Map').clear(); });
        install(map, 'forEach', function(fn, self) { var store = storeOf(this, 'Map'), iterator = collectionIterator(store, 'entries'), step; callable(fn, "Map.prototype.forEach"); while(!(step = iterator.next()).done) fn.call(self, step.value[1], step.value[0], this); });
        install(map, 'keys', function() { return collectionIterator(storeOf(this, 'Map'), 'keys'); });
        install(map, 'values', function() { return collectionIterator(storeOf(this, 'Map'), 'values'); });
        install(map, 'entries', function() { return collectionIterator(storeOf(this, 'Map'), 'entries'); });
        install(map, SymbolIterator.key, map.entries);
        runtime.defineAccessor(map, 'size', function() { return storeOf(this, 'Map').size; }, null, false);
        install(map, SymbolToStringTag.key, 'Map');

        install(set, 'add', function(value) { storeOf(this, 'Set').set(value, value); return this; });
        install(set, 'has', function(value) { return storeOf(this, 'Set').find(value) >= 0; });
        install(set, 'delete', function(value) { return storeOf(this, 'Set').remove(value); });
        install(set, 'clear', function() { storeOf(this, 'Set').clear(); });
        install(set, 'forEach', function(fn, self) { var store = storeOf(this, 'Set'), iterator = collectionIterator(store, 'keys'), step; callable(fn, "Set.prototype.forEach"); while(!(step = iterator.next()).done) fn.call(self, step.value, step.value, this); });
        install(set, 'values', function() { return collectionIterator(storeOf(this, 'Set'), 'keys'); });
        install(set, 'keys', set.values);
        install(set, 'entries', function() { return collectionIterator(storeOf(this, 'Set'), 'entries'); });
        install(set, SymbolIterator.key, set.values);
        runtime.defineAccessor(set, 'size', function() { return storeOf(this, 'Set').size; }, null, false);
        install(set, SymbolToStringTag.key, 'Set');

        // The set methods (§24.2.4): a side whose size allows it is walked by its
        // store, re-reading the length after each call of the other's has(), as
        // has() may add to this set.
        install(set, 'union', function(other /*:any*/) /*:object*/ {
            var store  = storeOf(this, 'Set')
                , record = getSetRecord(other)
                , keys   = setLikeKeys(record)
                , result = copySet(store)
                , out    = storeOf(result, 'Set');

            while(keys.step())
                out.set(keys.value, keys.value);

            return result;
        });

        install(set, 'intersection', function(other /*:any*/) /*:object*/ {
            var store  = storeOf(this, 'Set')
                , record = getSetRecord(other)
                , result = copySet(null)
                , out    = storeOf(result, 'Set')
                , keys;

            if(store.size <= record.size) {
                for(var position = 0; position < store.entries.length; ++position) {
                    var entry = store.entries[position];

                    if(entry != null && setLikeHas(record, entry[0]))
                        out.set(entry[0], entry[0]);
                }
            } else {
                keys = setLikeKeys(record);

                while(keys.step())
                    if(store.find(keys.value) >= 0)
                        out.set(keys.value, keys.value);
            }

            return result;
        });

        install(set, 'difference', function(other /*:any*/) /*:object*/ {
            var store  = storeOf(this, 'Set')
                , record = getSetRecord(other)
                , result = copySet(store)
                , out    = storeOf(result, 'Set')
                , keys;

            if(store.size <= record.size) {
                for(var position = 0; position < out.entries.length; ++position) {
                    var entry = out.entries[position];

                    if(entry != null && setLikeHas(record, entry[0]))
                        out.remove(entry[0]);
                }
            } else {
                keys = setLikeKeys(record);

                while(keys.step())
                    out.remove(keys.value);
            }

            return result;
        });

        install(set, 'symmetricDifference', function(other /*:any*/) /*:object*/ {
            var store  = storeOf(this, 'Set')
                , record = getSetRecord(other)
                , keys   = setLikeKeys(record)
                , result = copySet(store)
                , out    = storeOf(result, 'Set');

            while(keys.step()) {
                if(store.find(keys.value) >= 0)
                    out.remove(keys.value);
                else
                    out.set(keys.value, keys.value);
            }

            return result;
        });

        install(set, 'isSubsetOf', function(other /*:any*/) /*:boolean*/ {
            var store  = storeOf(this, 'Set')
                , record = getSetRecord(other);

            if(store.size > record.size)
                return false;

            for(var position = 0; position < store.entries.length; ++position)
                if(store.entries[position] != null && !setLikeHas(record, store.entries[position][0]))
                    return false;

            return true;
        });

        install(set, 'isSupersetOf', function(other /*:any*/) /*:boolean*/ {
            var store  = storeOf(this, 'Set')
                , record = getSetRecord(other)
                , keys;

            if(store.size < record.size)
                return false;

            keys = setLikeKeys(record);

            while(keys.step()) {
                if(store.find(keys.value) < 0) {
                    keys.close();

                    return false;
                }
            }

            return true;
        });

        install(set, 'isDisjointFrom', function(other /*:any*/) /*:boolean*/ {
            var store  = storeOf(this, 'Set')
                , record = getSetRecord(other)
                , keys;

            if(store.size <= record.size) {
                for(var position = 0; position < store.entries.length; ++position)
                    if(store.entries[position] != null && setLikeHas(record, store.entries[position][0]))
                        return false;

                return true;
            }

            keys = setLikeKeys(record);

            while(keys.step()) {
                if(store.find(keys.value) >= 0) {
                    keys.close();

                    return false;
                }
            }

            return true;
        });

        install(MapFunction, 'groupBy', function(items /*:any*/, fn /*:function*/) /*:object*/ {
            var result = new MapFunction()
                , out    = storeOf(result, 'Map');

            groupBy(items, fn, "Map.groupBy", function(key) { return key; }, function(key, value) {
                var position = out.find(key);

                if(position < 0)
                    out.set(key, [value]);
                else
                    out.entries[position][1].push(value);
            });

            return result;
        });

        install(weakMap, 'get', function(key) { var store = storeOf(this, 'WeakMap'), position = store.find(key); return position < 0 ? void null : store.entries[position][1]; });
        install(weakMap, 'set', function(key, value) { storeOf(this, 'WeakMap').set(weakKey(key), value); return this; });
        install(weakMap, 'has', function(key) { return storeOf(this, 'WeakMap').find(key) >= 0; });
        install(weakMap, 'delete', function(key) { return storeOf(this, 'WeakMap').remove(key); });

        install(weakSet, 'add', function(value) { storeOf(this, 'WeakSet').set(weakKey(value), value); return this; });
        install(weakSet, 'has', function(value) { return storeOf(this, 'WeakSet').find(value) >= 0; });
        install(weakSet, 'delete', function(value) { return storeOf(this, 'WeakSet').remove(value); });
    })();

    install(global, 'Map', MapFunction);
    install(global, 'Set', SetFunction);
    install(global, 'WeakMap', WeakMapFunction);
    install(global, 'WeakSet', WeakSetFunction);
    install(global, 'globalThis', global);

    /*
     * canBeHeldWeakly
     * CanBeHeldWeakly (§9.13): an object, or a Symbol that Symbol.for did not
     * register.
     */
    function canBeHeldWeakly(value /*:any*/) /*:boolean*/ {
        if(value instanceof SymbolValue)
            return !(own(registry, '$' + value.description) && registry['$' + value.description] === value);

        return isObject(value);
    }

    /*
     * WeakRefFunction / FinalizationRegistryFunction
     * WeakRef (§26.1) and FinalizationRegistry (§26.2). The runtime never
     * collects a target, which the spec allows (§9.9.3): deref() always returns
     * it, and a cleanup callback never runs. A registry keeps only each cell's
     * held value and token, not its target.
     */
    var WEAK_STATE = '\x01bl\x01weak';

    var WeakRefFunction = function(target /*:any*/) {
        if(!(this instanceof WeakRefFunction) || own(this, WEAK_STATE))
            throw new TypeError("Constructor WeakRef requires 'new'");

        if(!canBeHeldWeakly(target))
            throw new TypeError("WeakRef: invalid target");

        this[WEAK_STATE] = { kind: WeakRefFunction, target: target };
        hide(this, WEAK_STATE);
    };

    var FinalizationRegistryFunction = function(cleanup /*:function*/) {
        if(!(this instanceof FinalizationRegistryFunction) || own(this, WEAK_STATE))
            throw new TypeError("Constructor FinalizationRegistry requires 'new'");

        this[WEAK_STATE] = { kind: FinalizationRegistryFunction, cleanup: callable(cleanup, "FinalizationRegistry"), cells: [] };
        hide(this, WEAK_STATE);
    };

    function weakState(object /*:any*/, kind /*:function*/, what /*:string*/) /*:object*/ {
        var state = isObject(object) && own(object, WEAK_STATE) ? object[WEAK_STATE] : null;

        if(state == null || state.kind !== kind)
            throw new TypeError(what + " called on an incompatible receiver");

        return state;
    }

    install(WeakRefFunction.prototype, 'deref', function() /*:any*/ {
        return weakState(this, WeakRefFunction, "WeakRef.prototype.deref").target;
    });

    install(WeakRefFunction.prototype, SymbolToStringTag.key, 'WeakRef');

    install(FinalizationRegistryFunction.prototype, 'register', function(target /*:any*/, held /*:any*/, token /*:any*/) /*:void*/ {
        var state = weakState(this, FinalizationRegistryFunction, "FinalizationRegistry.prototype.register");

        if(!canBeHeldWeakly(target))
            throw new TypeError("FinalizationRegistry.prototype.register: invalid target");

        if(target === held)
            throw new TypeError("FinalizationRegistry.prototype.register: the target and the held value are the same");

        if(!canBeHeldWeakly(token) && token !== void null)
            throw new TypeError("FinalizationRegistry.prototype.register: invalid unregister token");

        state.cells.push({ held: held, token: canBeHeldWeakly(token) ? token : null });
    });

    install(FinalizationRegistryFunction.prototype, 'unregister', function(token /*:any*/) /*:boolean*/ {
        var state   = weakState(this, FinalizationRegistryFunction, "FinalizationRegistry.prototype.unregister")
            , removed = false
            , kept    = [];

        if(!canBeHeldWeakly(token))
            throw new TypeError("FinalizationRegistry.prototype.unregister: invalid unregister token");

        for(var index = 0; index < state.cells.length; ++index) {
            if(state.cells[index].token === token)
                removed = true;
            else
                kept.push(state.cells[index]);
        }

        state.cells = kept;

        return removed;
    });

    install(FinalizationRegistryFunction.prototype, SymbolToStringTag.key, 'FinalizationRegistry');
    install(global, 'WeakRef', WeakRefFunction);
    install(global, 'FinalizationRegistry', FinalizationRegistryFunction);

    // Symbol.for / keyFor (§20.4.2.2, §20.4.2.6) and well-known symbol lookup.
    SymbolFunction['for'] = function(name /*:any*/) /*:SymbolValue*/ {
        var key = '$' + String(name);

        if(!own(registry, key))
            registry[key] = new SymbolValue(String(name));

        return registry[key];
    };

    SymbolFunction.keyFor = function(symbol /*:any*/) /*:any*/ {
        if(!(symbol instanceof SymbolValue))
            throw new TypeError(symbol + " is not a symbol");

        for(var key in registry)
            if(own(registry, key) && registry[key] === symbol)
                return key.slice(1);

        return void null;
    };

    var registry = {};

    // -- Event loop (HTML timers, promise jobs) --

    var jobs   = []
        , timers = []
        , timerId = 0
        , timerOrder = 0;

    /*
     * enqueueJob
     * HostEnqueuePromiseJob (§9.5.5): jobs run in FIFO order once the current
     * script has finished.
     */
    function enqueueJob(job /*:function*/) /*:void*/ {
        jobs.push(job);
    }

    /*
     * runJobs
     * Runs promise jobs until none remain; an error from a job is reported and
     * does not stop the others (HTML: report the exception).
     */
    function runJobs() /*:void*/ {
        while(jobs.length) {
            try {
                jobs.shift()();
            } catch(error) {
                reportError(error);
            }
        }
    }

    /*
     * reportError
     * An uncaught error from a job or a timer.
     */
    function reportError(error /*:any*/) /*:void*/ {
        if(typeof WScript !== 'undefined' && WScript.StdErr != null)
            WScript.StdErr.WriteLine("Uncaught " + (error != null && error.name != null ? error.name + ": " + error.message : String(error)));
    }

    /*
     * runtime.drain
     * The event loop for WSH, which has none: promise jobs first, then each due
     * timer in order of its due time, with the jobs it queued run after it
     * (HTML §8.1.7.3). Sleeps until the next timer is due. The footer of each
     * compiled program and the host call this.
     */
    runtime.drain = function() /*:void*/ {
        runJobs();

        while(runNextTimer())
            ;
    };

    /*
     * runNextTimer
     * One turn of the event loop after the jobs: the timer due first (earliest,
     * then oldest) runs once it is due, then the jobs it queued. Without
     * WScript.Sleep (other hosts) a timer not due yet only returns, so the
     * caller asks again. False when no timer is left.
     */
    function runNextTimer() /*:boolean*/ {
        var next = 0
            , timer, wait;

        if(!timers.length)
            return false;

        for(var index = 1; index < timers.length; ++index)
            if(timers[index].due < timers[next].due || (timers[index].due === timers[next].due && timers[index].order < timers[next].order))
                next = index;

        wait = timers[next].due - (+new Date);

        if(wait > 0) {
            if(typeof WScript === 'undefined' || typeof WScript.Sleep === 'undefined')
                return true;

            WScript.Sleep(wait);
        }

        timer = timers[next];

        if(timer.repeat) {
            timer.due   = (+new Date) + timer.delay;
            timer.order = ++timerOrder;
        } else {
            nativeSplice.call(timers, next, 1);
        }

        try {
            timer.callback.apply(global, timer.args);
        } catch(error) {
            reportError(error);
        }

        runJobs();

        return true;
    }

    /*
     * runtime.wait
     * A synchronous await for hosts that need one (WSH scripts, script loaders
     * await()): runs the event loop until `value` settles, then returns its
     * result or throws its reason. A value that is not a thenable comes back as
     * it is. Not a spec'd function. A promise nothing can settle any more (no
     * jobs, no timers) is a TypeError rather than a hang.
     */
    runtime.wait = function(value /*:any*/) /*:any*/ {
        var promise = promiseResolve(value);

        runJobs();

        while(promise['\x01bl\x01state'] === 'pending')
            if(!runNextTimer())
                throw new TypeError("baseline.wait: the promise can no longer settle (no jobs or timers are left)");

        if(promise['\x01bl\x01state'] === 'rejected')
            throw promise['\x01bl\x01result'];

        return promise['\x01bl\x01result'];
    };

    /*
     * addTimer
     * setTimeout / setInterval (HTML §8.6): a callback, a delay of at least 0 ms,
     * and extra arguments. Returns the timer's id.
     */
    function addTimer(callback /*:any*/, delay /*:any*/, args /*:object*/, repeat /*:boolean*/) /*:number*/ {
        var extra = [];

        for(var index = 2; index < args.length; ++index)
            extra.push(args[index]);

        if(typeof callback !== 'function') {
            var code = String(callback);

            callback = function() {
                (0, eval)(code);
            };
        }

        delay = Math.max(0, +delay || 0);
        timers.push({ id: ++timerId, callback: callback, args: extra, delay: delay, due: (+new Date) + delay, order: ++timerOrder, repeat: repeat });

        return timerId;
    }

    /*
     * removeTimer
     * clearTimeout / clearInterval.
     */
    function removeTimer(id /*:any*/) /*:void*/ {
        for(var index = 0; index < timers.length; ++index)
            if(timers[index].id === id)
                nativeSplice.call(timers, index, 1);
    }

    install(global, 'setTimeout', function(callback, delay) { return addTimer(callback, delay, arguments, false); });
    install(global, 'setInterval', function(callback, delay) { return addTimer(callback, delay, arguments, true); });
    install(global, 'clearTimeout', removeTimer);
    install(global, 'clearInterval', removeTimer);
    install(global, 'queueMicrotask', function(callback) {
        callable(callback, "queueMicrotask");
        enqueueJob(function() {
            callback();
        });
    });

    // -- Promise (§27.2) --

    /*
     * PromiseValue
     * A promise: its state, result, and pending reactions.
     */
    var PromiseFunction = function(executor /*:function*/) {
        var resolving;

        if(!(this instanceof PromiseFunction))
            throw new TypeError("Promise constructor cannot be invoked without 'new'");

        callable(executor, "Promise resolver");
        this['\x01bl\x01state']     = 'pending';
        this['\x01bl\x01result']    = void null;
        this['\x01bl\x01reactions'] = [];
        hide(this, '\x01bl\x01state');
        resolving = createResolvingFunctions(this);

        try {
            executor(resolving.resolve, resolving.reject);
        } catch(error) {
            resolving.reject(error);
        }
    };

    /*
     * isPromise
     * Whether a value is one of this runtime's promises.
     */
    function isPromise(value /*:any*/) /*:boolean*/ {
        return value instanceof Object && own(value, '\x01bl\x01state');
    }

    /*
     * createResolvingFunctions
     * The resolve / reject pair of a promise (§27.2.1.3): only the first call
     * counts; resolving with a thenable queues a job to adopt its state.
     */
    function createResolvingFunctions(promise /*:object*/) /*:object*/ {
        var done = false;

        return {
            resolve: function(resolution /*:any*/) /*:void*/ {
                var then;

                if(done)
                    return;

                done = true;

                if(resolution === promise) {
                    rejectPromise(promise, new TypeError("A promise cannot be resolved with itself"));

                    return;
                }

                if(!(resolution instanceof Object) && typeof resolution !== 'function') {
                    fulfillPromise(promise, resolution);

                    return;
                }

                try {
                    then = layerGet(resolution, 'then');
                } catch(error) {
                    rejectPromise(promise, error);

                    return;
                }

                if(typeof then !== 'function') {
                    fulfillPromise(promise, resolution);

                    return;
                }

                // NewPromiseResolveThenableJob (§27.2.2.2).
                enqueueJob(function() {
                    var inner = createResolvingFunctions(promise);

                    try {
                        then.call(resolution, inner.resolve, inner.reject);
                    } catch(error) {
                        inner.reject(error);
                    }
                });
            }
            , reject: function(reason /*:any*/) /*:void*/ {
                if(done)
                    return;

                done = true;
                rejectPromise(promise, reason);
            }
        };
    }

    /*
     * fulfillPromise / rejectPromise / triggerReactions
     * Settle a promise and queue a job per reaction (§27.2.1.4, §27.2.1.7, §27.2.1.8).
     */
    function fulfillPromise(promise /*:object*/, value /*:any*/) /*:void*/ {
        settle(promise, 'fulfilled', value);
    }

    function rejectPromise(promise /*:object*/, reason /*:any*/) /*:void*/ {
        settle(promise, 'rejected', reason);
    }

    function settle(promise /*:object*/, state /*:string*/, value /*:any*/) /*:void*/ {
        var reactions = promise['\x01bl\x01reactions'];

        promise['\x01bl\x01state']     = state;
        promise['\x01bl\x01result']    = value;
        promise['\x01bl\x01reactions'] = null;

        for(var index = 0; index < reactions.length; ++index)
            queueReaction(reactions[index], state, value);
    }

    /*
     * queueReaction
     * NewPromiseReactionJob (§27.2.2.1): run the handler, then settle the derived
     * promise with its result.
     */
    function queueReaction(reaction /*:object*/, state /*:string*/, value /*:any*/) /*:void*/ {
        enqueueJob(function() {
            var handler = state === 'fulfilled' ? reaction.onFulfilled : reaction.onRejected
                , result;

            if(typeof handler !== 'function') {
                if(reaction.capability != null)
                    (state === 'fulfilled' ? reaction.capability.resolve : reaction.capability.reject)(value);

                return;
            }

            try {
                result = handler(value);
            } catch(error) {
                if(reaction.capability != null)
                    reaction.capability.reject(error);

                return;
            }

            if(reaction.capability != null)
                reaction.capability.resolve(result);
        });
    }

    /*
     * performThen
     * PerformPromiseThen (§27.2.5.4.1).
     */
    function performThen(promise /*:object*/, onFulfilled /*:any*/, onRejected /*:any*/, capability /*:?object*/) /*:void*/ {
        var reaction = { onFulfilled: onFulfilled, onRejected: onRejected, capability: capability }
            , state    = promise['\x01bl\x01state'];

        if(state === 'pending')
            promise['\x01bl\x01reactions'].push(reaction);
        else
            queueReaction(reaction, state, promise['\x01bl\x01result']);
    }

    /*
     * newCapability
     * NewPromiseCapability(%Promise%) (§27.2.1.5).
     */
    function newCapability() /*:object*/ {
        var capability = {};

        capability.promise = new PromiseFunction(function(resolve, reject) {
            capability.resolve = resolve;
            capability.reject  = reject;
        });

        return capability;
    }

    /*
     * promiseResolve
     * PromiseResolve(%Promise%, x) (§27.2.4.7.1): a promise of ours stays as it is.
     */
    function promiseResolve(value /*:any*/) /*:object*/ {
        var capability;

        if(isPromise(value) && value.constructor === PromiseFunction)
            return value;

        capability = newCapability();
        capability.resolve(value);

        return capability.promise;
    }

    install(PromiseFunction.prototype, 'then', function(onFulfilled /*:any*/, onRejected /*:any*/) /*:object*/ {
        var capability;

        if(!isPromise(this))
            throw new TypeError("Promise.prototype.then called on an incompatible receiver");

        capability = newCapability();
        performThen(this, onFulfilled, onRejected, capability);

        return capability.promise;
    });

    install(PromiseFunction.prototype, 'catch', function(onRejected /*:any*/) /*:object*/ {
        return layerGet(this, 'then').call(this, void null, onRejected);
    });

    install(PromiseFunction.prototype, 'finally', function(onFinally /*:any*/) /*:object*/ {
        if(typeof onFinally !== 'function')
            return this.then(onFinally, onFinally);

        return this.then(function(value) {
            return promiseResolve(onFinally()).then(function() {
                return value;
            });
        }, function(reason) {
            return promiseResolve(onFinally()).then(function() {
                throw reason;
            });
        });
    });

    install(PromiseFunction.prototype, SymbolToStringTag.key, 'Promise');

    install(PromiseFunction, 'resolve', function(value /*:any*/) /*:object*/ {
        return promiseResolve(value);
    });

    install(PromiseFunction, 'reject', function(reason /*:any*/) /*:object*/ {
        var capability = newCapability();

        capability.reject(reason);

        return capability.promise;
    });

    install(PromiseFunction, 'withResolvers', function() /*:object*/ {
        var capability = newCapability();

        return { promise: capability.promise, resolve: capability.resolve, reject: capability.reject };
    });

    install(PromiseFunction, 'try', function(fn /*:any*/) /*:object*/ {
        var capability = newCapability()
            , args       = [];

        for(var index = 1; index < arguments.length; ++index)
            args.push(arguments[index]);

        try {
            capability.resolve(functionApply.call(callable(fn, "Promise.try"), void null, args));
        } catch(error) {
            capability.reject(error);
        }

        return capability.promise;
    });

    /*
     * combinator
     * Promise.all / allSettled / any / race (§27.2.4): each element through
     * Promise.resolve and then, in order; `settle` decides per kind.
     */
    function combinator(iterable /*:any*/, kind /*:string*/) /*:object*/ {
        var capability = newCapability()
            , values     = []
            , remaining  = 1
            , record, index;

        try {
            record = runtime.iterator(iterable);

            for(index = 0; record.step(); ++index) {
                (function(position /*:number*/, item /*:any*/) {
                    var called = false
                        , next   = layerGet(PromiseFunction, 'resolve').call(PromiseFunction, item);

                    if(kind !== 'race') {
                        values.push(void null);
                        ++remaining;
                    }

                    layerGet(next, 'then').call(next, function(value) {
                        if(called)
                            return;

                        called = true;

                        if(kind === 'race') {
                            capability.resolve(value);
                        } else if(kind === 'any') {
                            capability.resolve(value);
                        } else {
                            values[position] = kind === 'allSettled' ? { status: 'fulfilled', value: value } : value;

                            if(--remaining === 0)
                                capability.resolve(values);
                        }
                    }, function(reason) {
                        if(called)
                            return;

                        called = true;

                        if(kind === 'race' || kind === 'all') {
                            capability.reject(reason);
                        } else if(kind === 'allSettled') {
                            values[position] = { status: 'rejected', reason: reason };

                            if(--remaining === 0)
                                capability.resolve(values);
                        } else {
                            values[position] = reason;

                            if(--remaining === 0)
                                capability.reject(aggregateError(values, "All promises were rejected"));
                        }
                    });
                })(index, record.value);
            }

            if(kind !== 'race' && --remaining === 0)
                kind === 'any' ? capability.reject(aggregateError(values, "All promises were rejected")) : capability.resolve(values);
        } catch(error) {
            if(record != null)
                record.abort();

            capability.reject(error);
        }

        return capability.promise;
    }

    install(PromiseFunction, 'all', function(iterable) { return combinator(iterable, 'all'); });
    install(PromiseFunction, 'allSettled', function(iterable) { return combinator(iterable, 'allSettled'); });
    install(PromiseFunction, 'any', function(iterable) { return combinator(iterable, 'any'); });
    install(PromiseFunction, 'race', function(iterable) { return combinator(iterable, 'race'); });
    install(global, 'Promise', PromiseFunction);

    /*
     * AggregateErrorFunction / aggregateError
     * AggregateError (§20.5.7): an Error with an `errors` list. The options
     * argument is read from `arguments`, so the function's length is 2.
     */
    var AggregateErrorFunction = function(errors /*:any*/, message /*:any*/) {
        var self = initError(errorSelf(this, AggregateErrorFunction), message, arguments[2]);

        self.errors = runtime.spreadInto([], errors);
        hide(self, 'errors');

        return self;
    };

    errorPrototype(AggregateErrorFunction, 'AggregateError');

    function aggregateError(errors /*:Array*/, message /*:string*/) /*:Error*/ {
        return new AggregateErrorFunction(errors, message);
    }

    install(global, 'AggregateError', AggregateErrorFunction);

    // -- Generators (§27.5) and async functions (§27.7) --

    /*
     * Context
     * The state of one coroutine activation, driven through its step function
     * (the design of regenerator-runtime). `next` is where to resume, `prev` the
     * location now running; each try entry is [try, catch, finally, after] with a
     * completion record.
     */
    function Context(entries /*:Array*/) {
        this.prev     = 0;
        this.next     = 0;
        this.sent     = void null;
        this.done     = false;
        this.rval     = void null;
        this.mode     = 'yield';
        this.entries  = [{ tryLoc: -1, completion: { type: 'normal' } }];

        for(var index = 0; index < entries.length; ++index)
            this.entries.push({ tryLoc: entries[index][0], catchLoc: entries[index][1], finallyLoc: entries[index][2], afterLoc: entries[index][3], completion: { type: 'normal' } });
    }

    var CONTINUE = {};

    /*
     * Context.prototype.awaiting / delegating
     * Tag a value the step function returns: an await (async functions) or a
     * yield* delegation.
     */
    Context.prototype.awaiting = function(value /*:any*/) /*:any*/ {
        this.mode = 'await';

        return value;
    };

    Context.prototype.delegating = function(iterable /*:any*/) /*:any*/ {
        this.mode = 'delegate';

        return iterable;
    };

    /*
     * Context.prototype.stop
     * The body finished: the return value, or the throw that escaped.
     */
    Context.prototype.stop = function() /*:any*/ {
        var root = this.entries[0].completion;

        this.done = true;

        if(root.type === 'throw')
            throw root.arg;

        return this.rval;
    };

    /*
     * Context.prototype.abrupt
     * A break / continue / return: through the innermost finally between here and
     * the target, else directly (§14.15.3).
     */
    Context.prototype.abrupt = function(type /*:string*/, arg /*:any*/) /*:any*/ {
        var finallyEntry = null
            , record;

        for(var index = this.entries.length - 1; index > 0; --index) {
            var entry = this.entries[index];

            if(entry.tryLoc <= this.prev && entry.finallyLoc != null && this.prev < entry.finallyLoc) {
                finallyEntry = entry;

                break;
            }
        }

        if(finallyEntry != null && (type === 'break' || type === 'continue') && finallyEntry.tryLoc <= arg && arg <= finallyEntry.finallyLoc)
            finallyEntry = null;

        record = finallyEntry != null ? finallyEntry.completion : {};
        record.type = type;
        record.arg  = arg;

        if(finallyEntry != null) {
            this.next = finallyEntry.finallyLoc;

            return CONTINUE;
        }

        return this.complete(record, null);
    };

    /*
     * Context.prototype.complete
     * Carries out a completion record.
     */
    Context.prototype.complete = function(record /*:object*/, afterLoc /*:?number*/) /*:any*/ {
        if(record.type === 'throw')
            throw record.arg;

        if(record.type === 'break' || record.type === 'continue') {
            this.next = record.arg;
        } else if(record.type === 'return') {
            this.rval = record.arg;
            this.next = -1;
            this.returning = true;
        } else if(afterLoc != null) {
            this.next = afterLoc;
        }

        return CONTINUE;
    };

    /*
     * Context.prototype.finish
     * The end of a finally block: resume the completion that entered it.
     */
    Context.prototype.finish = function(finallyLoc /*:number*/) /*:any*/ {
        for(var index = this.entries.length - 1; index > 0; --index) {
            var entry = this.entries[index];

            if(entry.finallyLoc === finallyLoc) {
                var record = entry.completion;

                entry.completion = { type: 'normal' };

                return this.complete(record, entry.afterLoc);
            }
        }

        throw internalError("finish without a matching finally");
    };

    /*
     * Context.prototype.caught
     * The exception a catch block receives.
     */
    Context.prototype.caught = function(tryLoc /*:number*/) /*:any*/ {
        for(var index = this.entries.length - 1; index > 0; --index) {
            var entry = this.entries[index];

            if(entry.tryLoc === tryLoc) {
                var record = entry.completion;

                entry.completion = { type: 'normal' };

                return record.type === 'throw' ? record.arg : void null;
            }
        }

        throw internalError("catch without a matching try");
    };

    /*
     * Context.prototype.dispatch
     * A throw at `prev`: to the innermost catch or finally covering it, else out
     * of the body. Returns false when nothing handles it.
     */
    Context.prototype.dispatch = function(error /*:any*/) /*:boolean*/ {
        for(var index = this.entries.length - 1; index > 0; --index) {
            var entry = this.entries[index];

            if(entry.tryLoc > this.prev)
                continue;

            if(entry.catchLoc != null && this.prev < entry.catchLoc) {
                entry.completion = { type: 'throw', arg: error };
                this.next = entry.catchLoc;

                return true;
            }

            if(entry.finallyLoc != null && this.prev < entry.finallyLoc) {
                entry.completion = { type: 'throw', arg: error };
                this.next = entry.finallyLoc;

                return true;
            }
        }

        this.entries[0].completion = { type: 'throw', arg: error };
        this.done = true;

        return false;
    };

    /*
     * runStep
     * Runs the step function until it yields, awaits, delegates, returns, or
     * throws out. Returns { kind: 'yield' | 'await' | 'delegate' | 'return',
     * value }.
     */
    function runStep(context /*:Context*/, step /*:function*/, self /*:any*/) /*:object*/ {
        var value;

        running: while(true) {
            if(context.returning) {
                context.done = true;

                return { kind: 'return', value: context.rval };
            }

            try {
                context.mode = 'yield';
                value = step.call(self, context);
            } catch(error) {
                if(context.dispatch(error))
                    continue running;

                throw error;
            }

            if(value === CONTINUE)
                continue running;

            if(context.done)
                return { kind: 'return', value: value };

            return { kind: context.mode, value: value };
        }
    }

    /*
     * resumeWith
     * How a suspended coroutine resumes: next(v), throw(e), or return(v).
     */
    function resumeWith(context /*:Context*/, kind /*:string*/, value /*:any*/) /*:void*/ {
        if(kind === 'next') {
            context.sent = value;
        } else if(kind === 'throw') {
            if(!context.dispatch(value))
                throw value;
        } else {
            context.prev = context.next;
            context.abrupt('return', value);
        }
    }

    /*
     * CompiledCoroutine
     * A compiled coroutine body as the drivers below see it (the interpreter's is
     * MachineCoroutine): resume(kind, value) runs it to its next suspension and
     * reports { kind: 'yield' | 'await' | 'delegate' | 'return', value }, or
     * throws what escaped it. A null kind starts it.
     */
    function CompiledCoroutine(step /*:function*/, entries /*:Array*/, self /*:any*/) {
        this.context = new Context(entries);
        this.step    = step;
        this.self    = self;
    }

    CompiledCoroutine.prototype.resume = function(kind /*:?string*/, value /*:any*/) /*:object*/ {
        if(kind != null)
            resumeWith(this.context, kind, value);

        return runStep(this.context, this.step, this.self);
    };

    var arityFactories = [];

    /*
     * makeArity
     * A function with `length` set to `count` that forwards to `impl`
     * (JScript cannot change a function's length after it is created). One
     * factory per length is made on first use.
     */
    function makeArity(count /*:number*/, impl /*:function*/) /*:function*/ {
        var names;

        if(arityFactories[count] == null) {
            names = [];

            for(var index = 0; index < count; ++index)
                names.push('a' + index);

            arityFactories[count] = new NativeFunction('impl', 'return function(' + names.join(', ') + ') { return impl.apply(this, arguments); };');
        }

        return arityFactories[count](impl);
    }

    // %GeneratorPrototype% (§27.5.1) inherits Symbol.iterator and the iterator
    // helpers from %Iterator.prototype%.
    var GeneratorPrototype = runtime.withPrototype({}, IteratorPrototype);

    install(GeneratorPrototype, SymbolToStringTag.key, 'Generator');

    /*
     * generatorResume
     * GeneratorResume / GeneratorResumeAbrupt (§27.5.3.3, §27.5.3.4), including
     * yield* delegation (§15.5.5 step 7).
     */
    function generatorResume(generator /*:object*/, kind /*:string*/, value /*:any*/) /*:object*/ {
        var state = generator['\x01bl\x01gen']
            , outcome, delegate, result;

        if(state.running)
            throw new TypeError("Generator is already running");

        if(state.finished) {
            if(kind === 'throw')
                throw value;

            return { value: kind === 'return' ? value : void null, done: true };
        }

        if(!state.started && kind !== 'next') {
            state.finished = true;

            if(kind === 'throw')
                throw value;

            return { value: value, done: true };
        }

        state.running = true;

        try {
            // A delegation in progress forwards the request to the inner iterator.
            delegating: while(state.delegate != null) {
                delegate = state.delegate;

                if(kind === 'next') {
                    result = delegate.next.call(delegate.iterator, value);
                } else if(kind === 'throw') {
                    var thrower = layerGet(delegate.iterator, 'throw');

                    if(thrower == null) {
                        state.delegate = null;
                        new IteratorRecord(delegate.iterator, null).close();

                        throw new TypeError("The iterator does not provide a 'throw' method");
                    }

                    result = thrower.call(delegate.iterator, value);
                } else {
                    var returner = layerGet(delegate.iterator, 'return');

                    if(returner == null) {
                        state.delegate = null;

                        break delegating;
                    }

                    result = returner.call(delegate.iterator, value);
                }

                if(!(result instanceof Object))
                    throw new TypeError("Iterator result is not an object");

                if(!layerGet(result, 'done')) {
                    state.running = false;

                    return result;
                }

                state.delegate = null;
                value = layerGet(result, 'value');

                if(kind === 'return')
                    break delegating;

                kind = 'next';
            }

            outcome = state.coroutine.resume(state.started ? kind : null, value);
            state.started = true;

            // A compiled yield* hands the generator to the inner iterator.
            while(outcome.kind === 'delegate') {
                var record = runtime.iterator(outcome.value);

                state.delegate = { iterator: record.iterator, next: record.next };
                result = record.next.call(record.iterator, void null);

                if(!(result instanceof Object))
                    throw new TypeError("Iterator result is not an object");

                if(!layerGet(result, 'done')) {
                    state.running = false;

                    return result;
                }

                state.delegate = null;
                outcome = state.coroutine.resume('next', layerGet(result, 'value'));
            }
        } catch(error) {
            state.running  = false;
            state.finished = true;

            throw error;
        }

        state.running = false;

        if(outcome.kind === 'return') {
            state.finished = true;

            return { value: outcome.value, done: true };
        }

        // An interpreted yield* passes the inner iterator's result on as it is.
        if(outcome.raw)
            return outcome.value;

        return { value: outcome.value, done: false };
    }

    /*
     * newGenerator
     * A suspended generator object (§27.5.3.1 GeneratorStart) over a coroutine.
     */
    function newGenerator(prototype /*:object*/, coroutine /*:object*/) /*:object*/ {
        var generator = runtime.withPrototype({}, prototype);

        generator['\x01bl\x01gen'] = { coroutine: coroutine, started: false, running: false, finished: false, delegate: null };
        hide(generator, '\x01bl\x01gen');

        return generator;
    }

    install(GeneratorPrototype, 'next', function(value) { return generatorResume(checkGenerator(this), 'next', value); });
    install(GeneratorPrototype, 'throw', function(error) { return generatorResume(checkGenerator(this), 'throw', error); });
    install(GeneratorPrototype, 'return', function(value) { return generatorResume(checkGenerator(this), 'return', value); });

    /*
     * checkGenerator
     * The receiver of a generator method must be a generator.
     */
    function checkGenerator(object /*:any*/) /*:object*/ {
        if(!(object instanceof Object) || !own(object, '\x01bl\x01gen'))
            throw new TypeError("next method called on an incompatible receiver");

        return object;
    }

    /*
     * runtime.generator
     * R-GEN-4: a generator function. Calling it runs the parameter prologue
     * (outer) and returns a suspended generator object (§27.5.3.1).
     */
    runtime.generator = function(outer /*:function*/, count /*:number*/) /*:function*/ {
        var prototype = runtime.withPrototype({}, GeneratorPrototype)
            , fn;

        fn = makeArity(count, function() {
            var parts = outer.apply(this, arguments);

            return newGenerator(layerGet(fn, 'prototype') instanceof Object ? fn.prototype : prototype, new CompiledCoroutine(parts[0], parts[1], this));
        });

        fn.prototype = prototype;
        fn[NOT_CONSTRUCTOR] = true;
        runtime.named(fn, '', null);

        return fn;
    };

    /*
     * runtime.async
     * R-ASYNC-1: an async function (§27.7.5.1 AsyncFunctionStart). Each await
     * resumes from a promise job: Await(v) is PromiseResolve then PerformPromiseThen
     * (§27.7.5.3), so the number of job ticks matches the spec.
     */
    runtime.async = function(outer /*:function*/, count /*:number*/) /*:function*/ {
        var fn = makeArity(count, function() {
            var parts, failed;

            try {
                parts = outer.apply(this, arguments);
            } catch(error) {
                failed = newCapability();
                failed.reject(error);

                return failed.promise;
            }

            return asyncRun(new CompiledCoroutine(parts[0], parts[1], this), null);
        });

        fn[NOT_CONSTRUCTOR] = true;
        runtime.named(fn, '', null);

        return fn;
    };

    /*
     * asyncRun
     * Drives an async body (§27.7.5.1 AsyncFunctionStart) and returns its
     * promise: it runs until an await, which resumes it from a promise job, and
     * its completion settles the promise. `first` is an outcome the body already
     * reached (a module suspended at its top level).
     */
    function asyncRun(coroutine /*:object*/, first /*:?object*/) /*:object*/ {
        var capability = newCapability();

        /*
         * advance / reached
         * Resumes the body; acts on where it stopped.
         */
        function advance(kind /*:?string*/, value /*:any*/) /*:void*/ {
            var outcome;

            try {
                outcome = coroutine.resume(kind, value);
            } catch(error) {
                capability.reject(error);

                return;
            }

            reached(outcome);
        }

        function reached(outcome /*:object*/) /*:void*/ {
            if(outcome.kind === 'return') {
                capability.resolve(outcome.value);

                return;
            }

            performThen(promiseResolve(outcome.value), function(result) {
                advance('next', result);
            }, function(reason) {
                advance('throw', reason);
            }, null);
        }

        if(first != null)
            reached(first);
        else
            advance(null, null);

        return capability.promise;
    }

    // %AsyncIteratorPrototype% (§27.1.5) and %AsyncGeneratorPrototype% (§27.6.1),
    // which inherits it.
    var AsyncIteratorPrototype = {};

    install(AsyncIteratorPrototype, SymbolAsyncIterator.key, function() {
        return this;
    });

    var AsyncGeneratorPrototype = runtime.withPrototype({}, AsyncIteratorPrototype);

    install(AsyncGeneratorPrototype, SymbolToStringTag.key, 'AsyncGenerator');

    /*
     * newAsyncGenerator
     * A suspended async generator object (§27.6.3.1 AsyncGeneratorStart).
     */
    function newAsyncGenerator(prototype /*:object*/, coroutine /*:object*/) /*:object*/ {
        var object = runtime.withPrototype({}, prototype);

        object['\x01bl\x01agen'] = { coroutine: coroutine, queue: [], busy: false, started: false, finished: false, delegate: null };
        hide(object, '\x01bl\x01agen');

        return object;
    }

    /*
     * runtime.asyncGenerator
     * R-ASYNC-2: an async generator (§27.6). Requests queue up; each runs the body
     * to its next yield, awaiting where it awaits, and settles that request's
     * promise with { value, done }. A yielded value is awaited first (§27.6.3.8).
     */
    runtime.asyncGenerator = function(outer /*:function*/, count /*:number*/) /*:function*/ {
        var prototype = runtime.withPrototype({}, AsyncGeneratorPrototype)
            , fn;

        fn = makeArity(count, function() {
            var parts = outer.apply(this, arguments);

            return newAsyncGenerator(prototype, new CompiledCoroutine(parts[0], parts[1], this));
        });

        fn.prototype = prototype;
        fn[NOT_CONSTRUCTOR] = true;
        runtime.named(fn, '', null);

        return fn;
    };

    /*
     * asyncGeneratorRequest
     * AsyncGeneratorEnqueue (§27.6.3.2): queue a request; start it if idle.
     */
    function asyncGeneratorRequest(object /*:any*/, kind /*:string*/, value /*:any*/) /*:object*/ {
        var capability = newCapability()
            , state;

        if(!(object instanceof Object) || !own(object, '\x01bl\x01agen')) {
            capability.reject(new TypeError("Not an async generator"));

            return capability.promise;
        }

        state = object['\x01bl\x01agen'];
        state.queue.push({ kind: kind, value: value, capability: capability });

        if(!state.busy)
            asyncGeneratorDrain(state);

        return capability.promise;
    }

    /*
     * asyncGeneratorDrain
     * Runs queued requests one at a time.
     */
    function asyncGeneratorDrain(state /*:object*/) /*:void*/ {
        var request, outcome;

        if(state.busy || !state.queue.length)
            return;

        request = state.queue[0];

        if(state.finished || (!state.started && request.kind !== 'next')) {
            state.finished = true;
            state.queue.shift();

            if(request.kind === 'throw') {
                request.capability.reject(request.value);
            } else if(request.kind === 'return') {
                state.busy = true;
                performThen(promiseResolve(request.value), function(value) {
                    state.busy = false;
                    request.capability.resolve({ value: value, done: true });
                    asyncGeneratorDrain(state);
                }, function(reason) {
                    state.busy = false;
                    request.capability.reject(reason);
                    asyncGeneratorDrain(state);
                }, null);

                return;
            } else {
                request.capability.resolve({ value: void null, done: true });
            }

            asyncGeneratorDrain(state);

            return;
        }

        state.busy = true;

        /*
         * advance
         * Runs the body until it yields (settling the request) or ends.
         */
        function advance(kind /*:?string*/, value /*:any*/) /*:void*/ {
            try {
                outcome = state.coroutine.resume(kind, value);
            } catch(error) {
                finish(false, error);

                return;
            }

            if(outcome.kind === 'await') {
                performThen(promiseResolve(outcome.value), function(result) {
                    advance('next', result);
                }, function(reason) {
                    advance('throw', reason);
                }, null);

                return;
            }

            // A raw outcome (the interpreter's) was awaited in the body already
            // (§14.10.1 step 3), or is a yield* value passed on unawaited (§15.5.5).
            if(outcome.kind === 'return') {
                if(outcome.raw) {
                    finish(true, { value: outcome.value, done: true });

                    return;
                }

                performThen(promiseResolve(outcome.value), function(result) {
                    finish(true, { value: result, done: true });
                }, function(reason) {
                    finish(false, reason);
                }, null);

                return;
            }

            if(outcome.raw) {
                state.busy = false;
                state.queue.shift().capability.resolve({ value: outcome.value, done: false });
                asyncGeneratorDrain(state);

                return;
            }

            // A compiled yield*: the inner async iterator takes the requests.
            if(outcome.kind === 'delegate') {
                try {
                    state.delegate = runtime.asyncIterator(outcome.value);
                } catch(error) {
                    advance('throw', error);

                    return;
                }

                forward('next', void null);

                return;
            }

            // A yield: await the value, then settle this request.
            performThen(promiseResolve(outcome.value), function(result) {
                state.busy = false;
                state.queue.shift().capability.resolve({ value: result, done: false });
                asyncGeneratorDrain(state);
            }, function(reason) {
                advance('throw', reason);
            }, null);
        }

        /*
         * forward
         * yield* in an async generator (§15.5.5 step 7): a request goes to the
         * inner iterator; its awaited result settles the request unawaited, until
         * it is done and the body resumes with its value. Without a throw()
         * method the iterator is closed and the body gets a TypeError; without
         * return(), the generator returns.
         */
        function forward(kind /*:string*/, value /*:any*/) /*:void*/ {
            var delegate = state.delegate
                , method, result;

            try {
                if(kind === 'next') {
                    result = delegate.next.call(delegate.iterator, value);
                } else {
                    method = layerGet(delegate.iterator, kind);

                    if(method == null) {
                        state.delegate = null;

                        if(kind === 'return') {
                            advance('return', value);

                            return;
                        }

                        method = layerGet(delegate.iterator, 'return');

                        if(method != null)
                            method.call(delegate.iterator);

                        advance('throw', new TypeError("The iterator does not provide a 'throw' method"));

                        return;
                    }

                    result = method.call(delegate.iterator, value);
                }
            } catch(error) {
                state.delegate = null;
                advance('throw', error);

                return;
            }

            performThen(promiseResolve(result), function(inner) {
                if(!(inner instanceof Object)) {
                    state.delegate = null;
                    advance('throw', new TypeError("Iterator result is not an object"));

                    return;
                }

                if(layerGet(inner, 'done')) {
                    state.delegate = null;
                    advance(kind === 'return' ? 'return' : 'next', layerGet(inner, 'value'));

                    return;
                }

                state.busy = false;
                state.queue.shift().capability.resolve({ value: layerGet(inner, 'value'), done: false });
                asyncGeneratorDrain(state);
            }, function(reason) {
                state.delegate = null;
                advance('throw', reason);
            }, null);
        }

        /*
         * finish
         * The body completed: settle the request and refuse later ones.
         */
        function finish(fulfilled /*:boolean*/, value /*:any*/) /*:void*/ {
            state.finished = true;
            state.busy = false;

            var current = state.queue.shift();

            if(fulfilled)
                current.capability.resolve(value);
            else
                current.capability.reject(value);

            asyncGeneratorDrain(state);
        }

        if(!state.started) {
            state.started = true;
            advance(null, null);
        } else if(state.delegate != null) {
            forward(request.kind, request.value);
        } else {
            advance(request.kind, request.value);
        }
    }

    install(AsyncGeneratorPrototype, 'next', function(value) { return asyncGeneratorRequest(this, 'next', value); });
    install(AsyncGeneratorPrototype, 'throw', function(error) { return asyncGeneratorRequest(this, 'throw', error); });
    install(AsyncGeneratorPrototype, 'return', function(value) { return asyncGeneratorRequest(this, 'return', value); });

    /*
     * runtime.asyncIterator
     * GetIterator(value, async) (§7.4.3): an async iterator, or a sync one wrapped
     * so each result's value is awaited (CreateAsyncFromSyncIterator, §27.1.6.1).
     */
    runtime.asyncIterator = function(value /*:any*/) /*:object*/ {
        var method = value == null ? null : layerGet(value, SymbolAsyncIterator.key)
            , record;

        if(method != null) {
            var iterator = method.call(value);

            return { iterator: iterator, next: layerGet(iterator, 'next'), done: false };
        }

        record = runtime.iterator(value);

        var wrapper = {
            next: function(argument) {
                var result = record.next.call(record.iterator, argument);

                return promiseResolve(layerGet(result, 'value')).then(function(resolved) {
                    return { value: resolved, done: !!layerGet(result, 'done') };
                });
            }
            , 'return': function() {
                record.close();

                return promiseResolve({ value: void null, done: true });
            }
        };

        return { iterator: wrapper, next: wrapper.next, done: false };
    };

    /*
     * runtime.asyncNext / asyncDone / asyncClose
     * The steps of for-await (§14.7.5.7): call next(), check the awaited result is
     * an object and whether it is done; close with return() on an early exit.
     */
    runtime.asyncNext = function(record /*:object*/) /*:any*/ {
        return record.next.call(record.iterator);
    };

    runtime.asyncDone = function(record /*:object*/, result /*:any*/) /*:boolean*/ {
        if(!(result instanceof Object))
            throw new TypeError("Iterator result is not an object");

        record.done = !!layerGet(result, 'done');
        record.value = record.done ? void null : layerGet(result, 'value');

        return record.done;
    };

    runtime.asyncClose = function(record /*:object*/) /*:any*/ {
        var closer;

        if(record.done)
            return void null;

        record.done = true;
        closer = layerGet(record.iterator, 'return');

        return closer == null ? void null : closer.call(record.iterator);
    };

    // ================================================================
    // 10. Orchestration
    // ================================================================

    /*
     * readOptions
     * Validates the caller's options: { use: [names], ban: [names], path }. The
     * old option names are a TypeError naming the new form (CONTRACT.md §4).
     * `path` is where the source was read from: baseline.eval resolves a module's
     * relative imports, and import.meta.url, from it.
     */
    function readOptions(options /*:any*/) /*:object*/ {
        var out    = { use: {}, ban: {}, path: null }
            , legacy = {
                treat_nan_as_undefined: "use: ['nan-nullish']"
                , allow_proposals: "use / ban: ['proposals']"
                , include_headers_and_footers: "ban: ['headers']"
                , explicitly_assign_top_scope_to_global: "use: ['global-scope']"
                , automatically_dispose_using: "nothing (using always disposes at block exit)"
            };

        if(options == null)
            return out;

        if(typeof options !== 'object')
            throw new TypeError("baseline options must be an object");

        for(var key in options) {
            if(!own(options, key))
                continue;

            if(own(legacy, key))
                throw new TypeError("The '" + key + "' option was replaced by " + legacy[key] + " (CONTRACT.md §4)");

            if(key === 'path') {
                if(typeof options.path !== 'string')
                    throw new TypeError("The 'path' option must be a string");

                out.path = options.path;

                continue;
            }

            if(key !== 'use' && key !== 'ban')
                throw new TypeError("Unknown baseline option '" + key + "'");

            if(!isArray(options[key]))
                throw new TypeError("The '" + key + "' option must be an array of flag names");

            for(var index = 0; index < options[key].length; ++index) {
                var name = options[key][index];

                if(typeof name !== 'string' || !own(FLAG_WORDS, name))
                    throw new TypeError("Unknown flag '" + name + "' in the '" + key + "' option");

                if(FLAG_WORDS[name] !== 'both' && FLAG_WORDS[name] !== key)
                    throw new TypeError("'" + name + "' cannot be passed in '" + key + "'; use '" + FLAG_WORDS[name] + "'");

                out[key][name] = true;
            }
        }

        for(var flag in out.use)
            if(own(out.use, flag) && own(out.ban, flag))
                throw new TypeError("Flag '" + flag + "' is both used and banned");

        return out;
    }

    /*
     * hashText
     * A 53-bit cyrb53 hash of the output, written into the header so a second
     * pass over compiled code is skipped. (cyrb53 by bryc, public domain.)
     */
    function hashText(text /*:string*/) /*:string*/ {
        var h1 = 0xDEADBEEF
            , h2 = 0x41C6CE57;

        for(var index = 0, code; index < text.length; ++index) {
            code = text.charCodeAt(index);
            h1 = multiply32(h1 ^ code, 2654435761);
            h2 = multiply32(h2 ^ code, 1597334677);
        }

        h1 = multiply32(h1 ^ (h1 >>> 16), 2246822507) ^ multiply32(h2 ^ (h2 >>> 13), 3266489909);
        h2 = multiply32(h2 ^ (h2 >>> 16), 2246822507) ^ multiply32(h1 ^ (h1 >>> 13), 3266489909);

        return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
    }

    /*
     * multiply32
     * 32-bit integer multiplication (Math.imul, absent in ES3).
     */
    function multiply32(a /*:number*/, b /*:number*/) /*:number*/ {
        var aHigh = (a >>> 16) & 0xFFFF
            , aLow  = a & 0xFFFF
            , bHigh = (b >>> 16) & 0xFFFF
            , bLow  = b & 0xFFFF;

        return ((aLow * bLow) + (((aHigh * bLow + aLow * bHigh) << 16) >>> 0)) | 0;
    }

    var HEADER = /^\/\* @baseline ([0-9a-f]+) \| \d+ms \| \d+st \*\/ /;

    /*
     * result
     * The String object baseline() returns, carrying its metadata (INVENTORY.md,
     * Public API).
     */
    function result(output /*:string*/, metadata /*:object*/) /*:String*/ {
        var value = new String(output);

        for(var key in metadata)
            if(own(metadata, key))
                value[key] = metadata[key];

        value.output = output;

        return value;
    }

    /*
     * baseline
     * Compiles ESX source to ES3 (CONTRACT.md §2, G1 and G2).
     *
     * Input:  source  — the program text
     *         options — { use: [flag names], ban: [flag names] } (optional)
     * Output: a String holding the ES3 program, with .output and metadata
     */
    var baseline = function(source /*:string*/, options /*:?object*/) /*:String*/ {
        var started = new Date
            , flags, program, analysis, lowered, output, header, match, useFlags;

        if(typeof source !== 'string' && !(source instanceof String))
            throw new TypeError("baseline() expects the program text as a string");

        source = String(source);
        flags  = readOptions(options);
        match  = HEADER.exec(source);

        // Already compiled: the header's hash matches the code after it.
        if(match != null && hashText(source.slice(match[0].length)) === match[1])
            return result(source, { input: source, precompiled: true, startedTransform: started, stoppedTransform: new Date, transformingTook: 0 });

        program  = parse(source, { module: !!flags.use.module, use: flags.use, ban: flags.ban });
        useFlags = mergeFlags(flags, program.flags);
        analysis = analyze(program, source);
        checkFlags(useFlags, program);

        if(useFlags.use.es3) {
            output = source;
        } else {
            lowered = lowerProgram(program, analysis, source, useFlags);
            output  = printProgram(lowered, source);

            if(!useFlags.ban.headers)
                output = output + '\n;' + lowered.prefix + '.drain();';

            // A module's declarations are its own (§16.2.1.6.4), not globals: its
            // code runs inside a function, opened on line 1 so lines still match.
            if(program.sourceType === 'module')
                output = '(function() { ' + output + '\n})();';
        }

        if(!useFlags.ban.headers) {
            header = ['/* @baseline ', hashText(output), ' | ', (new Date - started), 'ms | ', program.body.length, 'st */ '].join('');
            output = header + output;
        }

        return result(output, {
            input: source
            , precompiled: false
            , abstractSyntaxTree: program
            , transformedSyntaxTree: lowered
            , features: program.features
            , flags: useFlags
            , startedTransform: started
            , stoppedTransform: new Date
            , transformingTook: new Date - started
        });
    };

    /*
     * lowerProgram
     * The compiling half of baseline(): the feature check, then the lowering
     * passes (section 6), giving the ES3 tree the printer writes.
     */
    function lowerProgram(program /*:object*/, analysis /*:object*/, source /*:string*/, useFlags /*:object*/) /*:object*/ {
        checkSupported(program.body, source, true, false);

        return lowerCoroutines(new Lowerer(analysis, source, useFlags).lowerProgram(), source);
    }

    /*
     * dynamicSource
     * The source text CreateDynamicFunction (§20.2.1.1.1 steps 6-24) builds from
     * Function's arguments: each parameter argument through ToString, joined by
     * commas, then the body between line feeds. The result is parsed once, as an
     * anonymous function expression in Script code. Parsing the parameters and
     * the body apart (steps 17-21) is checked by where their parts lie: the
     * body's `{` must be the one placed after the parameters, and the function
     * must end with the `}` placed after the body, so neither part can close the
     * other early or run on into it. Returns { source, program, analysis }.
     */
    function dynamicSource(args /*:object*/) /*:object*/ {
        var parameters = []
            , body       = ''
            , source, open, program, expression;

        for(var index = 0; index + 1 < args.length; ++index)
            parameters.push(runtime.toString(args[index]));

        if(args.length)
            body = runtime.toString(args[args.length - 1]);

        parameters = parameters.join(',');
        source     = '(function(' + parameters + '\n) {\n' + body + '\n})';
        open       = '(function('.length + parameters.length + '\n) '.length;
        program    = new Parser(source, { module: false, use: {}, ban: {} }).parseProgram();
        expression = program.body.length === 1 && program.body[0].type === 'ExpressionStatement' ? program.body[0].expression : null;

        if(expression == null || expression.type !== 'FunctionExpression' || expression.start !== 1 || expression.end !== source.length - 1 || expression.body.start !== open)
            throw inputError(SyntaxError, "Function's parameters and body must each be valid on their own", source, 0, 1, 0);

        return { source: source, program: program, analysis: analyze(program, source) };
    }

    /*
     * FunctionFunction
     * The global Function (§20.2.1.1), which compiles its source: the function
     * closes over the global scope and is named "anonymous" (steps 26-29).
     * The compiled program's last statement, the function expression, becomes
     * a `return`, and the program the body of a native function, which runs in
     * the global scope; JScript's eval cannot give the value back, since it
     * completes a parenthesized function expression with undefined. That
     * native factory is kept by source text, so each text is compiled once.
     * baseline.eval's interpreter makes an interpreted function instead
     * (Interpreter.prototype.call). An input error in the text is thrown when
     * Function is called (CONTRACT.md §3).
     */
    var dynamicCache  = {}
        , dynamicCount  = 0
        , DYNAMIC_LIMIT = 256;

    var FunctionFunction = function(body /*:string*/) /*:function*/ {
        var parts = dynamicSource(arguments)
            , key   = '$' + parts.source
            , lowered, last;

        if(!own(dynamicCache, key)) {
            lowered = lowerProgram(parts.program, parts.analysis, parts.source, { use: {}, ban: { headers: true } });
            last    = lowered.body[lowered.body.length - 1];

            if(last == null || last.type !== 'ExpressionStatement')
                throw internalError("a dynamic function's program does not end with its function expression");

            lowered.body[lowered.body.length - 1] = esReturn(last.expression);

            if(++dynamicCount > DYNAMIC_LIMIT) {
                dynamicCache = {};
                dynamicCount = 1;
            }

            dynamicCache[key] = new NativeFunction(printProgram(lowered, parts.source));
        }

        return runtime.named(dynamicCache[key](), 'anonymous', null);
    };

    runtime.named(FunctionFunction, 'Function', null);
    FunctionFunction.prototype = NativeFunction.prototype;
    install(NativeFunction.prototype, 'constructor', FunctionFunction);
    install(global, 'Function', FunctionFunction);

    /*
     * Interpreter.prototype.dynamicFunction
     * Function(…) called from interpreted code: the checked source is run as
     * indirect eval code, whose function expression closes over the global
     * environment as CreateDynamicFunction's does.
     */
    Interpreter.prototype.dynamicFunction = function(args /*:Array*/) /*:function*/ {
        return runtime.named(this.indirectEval(dynamicSource(args).source), 'anonymous', null);
    };

    /*
     * checkFlags
     * Flags that cannot hold together for this program are refused, rather
     * than silently ignored (CONTRACT.md §4): "use global-scope" is about a
     * Script's declarations, which a Module does not make global, and needs
     * compiled output, which a "use es3" file does not get.
     */
    function checkFlags(flags /*:object*/, program /*:object*/) /*:void*/ {
        if(flags.use['global-scope'] && program.sourceType === 'module')
            throw inputError(SyntaxError, "\"use global-scope\" applies to Scripts; a Module's declarations are its own", null, null, null, null);

        if(flags.use['global-scope'] && flags.use.es3)
            throw inputError(SyntaxError, "\"use global-scope\" and \"use es3\" contradict each other: an ES3 file is passed through unchanged", null, null, null, null);
    }

    /*
     * mergeFlags
     * The flags in force: the caller's options and the file's own directives.
     */
    function mergeFlags(options /*:object*/, directives /*:object*/) /*:object*/ {
        var flags = { use: {}, ban: {} };

        for(var word in flags) {
            for(var key in options[word])
                if(own(options[word], key))
                    flags[word][key] = true;

            for(key in directives[word])
                if(own(directives[word], key))
                    flags[word][key] = true;
        }

        return flags;
    }

    // Nodes that start a new function body, for checkSupported's top-level test.
    var FUNCTION_NODES = wordSet('FunctionDeclaration FunctionExpression ArrowFunctionExpression ObjectMethod ClassMethod ClassPrivateMethod ClassProperty ClassPrivateProperty StaticBlock');

    /*
     * checkSupported
     * The feature check (CONTRACT.md §5), run before anything is lowered or
     * evaluated: each construct the target cannot express raises
     * UnsupportedError at its position. Regular expressions JScript cannot run
     * are refused for both engines; `with`, direct eval and top-level await only
     * when `compiling`, since baseline.eval runs them. `nested` is true inside a
     * function body.
     */
    function checkSupported(node /*:any*/, source /*:string*/, compiling /*:boolean*/, nested /*:boolean*/) /*:void*/ {
        var fields, problem = null;

        if(node == null || typeof node !== 'object')
            return;

        if(isArray(node)) {
            for(var index = 0; index < node.length; ++index)
                checkSupported(node[index], source, compiling, nested);

            return;
        }

        if(node.type === 'RegExpLiteral')
            checkRegexLiteral(node, source);

        if(compiling && node.type === 'WithStatement')
            problem = "'with' is not supported: name lookup through it would bypass the property layer (CONTRACT.md §5)";
        else if(compiling && node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'eval' && node.callee.binding == null)
            problem = "Direct eval is not supported in compiled code (CONTRACT.md §5); use (0, eval)(…), new Function, or baseline.eval";
        else if(compiling && !nested && (node.type === 'AwaitExpression' || (node.type === 'ForOfStatement' && node['await']) || (node.type === 'VariableDeclaration' && node.kind === 'await using')))
            problem = "Top-level await is not supported in compiled code (CONTRACT.md §5); baseline.eval runs it";

        if(problem != null)
            throw inputError(UnsupportedError, problem, source, node.start, node.line, node.column);

        fields = CHILDREN[node.type] || [];
        nested = nested || own(FUNCTION_NODES, node.type);

        for(index = 0; index < fields.length; ++index)
            checkSupported(node[fields[index]], source, compiling, nested);
    }

    /*
     * baseline.eval
     * Runs ESX source directly, without compiling it (CONTRACT.md §2, T1): parsed
     * and analyzed as baseline() does, then interpreted (section 8). "ban eval"
     * (in the file or the options) refuses with a TypeError; "use es3" runs the
     * checked ES3 source natively. Returns the program's completion value, as
     * eval does — or, for a module that awaits at its top level, a promise.
     *
     * Input:  source  — the program text
     *         options — { use: [flag names], ban: [flag names] } (optional)
     */
    baseline.eval = function(source /*:string*/, options /*:?object*/) /*:any*/ {
        var flags, program, useFlags, record, interpreter, outcome;

        if(typeof source !== 'string' && !(source instanceof String))
            throw new TypeError("baseline.eval() expects the program text as a string");

        source   = String(source);
        flags    = readOptions(options);
        program  = parse(source, { module: !!flags.use.module, use: flags.use, ban: flags.ban });
        useFlags = mergeFlags(flags, program.flags);

        if(useFlags.ban['eval'])
            throw new TypeError("This program bans eval (\"ban eval\"); compile it with baseline() instead");

        analyze(program, source);
        checkFlags(useFlags, program);

        if(useFlags.use.es3)
            return runtime.globalEval(source);

        checkSupported(program.body, source, false, false);

        // A module read from a file joins the registry, so a cycle back to it
        // finds this evaluation.
        if(program.sourceType === 'module') {
            record = { path: flags.path || '', exports: runtime.withPrototype({}, null) };
            record.exports[SymbolToStringTag.key] = 'Module';
            hide(record.exports, SymbolToStringTag.key);

            if(flags.path != null)
                modules['$' + flags.path] = record;
        }

        interpreter = new Interpreter(program, source, useFlags, record);
        outcome     = interpreter.runProgram();

        if(!(outcome instanceof Completion))
            return asyncRun(new MachineCoroutine(interpreter.machine), { kind: outcome.suspend, value: outcome.value });

        if(outcome.type === 'throw')
            throw outcome.value;

        return outcome.value === EMPTY ? void null : outcome.value;
    };

    // ---- The state-machine pass (R-GEN-…) ----
    // Turns each generator and async function of the lowered tree into an outer
    // function (its parameters and variables) that returns a step function: a
    // `switch` over resumption points inside a loop. The runtime's Context
    // (section 9) drives it, as regenerator does; locations are numbered in the
    // order they are marked, so a try statement's region is a range of numbers.

    /*
     * Loc
     * A resumption point, numbered when it is marked.
     */
    function Loc() {
        this.value = -1;
    }

    /*
     * Emitter
     * Builds one step function. `ctx` names the runtime context parameter.
     */
    function Emitter(prefix /*:string*/, ctx /*:string*/, temps /*:Array*/) {
        this.prefix   = prefix;
        this.ctx      = ctx;
        this.temps    = temps;
        this.cases    = [];
        this.current  = [];
        this.marked   = [];
        this.entries  = [];
        this.targets  = [];
        this.counter  = 0;
        this.cases.push({ loc: { value: 0 }, body: this.current });
    }

    Emitter.prototype.loc = function() /*:Loc*/ {
        return new Loc();
    };

    Emitter.prototype.temp = function() /*:string*/ {
        var name = this.prefix + 'g' + (++this.counter) + '_' + this.temps.length;

        this.temps.push(name);

        return name;
    };

    /*
     * Emitter.prototype.mark
     * Ends the current case and starts the one `loc` names.
     */
    Emitter.prototype.mark = function(loc /*:Loc*/) /*:Loc*/ {
        loc.value    = this.cases.length;
        this.current = [];
        this.cases.push({ loc: loc, body: this.current });

        return loc;
    };

    Emitter.prototype.emit = function(statement /*:object*/) /*:void*/ {
        this.current.push(statement);
    };

    Emitter.prototype.ctxMember = function(name /*:string*/) /*:object*/ {
        return esMember(esId(this.ctx), name);
    };

    /*
     * Emitter.prototype.locValue
     * A location as an expression, resolved when the step function is printed.
     */
    Emitter.prototype.locValue = function(loc /*:Loc*/) /*:object*/ {
        return { type: 'LocLiteral', loc: loc };
    };

    /*
     * Emitter.prototype.jump
     * Continues at `loc` (an internal jump that never leaves a try region).
     */
    Emitter.prototype.jump = function(loc /*:Loc*/) /*:void*/ {
        this.emit(esStatement(esAssign(this.ctxMember('next'), this.locValue(loc))));
        this.emit({ type: 'ContinueStatement', label: esId(this.prefix + 'machine') });
    };

    /*
     * Emitter.prototype.jumpUnless
     * Continues at `loc` when `test` is false.
     */
    Emitter.prototype.jumpUnless = function(test /*:object*/, loc /*:Loc*/) /*:void*/ {
        this.emit(esIf(esUnary('!', test), esBlock([
            esStatement(esAssign(this.ctxMember('next'), this.locValue(loc)))
            , { type: 'ContinueStatement', label: esId(this.prefix + 'machine') }
        ])));
    };

    /*
     * containsYield
     * Whether a lowered node contains a yield or await outside nested functions.
     */
    function containsYield(node /*:any*/) /*:boolean*/ {
        var fields, child;

        if(node == null || typeof node !== 'object')
            return false;

        if(isArray(node)) {
            for(var index = 0; index < node.length; ++index)
                if(containsYield(node[index]))
                    return true;

            return false;
        }

        if(node.type === 'YieldExpression' || node.type === 'AwaitExpression')
            return true;

        if(node.type === 'FunctionExpression' || node.type === 'FunctionDeclaration')
            return false;

        for(var key in node) {
            if(!own(node, key) || key === 'loc' || key === 'scope')
                continue;

            child = node[key];

            if(child != null && typeof child === 'object' && containsYield(child))
                return true;
        }

        return false;
    }

    /*
     * Emitter.prototype.statement
     * R-GEN-1: one statement. One without a yield is emitted as it is, with its
     * break / continue / return rewritten to complete through the context; one
     * with a yield is broken into resumption points.
     */
    Emitter.prototype.statement = function(node /*:object*/) /*:void*/ {
        var loc, after, test, index;

        if(!containsYield(node)) {
            this.emit(this.rewriteJumps(node, 0));

            return;
        }

        switch(node.type) {
            case 'ExpressionStatement': {
                this.emit(esStatement(this.expression(node.expression, true)))
            } break;

            case 'BlockStatement': {
                for(index = 0; index < node.body.length; ++index)
                    this.statement(node.body[index]);
            } break;

            case 'VariableDeclaration': {
                for(index = 0; index < node.declarations.length; ++index)
                    if(node.declarations[index].init != null)
                        this.emit(esStatement(esAssign(esId(node.declarations[index].id.name), this.expression(node.declarations[index].init, false))));
            } break;

            case 'ReturnStatement': {
                this.emit(esReturn(esCall(this.ctxMember('abrupt'), [esString('return'), node.argument != null ? this.expression(node.argument, false) : esUndefined()])))
            } break;

            case 'ThrowStatement': {
                this.emit(esThrow(this.expression(node.argument, false)))
            } break;

            case 'IfStatement': {
                after = this.loc();
                loc   = node.alternate != null ? this.loc() : after;
                this.jumpUnless(this.expression(node.test, false), loc);
                this.statement(node.consequent);

                if(node.alternate != null) {
                    this.jump(after);
                    this.mark(loc);
                    this.statement(node.alternate);
                }

                this.mark(after);
            } break;

            case 'LabeledStatement': {
                after = this.loc();
                this.targets.push({ label: node.label.name, breakLoc: after, continueLoc: null, labelOnly: true });

                if(node.body.type === 'WhileStatement' || node.body.type === 'DoWhileStatement' || node.body.type === 'ForStatement')
                    this.pendingLabel = node.label.name;

                this.statement(node.body);
                this.targets.pop();
                this.mark(after);
            } break;

            case 'WhileStatement': {
                loc   = this.loc();
                after = this.loc();
                this.mark(loc);
                this.jumpUnless(this.expression(node.test, false), after);
                this.loopBody(node.body, after, loc);
                this.jump(loc);
                this.mark(after);
            } break;

            case 'DoWhileStatement': {
                loc   = this.loc();
                after = this.loc();
                test  = this.loc();
                this.mark(loc);
                this.loopBody(node.body, after, test);
                this.mark(test);
                this.jumpUnless(esUnary('!', this.expression(node.test, false)), loc);
                this.jump(after);
                this.mark(after);
            } break;

            case 'ForStatement': {
                var update = this.loc();

                loc   = this.loc();
                after = this.loc();

                if(node.init != null)
                    this.emit(esStatement(node.init.type === 'VariableDeclaration' ? this.declarationsToAssignments(node.init) : this.expression(node.init, true)));

                this.mark(loc);

                if(node.test != null)
                    this.jumpUnless(this.expression(node.test, false), after);

                this.loopBody(node.body, after, update);
                this.mark(update);

                if(node.update != null)
                    this.emit(esStatement(this.expression(node.update, true)));

                this.jump(loc);
                this.mark(after);
            } break;

            case 'SwitchStatement': {
                this.switchStatement(node)
            } break;

            case 'TryStatement': {
                this.tryStatement(node)
            } break;

            default: {
                throw internalError("the state-machine pass met " + node.type + " with a yield");
            } break;
        } // :switch node.type
    };

    /*
     * Emitter.prototype.declarationsToAssignments
     * A var declaration's initializers as one assignment expression.
     */
    Emitter.prototype.declarationsToAssignments = function(node /*:object*/) /*:object*/ {
        var list = [];

        for(var index = 0; index < node.declarations.length; ++index)
            if(node.declarations[index].init != null)
                list.push(esAssign(esId(node.declarations[index].id.name), this.expression(node.declarations[index].init, false)));

        return list.length ? esSequence(list) : esUndefined();
    };

    /*
     * Emitter.prototype.loopBody
     * A loop body, with break and continue (labeled or not) targeting `breakLoc`
     * and `continueLoc`.
     */
    Emitter.prototype.loopBody = function(body /*:object*/, breakLoc /*:Loc*/, continueLoc /*:Loc*/) /*:void*/ {
        this.targets.push({ label: this.pendingLabel || null, breakLoc: breakLoc, continueLoc: continueLoc, labelOnly: false });
        this.pendingLabel = null;
        this.statement(body);
        this.targets.pop();
    };

    /*
     * Emitter.prototype.switchStatement
     * A switch with a yield: the discriminant is stored, each case test is
     * compared in order, then the case bodies run from the matching one.
     */
    Emitter.prototype.switchStatement = function(node /*:object*/) /*:void*/ {
        var discriminant = this.temp()
            , after        = this.loc()
            , locs         = []
            , fallback     = after
            , index;

        this.emit(esStatement(esAssign(esId(discriminant), this.expression(node.discriminant, false))));

        for(index = 0; index < node.cases.length; ++index) {
            locs.push(this.loc());

            if(node.cases[index].test == null)
                fallback = locs[index];
        }

        for(index = 0; index < node.cases.length; ++index) {
            if(node.cases[index].test == null)
                continue;

            this.emit(esIf(esBinary('===', esId(discriminant), this.expression(node.cases[index].test, false)), esBlock([
                esStatement(esAssign(this.ctxMember('next'), this.locValue(locs[index])))
                , { type: 'ContinueStatement', label: esId(this.prefix + 'machine') }
            ])));
        }

        this.jump(fallback);
        this.targets.push({ label: null, breakLoc: after, continueLoc: null, labelOnly: true, isSwitch: true });

        for(index = 0; index < node.cases.length; ++index) {
            this.mark(locs[index]);

            for(var statement = 0; statement < node.cases[index].consequent.length; ++statement)
                this.statement(node.cases[index].consequent[statement]);
        }

        this.targets.pop();
        this.mark(after);
    };

    /*
     * Emitter.prototype.tryStatement
     * R-GEN-2: a try statement with a yield registers [try, catch, finally, after]
     * locations; the context routes a throw to the catch or the finally, and the
     * finally finishes whatever completion was pending (regenerator's design).
     */
    Emitter.prototype.tryStatement = function(node /*:object*/) /*:void*/ {
        var tryLoc     = this.loc()
            , after      = this.loc()
            , catchLoc   = node.handler != null ? this.loc() : null
            , finallyLoc = node.finalizer != null ? this.loc() : null
            , entry      = { tryLoc: tryLoc, catchLoc: catchLoc, finallyLoc: finallyLoc, afterLoc: after }
            , index;

        this.entries.push(entry);
        this.mark(tryLoc);

        // Control can fall into the try region without re-entering the switch, so
        // `prev` is set here, where a throw must count as inside the region.
        this.emit(esStatement(esAssign(this.ctxMember('prev'), this.locValue(tryLoc))));

        if(node.handler != null)
            this.temps.push(node.handler.param.name);

        for(index = 0; index < node.block.body.length; ++index)
            this.statement(node.block.body[index]);

        if(catchLoc != null) {
            this.jump(finallyLoc != null ? finallyLoc : after);
            this.mark(catchLoc);
            this.emit(esStatement(esAssign(this.ctxMember('prev'), this.locValue(catchLoc))));
            this.emit(esStatement(esAssign(esId(node.handler.param.name), esCall(this.ctxMember('caught'), [this.locValue(tryLoc)]))));

            for(index = 0; index < node.handler.body.body.length; ++index)
                this.statement(node.handler.body.body[index]);
        }

        if(finallyLoc != null) {
            this.mark(finallyLoc);
            this.emit(esStatement(esAssign(this.ctxMember('prev'), this.locValue(finallyLoc))));

            for(index = 0; index < node.finalizer.body.length; ++index)
                this.statement(node.finalizer.body[index]);

            this.emit(esReturn(esCall(this.ctxMember('finish'), [this.locValue(finallyLoc)])));
        }

        this.mark(after);
    };

    /*
     * Emitter.prototype.findTarget
     * The location a break / continue reaches, or null when its target is a
     * statement inside the code being rewritten.
     */
    Emitter.prototype.findTarget = function(node /*:object*/) /*:?Loc*/ {
        var isBreak = node.type === 'BreakStatement';

        for(var index = this.targets.length - 1; index >= 0; --index) {
            var target = this.targets[index];

            if(node.label != null) {
                if(target.label === node.label.name)
                    return isBreak ? target.breakLoc : target.continueLoc;

                continue;
            }

            if(isBreak && (!target.labelOnly || target.isSwitch))
                return target.breakLoc;

            if(!isBreak && !target.labelOnly)
                return target.continueLoc;
        }

        return null;
    };

    /*
     * Emitter.prototype.rewriteJumps
     * A statement emitted as it is: `return` and the break / continue statements
     * that leave it (to a target outside) complete through the context, so
     * finally blocks between run (§14.15.3).
     */
    Emitter.prototype.rewriteJumps = function(node /*:object*/, depth /*:number*/) /*:object*/ {
        var self = this
            , copy, key, loc;

        if(node == null || typeof node !== 'object')
            return node;

        if(isArray(node)) {
            copy = [];

            for(var index = 0; index < node.length; ++index)
                copy.push(this.rewriteJumps(node[index], depth));

            return copy;
        }

        switch(node.type) {
            case 'FunctionExpression':
            case 'FunctionDeclaration': {
                return node
            } break;

            case 'ReturnStatement': {
                return esReturn(esCall(this.ctxMember('abrupt'), [esString('return'), node.argument != null ? node.argument : esUndefined()]))
            } break;

            case 'BreakStatement':
            case 'ContinueStatement': {
                // Jumps to a loop inside the copied statement stay as they are.
                if(node.label == null && depth > 0)
                    return node;

                if(node.label != null && own(this.innerLabels || {}, node.label.name))
                    return node;

                loc = this.findTarget(node);

                if(loc == null)
                    return node;

                return esReturn(esCall(this.ctxMember('abrupt'), [esString(node.type === 'BreakStatement' ? 'break' : 'continue'), this.locValue(loc)]));
            } break;

            case 'WhileStatement':
            case 'DoWhileStatement':
            case 'ForStatement':
            case 'ForInStatement': {
                copy = {};

                for(key in node)
                    if(own(node, key))
                        copy[key] = key === 'body' ? this.rewriteJumps(node[key], depth + 1) : node[key];

                return copy;
            } break;

            case 'SwitchStatement': {
                copy = {};

                for(key in node)
                    if(own(node, key))
                        copy[key] = key === 'cases' ? this.rewriteJumps(node[key], depth + 1) : node[key];

                return copy;
            } break;

            case 'LabeledStatement': {
                this.innerLabels = this.innerLabels || {};
                this.innerLabels[node.label.name] = true;
                copy = { type: 'LabeledStatement', label: node.label, body: this.rewriteJumps(node.body, depth), start: node.start, line: node.line, end: node.end };
                delete this.innerLabels[node.label.name];

                return copy;
            } break;
        } // :switch node.type

        copy = {};

        for(key in node) {
            if(!own(node, key))
                continue;

            copy[key] = (node[key] != null && typeof node[key] === 'object') ? this.rewriteJumps(node[key], depth) : node[key];
        }

        return copy;
    };

    /*
     * Emitter.prototype.expression
     * R-GEN-3: an expression with yields, broken into resumption points. Every
     * operand evaluated before a later yield is stored in a temp first, so the
     * evaluation order is unchanged; &&, ||, ?: and sequences keep their short
     * circuits as control flow. Returns an expression without yields.
     */
    Emitter.prototype.expression = function(node /*:object*/, ignored /*:boolean*/) /*:object*/ {
        var loc, after, temp, result, index, value;

        if(!containsYield(node))
            return node;

        switch(node.type) {
            case 'YieldExpression':
            case 'AwaitExpression': {
                value = node.argument != null ? this.expression(node.argument, false) : esUndefined();
                loc   = this.loc();

                if(node.type === 'AwaitExpression')
                    value = esCall(this.ctxMember('awaiting'), [value]);
                else if(node.delegate)
                    value = esCall(this.ctxMember('delegating'), [value]);

                this.emit(esStatement(esAssign(this.ctxMember('next'), this.locValue(loc))));
                this.emit(esReturn(value));
                this.mark(loc);

                if(ignored)
                    return esUndefined();

                temp = this.temp();
                this.emit(esStatement(esAssign(esId(temp), this.ctxMember('sent'))));

                return esId(temp);
            } break;

            case 'SequenceExpression': {
                for(index = 0; index < node.expressions.length - 1; ++index)
                    this.emit(esStatement(this.expression(node.expressions[index], true)));

                return this.expression(node.expressions[node.expressions.length - 1], ignored);
            } break;

            case 'LogicalExpression': {
                after = this.loc();
                temp  = this.temp();
                this.emit(esStatement(esAssign(esId(temp), this.expression(node.left, false))));

                if(node.operator === '&&')
                    this.jumpUnless(esId(temp), after);
                else
                    this.jumpUnless(esUnary('!', esId(temp)), after);

                this.emit(esStatement(esAssign(esId(temp), this.expression(node.right, false))));
                this.mark(after);

                return esId(temp);
            } break;

            case 'ConditionalExpression': {
                var otherwise = this.loc();

                after = this.loc();
                temp  = this.temp();
                this.jumpUnless(this.expression(node.test, false), otherwise);
                this.emit(esStatement(esAssign(esId(temp), this.expression(node.consequent, false))));
                this.jump(after);
                this.mark(otherwise);
                this.emit(esStatement(esAssign(esId(temp), this.expression(node.alternate, false))));
                this.mark(after);

                return esId(temp);
            } break;

            case 'AssignmentExpression': {
                // The target's parts are evaluated before the value (§13.15.2).
                if(node.left.type === 'MemberExpression') {
                    var object = this.stored(node.left.object, containsYield(node.left.property) || containsYield(node.right));
                    var key    = node.left.computed ? this.stored(node.left.property, containsYield(node.right)) : node.left.property;

                    return esAssign({ type: 'MemberExpression', object: object, property: key, computed: node.left.computed }, this.expression(node.right, false), node.operator);
                }

                return esAssign(node.left, this.expression(node.right, false), node.operator);
            } break;
        } // :switch node.type

        // Any other node: its children in evaluation order, stored while a later
        // child still has a yield.
        return this.children(node);
    };

    /*
     * Emitter.prototype.stored
     * An operand's value, kept in a temp when `keep` (a later operand yields).
     */
    Emitter.prototype.stored = function(node /*:object*/, keep /*:boolean*/) /*:object*/ {
        var value = this.expression(node, false)
            , temp;

        if(!keep || value.type === 'Identifier' && value.name.slice(0, this.prefix.length) === this.prefix || value.type === 'StringLiteral' || value.type === 'NumericLiteral')
            return value;

        temp = this.temp();
        this.emit(esStatement(esAssign(esId(temp), value)));

        return esId(temp);
    };

    /*
     * Emitter.prototype.children
     * Rebuilds `node` from its children (CHILDREN order), each exploded and stored
     * while a later sibling still yields.
     */
    Emitter.prototype.children = function(node /*:object*/) /*:object*/ {
        var fields = CHILDREN[node.type]
            , copy   = {}
            , flat   = []
            , key, field, item;

        if(fields == null)
            throw internalError("the state-machine pass cannot split a " + node.type);

        for(key in node)
            if(own(node, key))
                copy[key] = node[key];

        // Flatten the operands in order, to know which come before a later yield.
        for(var index = 0; index < fields.length; ++index) {
            field = node[fields[index]];

            if(field == null)
                continue;

            if(isArray(field)) {
                for(item = 0; item < field.length; ++item)
                    flat.push({ field: fields[index], position: item, node: field[item] });
            } else {
                flat.push({ field: fields[index], position: -1, node: field });
            }
        }

        for(index = 0; index < flat.length; ++index) {
            var laterYields = false;

            for(var later = index + 1; later < flat.length; ++later)
                if(containsYield(flat[later].node))
                    laterYields = true;

            // A member's non-computed name is not an operand.
            if(node.type === 'MemberExpression' && flat[index].field === 'property' && !node.computed)
                continue;

            var value = flat[index].node == null ? null : this.stored(flat[index].node, laterYields);

            if(flat[index].position < 0) {
                copy[flat[index].field] = value;
            } else {
                if(copy[flat[index].field] === node[flat[index].field])
                    copy[flat[index].field] = node[flat[index].field].slice(0);

                copy[flat[index].field][flat[index].position] = value;
            }
        }

        return copy;
    };

    /*
     * Emitter.prototype.stepFunction
     * The finished step function: `machine: while(1) switch(ctx.prev = ctx.next)`
     * over the cases, ending with `return ctx.stop()`.
     */
    Emitter.prototype.stepFunction = function() /*:object*/ {
        var cases = []
            , end   = this.loc();

        this.mark(end);
        this.emit(esReturn(esCall(this.ctxMember('stop'), [])));

        for(var index = 0; index < this.cases.length; ++index)
            cases.push({ type: 'SwitchCase', test: esNumber(this.cases[index].loc.value), consequent: resolveLocs(this.cases[index].body), synthetic: true });

        return esFunction([this.ctx], [{
            type: 'LabeledStatement'
            , label: esId(this.prefix + 'machine')
            , body: {
                type: 'WhileStatement'
                , test: esNumber(1)
                , body: { type: 'SwitchStatement', discriminant: esAssign(this.ctxMember('prev'), this.ctxMember('next')), cases: cases, synthetic: true }
                , synthetic: true
            }
            , synthetic: true
        }]);
    };

    /*
     * Emitter.prototype.entryList
     * The try entries as an array literal for the runtime:
     * [[try, catch, finally, after], …] (null for a missing part).
     */
    Emitter.prototype.entryList = function() /*:object*/ {
        var elements = [];

        for(var index = 0; index < this.entries.length; ++index) {
            var entry = this.entries[index];

            elements.push({ type: 'ArrayExpression', elements: [
                esNumber(entry.tryLoc.value)
                , entry.catchLoc != null ? esNumber(entry.catchLoc.value) : esNull()
                , entry.finallyLoc != null ? esNumber(entry.finallyLoc.value) : esNull()
                , esNumber(entry.afterLoc.value)
            ] });
        }

        return { type: 'ArrayExpression', elements: elements };
    };

    /*
     * resolveLocs
     * Replaces LocLiteral placeholders with their numbers (they are known once
     * every case is marked).
     */
    function resolveLocs(node /*:any*/) /*:any*/ {
        var copy;

        if(node == null || typeof node !== 'object')
            return node;

        if(isArray(node)) {
            copy = [];

            for(var index = 0; index < node.length; ++index)
                copy.push(resolveLocs(node[index]));

            return copy;
        }

        if(node.type === 'LocLiteral')
            return esNumber(node.loc.value);

        if(node.type === 'FunctionExpression' || node.type === 'FunctionDeclaration')
            return node;

        copy = {};

        for(var key in node)
            if(own(node, key))
                copy[key] = resolveLocs(node[key]);

        return copy;
    }

    /*
     * replaceThis
     * In a coroutine body the step function is a nested function, so `this` and
     * `arguments` (outside nested functions) are read from the outer function's
     * aliases.
     */
    function replaceThis(node /*:any*/, thisName /*:string*/, argumentsName /*:string*/, found /*:object*/) /*:any*/ {
        if(node == null || typeof node !== 'object')
            return node;

        if(isArray(node)) {
            for(var index = 0; index < node.length; ++index)
                node[index] = replaceThis(node[index], thisName, argumentsName, found);

            return node;
        }

        if(node.type === 'FunctionExpression' || node.type === 'FunctionDeclaration')
            return node;

        if(node.type === 'ThisExpression') {
            found.self = true;

            return esId(thisName);
        }

        if(node.type === 'Identifier' && node.name === 'arguments') {
            found.args = true;

            return esId(argumentsName);
        }

        for(var key in node)
            if(own(node, key) && node[key] != null && typeof node[key] === 'object')
                node[key] = replaceThis(node[key], thisName, argumentsName, found);

        return node;
    }

    /*
     * lowerCoroutines
     * R-GEN-4: every generator / async function (innermost first) becomes
     *   bl$.generator(outer) / bl$.async(outer) / bl$.asyncGenerator(outer)
     * where `outer` runs the parameter prologue at call time and returns
     * [step function, try entries]; function declarations inside the body move
     * to the outer function, where JScript hoists them anyway.
     */
    function lowerCoroutines(program /*:object*/, source /*:string*/) /*:object*/ {
        var prefix = program.prefix;

        /*
         * visit
         * Rewrites coroutines in a subtree, returning the replacement node.
         */
        function visit(node /*:any*/) /*:any*/ {
            if(node == null || typeof node !== 'object')
                return node;

            if(isArray(node)) {
                for(var index = 0; index < node.length; ++index)
                    node[index] = visit(node[index]);

                return node;
            }

            for(var key in node)
                if(own(node, key) && node[key] != null && typeof node[key] === 'object')
                    node[key] = visit(node[key]);

            if(node.type === 'FunctionExpression' && (node.generator || node.async))
                return transform(node);

            return node;
        }

        /*
         * transform
         * One coroutine function.
         */
        function transform(fn /*:object*/) /*:object*/ {
            var statements = fn.body.body
                , prologue   = []
                , body       = []
                , temps      = []
                , found      = {}
                , thisName   = prefix + 'self'
                , argsName   = prefix + 'args'
                , ctx        = prefix + 'ctx'
                , emitter, step, outer, wrapper, index, declarations;

            // The first statement is the lowered prologue (vars and temps); the
            // parameter destructuring statements follow it until the body starts.
            for(index = 0; index < statements.length; ++index) {
                if(index < (fn.prologueLength || 0) || (index === 0 && statements[0].type === 'VariableDeclaration' && statements[0].synthetic))
                    prologue.push(statements[index]);
                else if(statements[index].type === 'FunctionDeclaration')
                    prologue.push(statements[index]);
                else
                    body.push(statements[index]);
            }

            replaceThis(body, thisName, argsName, found);
            emitter = new Emitter(prefix, ctx, temps);

            for(index = 0; index < body.length; ++index)
                emitter.statement(body[index]);

            step = emitter.stepFunction();
            declarations = [];

            for(index = 0; index < temps.length; ++index)
                declarations.push(esDeclarator(temps[index], null));

            if(found.self)
                declarations.push(esDeclarator(thisName, { type: 'ThisExpression' }));

            if(found.args)
                declarations.push(esDeclarator(argsName, esId('arguments')));

            outer = esFunction(fn.params, (declarations.length ? [esVar(declarations)] : []).concat(prologue, [esReturn({ type: 'ArrayExpression', elements: [step, emitter.entryList()] })]));
            outer.body.start = fn.body.start;
            outer.body.end   = fn.body.end;
            outer.body.line  = fn.body.line;
            wrapper = fn.async ? (fn.generator ? 'asyncGenerator' : 'async') : 'generator';

            return esCall(esMember(esId(prefix), wrapper), [outer, esNumber(fn.params.length)]);
        }

        program.body = visit(program.body);

        return program;
    }

    for(var runtimeKey in runtime)
        if(own(runtime, runtimeKey))
            baseline[runtimeKey] = runtime[runtimeKey];

    baseline.UnsupportedError = UnsupportedError;
    baseline.InternalError    = InternalError;
    baseline.version   = VERSION;
    baseline.internals = {
        Lexer: Lexer
        , parse: parse
        , analyze: analyze
        , printProgram: printProgram
        , parsePattern: parsePattern
        , isIdentifierStart: isIdentifierStart
        , isIdentifierPart: isIdentifierPart
    };

    global.baseline = baseline;
})(this);
