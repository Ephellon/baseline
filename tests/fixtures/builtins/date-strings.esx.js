// Date.parse and new Date(string) read the Date Time String Format
// (§21.4.1.32), which JScript's own parser predates, and an invalid Date's
// strings are "Invalid Date", where JScript wrote "NaN" (D36).
const forms = [
    '2020', '2020-02', '2020-02-29', '2020-02-29T12:30Z', '2020-02-29T12:30:15.5Z', '2020-02-29T12:30:15.123456Z',
    '2020-02-29T12:30:15+05:30', '2020-02-29T23:59:59-08:00', '+002021-01-01', '-000001-01-01T00:00:00Z', '0050-06-01',
    '2021-02-30', '2020-02-29t12:30Z', '2020-02-29 12:30Z', '2021-13-01', '2021-00-10', '2020-02-29T25:00Z',
    '2020-02-29T24:00:01Z', '20200229', '2020-02-29T12:30:15.Z', '2020-02-29T12:30+24:00'
];

for(const text of forms) {
    const parsed = Date.parse(text)
        , made   = new Date(text).getTime();

    log(text, parsed, made === parsed || (made !== made && parsed !== parsed));
}

// A date-time without an offset is in the machine's own time zone.
const local = new Date('2020-02-29T12:30');

log(local.getFullYear(), local.getMonth(), local.getDate(), local.getHours(), local.getMinutes());
log(new Date('2020-02-29T24:00').getDate(), new Date('2020-02-29T24:00').getHours());
log(Date.parse({ toString() { return '2000-01-01'; } }), Date.parse.length, Date.parse.name);

const invalid = new Date('not a date');

log(String(invalid), invalid.toString(), invalid.toDateString(), invalid.toTimeString());
log(invalid.toLocaleString(), invalid.toLocaleDateString(), invalid.toLocaleTimeString(), `${invalid}`, invalid + '');
log(new Date(NaN).toString(), typeof new Date(0).toString(), new Date(0).toString() === String(new Date(0)));

// Date.UTC: no year is NaN, and a time past the range is NaN (TimeClip).
log(Date.UTC(), Date.UTC(2020), Date.UTC(2020, 1), Date.UTC(99, 0), Date.UTC(1e6, 0), Date.UTC(275761, 0), Date.UTC(2020, 0, 1, 25), Date.UTC.length);
