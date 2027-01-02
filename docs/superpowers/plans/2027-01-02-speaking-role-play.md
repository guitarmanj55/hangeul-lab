# Speaking Role-play Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the conversation quiz with a spoken role-play, give the six other people their own voices, and ship three fixes as v1.10.0.

**Architecture:** Pure turn and marking rules go in `srs.js`. The UI stays in `index.html`, following the existing pattern, with one recorder shared by Speaking and role-play. The other person's clips are static MP3s keyed by conversation id plus text, and fall back to the current voice.

**Tech Stack:** Plain HTML/CSS/JS with no dependencies or build step; `node --test`; Python `edge-tts`; the shared `../e2e-kit`.

**Spec:** `docs/superpowers/specs/2027-01-02-speaking-role-play-design.md`

## Global Constraints

- Storage key `hangeullab_progress_v1` and schema 2 do not change. Review ids are `dl_<conversation id>_<line index>`, in `state.items`.
- Never reorder or remove conversation lines, course steps or quiz items.
- Everything works offline; no live call to ElevenLabs.
- Design size 402 × 874, light and dark; tap targets at least 44px.
- Recordings stay in memory only, 6 seconds at most.
- Credit under each conversation title, exactly: `Voices: elevenlabs.io` (omit it if the Microsoft fallback is used).
- Use Edit/Write for code, not sed or inline scripts. Files may be CRLF.
- Commits end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. Microphone refused: a message appears and Show answer still finishes the line (Task 4).
2. Leaving while recording, or while the permission prompt is open: the microphone is released and nothing plays later (Tasks 3, 4).
3. Double-tapping Record: one recording starts, not two (Task 3).
4. A conversation ending on the other person's line (taxi): that line still plays before the end screen (Tasks 1, 4).
5. A missing voice clip: the current voice plays and the conversation continues (Task 2).

## Files

| File | Change |
|---|---|
| `srs.js`, `srs.test.js` | `roleTurns`, `markRoleLine` and tests |
| `scripts/make_audio.py` | Keep conversation clips in the index; fallback voice option |
| `audio/*.mp3`, `audio/index.json` | 19 new clips |
| `audio.test.js` (new) | Every clip a conversation needs exists |
| `index.html` | Conversation page, role-play, review card, recorder, fixes |
| `tests/e2e.mjs` | Inner screens and role-play flow |
| `sw.js`, `CLAUDE.md`, `ROADMAP.md` | Cache version and notes |

---

### Task 0: Commit the existing tidy-ups

**Files:** `.github/workflows/ci.yml`, `biome.json`, `index.html`, `sw.js` (already changed)

- [ ] Read the whole diff. Confirm it holds only lint and accessibility tidy-ups plus the cache bump.
- [ ] Run `node --test`, `node tests/e2e.mjs` and `npx --yes @biomejs/biome@2.6.7 lint .`. Expected: all pass.
- [ ] Commit those four files: `Tidy: Biome lint, button types, cache v12`.

### Task 1: Turn and marking rules

**Files:** Modify `srs.js`; test `srs.test.js`

**Produces:**
- `SRS.roleTurns(lines) -> [{before:number[], you:number|null}]`. `before` holds the other person's line indexes since your last line. A final turn with `you:null` holds any closing lines.
- `SRS.markRoleLine(items, id, gotIt, now) -> boolean` (true if `items` changed)

- [ ] **Step 1: Write failing tests**

```js
const L = (s) => [...s].map((c) => ({ who: c === "y" ? "you" : "them" }));
test("role-play turns keep doubled and closing lines", () => {
  assert.deepEqual(SRS.roleTurns(L("tyytyt")), [
    { before: [0], you: 1 }, { before: [], you: 2 }, { before: [3], you: 4 }, { before: [5], you: null }]);
  assert.deepEqual(SRS.roleTurns(L("tytty")), [{ before: [0], you: 1 }, { before: [2, 3], you: 4 }]);
  assert.deepEqual(SRS.roleTurns(L("yt")), [{ before: [], you: 0 }, { before: [1], you: null }]);
});
test("a missed line joins the reviews, a right one does not", () => {
  const items = {}, now = 1e12;
  assert.equal(SRS.markRoleLine(items, "dl_d_cafe_1", true, now), false);
  assert.deepEqual(items, {});
  assert.equal(SRS.markRoleLine(items, "dl_d_cafe_1", false, now), true);
  assert.equal(items.dl_d_cafe_1.due, now + SRS.DAY / 2);
});
test("Got it only counts as a review when the line is due", () => {
  const items = {}, now = 1e12;
  SRS.markRoleLine(items, "x", false, now);
  assert.equal(SRS.markRoleLine(items, "x", true, now + 1000), false);
  assert.equal(SRS.markRoleLine(items, "x", true, now + SRS.DAY), true);
  assert.equal(items.x.reps, 1);
});
```

- [ ] **Step 2:** Run `node --test srs.test.js`. Expected: the 3 new tests fail.
- [ ] **Step 3:** Implement and export both functions, reusing `newCard`, `isDue` and `grade`.
- [ ] **Step 4:** Run `node --test`. Expected: all pass.
- [ ] **Step 5:** Commit `Role-play turn and marking rules`.

### Task 2: Voices

**Gate:** Oli approves the barista sample before the other 15 lines are made.

**Files:** Modify `scripts/make_audio.py`, `index.html`; create `audio.test.js` and the clips

**Produces:**
- Clip key `<conversation id>|<Korean text>`, hashed with the existing FNV-1a into `audio/<hash>.mp3`
- `lineAudio(d, line) -> {url, fallback}`. Your lines use `clipUrl(line.kr)` for both.
- `playLines(items, rate, onLine)`, where items are `{url, fallback}`

- [ ] **Step 1:** Write `audio.test.js`. Load `data.js`, then assert that each of the 19 other-person lines has its key in `audio/index.json` and a non-empty file. Assert that café and shop `어서 오세요.` have different hashes. Run it; expected: fail.
- [ ] **Step 2:** Once the sample is approved, choose the other five voices and check the credit cost. Generate the 15 lines and save all 19 under their hashed names. Match their loudness to the existing clips.
- [ ] **Step 3:** Change `make_audio.py` so it reads `DIALOGUES` through Node and adds existing conversation clips to the index. `--force` must never overwrite them. Add `--dialogue-fallback`, which makes missing ones with `ko-KR-InJoonNeural`.
- [ ] **Step 4:** Run the script, then `node --test`. Expected: pass, with the 1,015 existing clips still listed and unchanged.
- [ ] **Step 5:** Add `lineAudio`, and make `playLines` try `fallback` once on error before moving on.
- [ ] **Step 6:** Commit `Conversation voices`.

### Task 3: One shared recorder

**Files:** Modify `index.html` (`setupRecordCompare`, `resetRecording`)

**Produces:** `makeRecorder({onState, onReady, onError}) -> {supported, toggle(), playPair(nativeUrl, fallbackUrl), reset()}`. `onState` receives `"idle"`, `"asking"` or `"recording"`. `reset()` stops audio and the microphone, and drops the recording.

- [ ] **Step 1:** Extract the recorder from the Speaking page. Keep the tap-unlocked single player, which iOS needs, and the 6-second cap.
- [ ] **Step 2:** Ignore `toggle()` while `"asking"`. If `reset()` happens before permission resolves, stop the stream as soon as it arrives.
- [ ] **Step 3:** Move Speaking onto it. Call `reset()` from `goto()` whenever the page changes.
- [ ] **Step 4:** With `?debug=1`, show a readout of microphone state, recording type and size, playback errors, and whether it is running from the home screen.
- [ ] **Step 5:** With a stubbed `getUserMedia` in the browser, check double-tap, refusal, and leaving during the prompt. Expected: one recording at most, and every track stopped.
- [ ] **Step 6:** Commit `Share the recorder`.

### Task 4: Conversation page and role-play

**Files:** Modify `index.html` (`openStep` dialogue branch, CSS); test `tests/e2e.mjs`

**Consumes:** `SRS.roleTurns`, `SRS.markRoleLine`, `lineAudio`, `playLines`, `makeRecorder`

**Produces:** `startRolePlay(wrap, d)`; `dialogueItemId(d, index) -> string`

- [ ] **Step 1:** Add failing e2e flow checks for the café:
  - Romanisation and English start hidden. Tapping a line shows its own; Show all shows every line.
  - Start role-play shows "Iced." with no `아이스요.` visible until Hint or Show answer.
  - Show answer, then marking all four lines, completes the step without a microphone.
  - One Again creates exactly one `dl_d_cafe_*` item.
  - Taxi plays its closing line before the end screen.
- [ ] **Step 2:** Build the conversation page: Korean only, tap to play and open, Show all, Play it all, Slowly, Start role-play, and the credit line.
- [ ] **Step 3:** Build the role-play states from spec section 2: your turn, recording, answer shown, finished. Playback for each turn must start from the tap on Start or the mark buttons.
- [ ] **Step 4:** Save each mark at once. Call `completeStep()` only after the last turn. Show `Microphone access was blocked. You can still say it and tap Show answer.` on refusal.
- [ ] **Step 5:** Remove the old conversation quiz code.
- [ ] **Step 6:** Run `node tests/e2e.mjs`. Expected: pass. Commit `Speak your side of a conversation`.

### Task 5: Missed lines in the reviews

**Files:** Modify `index.html` (`byId`, `itemKind`, `REVIEW_IDS`, `renderDrillCard`); test `tests/e2e.mjs`

**Consumes:** `dialogueItemId`, `lineAudio`

**Produces:** `DIALOGUE_ITEM_BY_ID[id] = {dialogue, line, index, before}`, for your lines only; `itemKind(id) === "dialogue"`

- [ ] **Step 1:** Add a failing e2e check. Seed a due `dl_d_cafe_3`, then start reviews. Expect the cue "Iced.", no answer until Reveal, then four grades; Good moves `due` into the future.
- [ ] **Step 2:** Add the lookup and review card. `before` is the line immediately before yours, if the other person says it. Play it when the card opens.
- [ ] **Step 3:** Add an e2e check that exporting, clearing and importing a backup keeps `dl_d_cafe_3`.
- [ ] **Step 4:** Run `node --test` and `node tests/e2e.mjs`. Expected: pass. Commit `Review missed conversation lines`.

### Task 6: Three fixes

**Files:** Modify `index.html`, `tests/e2e.mjs`

- [ ] **Step 1:** List every inner view, the letter and text pop-ups (`overlay`), and the role-play states under `screens`. Mark Practise `locked: true`. Add a check that Today has no visible card without text. Run it; expected: Practise and the empty card fail.
- [ ] **Step 2:** Add `[hidden]{display:none !important}` to the base CSS. Check that everything shown by clearing `hidden` still appears.
- [ ] **Step 3:** Make Practise a fixed two-column, four-row grid of `<button>` tiles with icon, name and one short status. Keep the existing ids that `renderHome` fills, or update both together.
- [ ] **Step 4:** Fix layout failures the wider test finds on the newly listed screens.
- [ ] **Step 5:** Run `node tests/e2e.mjs`. Expected: pass. Commit `Fix empty card, fit Practise on one screen, test every page`.

### Task 7: Release v1.10.0

**Files:** Modify `index.html`, `sw.js`, `CLAUDE.md`, `ROADMAP.md`

- [ ] **Step 1:** Set `APP_VERSION` to `1.10.0`, `APP_WHATS_NEW` to `speak your side of a conversation, with new voices`, and `CACHE` to `hangeullab-v13`.
- [ ] **Step 2:** Update `CLAUDE.md` with the `dl_` ids, the append-only lines, the conversation clip naming and the English-cue exception. Update `ROADMAP.md`.
- [ ] **Step 3:** Run unit tests, e2e and lint. Look at each new screen at 402 × 874 in light and dark.
- [ ] **Step 4:** Commit and push. Wait for Pages to report `built`.
- [ ] **Step 5:** On the live site, finish a café role-play, reload offline and repeat it. Expected: new voices play and the console is clean.
- [ ] **Step 6:** Ask Oli to check on the iPhone: the microphone prompt, both clips playing, and the volume after recording. `?debug=1` gives a readout to paste back.
