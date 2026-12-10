// Turns the Apps Script JSONP feed `cb({"ok":true,"html":"..."})` into plain JSON
// `{"ok":true,"html":"..."}` for the static GitHub Pages copy. Exits non-zero (so the old
// committed copy is kept) if the response is not the feed, or if the feed says ok:false
// (the Drive one-pager could not be read and Apps Script served its fallback).
import fs from 'node:fs';
const [src, dst] = process.argv.slice(2);
const text = fs.readFileSync(src, 'utf8').trim();
const m = /^cb\(([\s\S]*)\);?$/.exec(text);
if (!m) { console.error('Not the JSONP feed (starts: ' + text.slice(0, 80).replace(/\s+/g, ' ') + ')'); process.exit(1); }
let data;
try { data = JSON.parse(m[1]); } catch (e) { console.error('Feed JSON did not parse: ' + e.message); process.exit(1); }
if (!data || data.ok !== true || typeof data.html !== 'string' || !/<html/i.test(data.html)) {
  console.error('Feed did not return the live one-pager (ok=' + (data && data.ok) + ').'); process.exit(1);
}
fs.writeFileSync(dst, JSON.stringify({ ok: true, html: data.html }) + '\n');
console.log('Wrote ' + dst + ' (' + data.html.length + ' chars of HTML)');
