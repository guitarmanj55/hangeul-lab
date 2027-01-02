const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

/* Same FNV-1a naming as clipUrl() in index.html and fnv1a() in scripts/make_audio.py. */
function hash(text) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
const DIALOGUES = new Function(fs.readFileSync(path.join(__dirname, "data.js"), "utf8") + ";return DIALOGUES")();
const clips = JSON.parse(fs.readFileSync(path.join(__dirname, "audio", "index.json"), "utf8")).clips;
const ready = (key) => key && clips[hash(key)] === key && fs.statSync(path.join(__dirname, "audio", hash(key) + ".mp3")).size > 1000;

test("every conversation line has a clip in the usual voice", () => {
  for (const d of DIALOGUES) for (const l of d.lines) assert.ok(ready(l.kr), `${d.id}: ${l.kr}`);
});

test("a conversation with its own voice has every one of the other person's lines", () => {
  for (const d of DIALOGUES.filter((x) => x.voice)) {
    for (const l of d.lines) if (l.who !== "you") assert.ok(ready(`${d.id}|${l.kr}`), `${d.id}: ${l.kr}`);
  }
});

test("two people saying the same line keep separate clips", () => {
  assert.notEqual(hash("d_cafe|어서 오세요."), hash("d_store|어서 오세요."));
});
