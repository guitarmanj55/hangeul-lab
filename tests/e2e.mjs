// Phone + offline check on an iPhone 16 Pro viewport. Run: node tests/e2e.mjs
// The runner lives in the shared ../e2e-kit (Playwright + installed Edge); this app stays dependency-free.
// Port = dev port + 1000, so it never collides with a running dev server.
import { runPhoneCheck } from '../../e2e-kit/run.mjs';
import { fileURLToPath } from 'node:url';

/* ---- helpers: these run in the page, where the app's own functions are global ---- */
const go = (view) => (p) => p.evaluate((v) => window.goto(v), view);
const openStepOf = (type, id) => (p) => p.evaluate(([t, i]) => {
  COURSE.some((u, a) => u.steps.some((s, b) => {
    if (s.type !== t || (i && s.id !== i)) return false;
    openStep(a, b);
    return true;
  }));
}, [type, id]);
const conversation = (id) => openStepOf('dialogue', id);
const rolePlay = (id) => async (p) => { await conversation(id)(p); await p.click('#dlgStart'); };
const answerLine = async (p, gotIt) => { await p.click('#rpAnswer'); await p.click(gotIt ? '#rpGot' : '#rpAgain'); };
const shown = (p, sel) => p.locator(`${sel}:visible`).count();
const lineItems = (p) => p.evaluate(() => Object.keys(state.items).filter((k) => k.startsWith('dl_')));
const reviewOf = (id) => (p) => p.evaluate((i) => {
  state.items[i] = { ...SRS.newCard(), seen: true, due: 1, lastReview: 1 };
  startReviews();
}, id);

/* A pretend microphone: permission is granted or refused by hand, and every track is counted. */
const fakeMic = (p) => p.evaluate(() => {
  const m = window.mic = { asked: 0, opened: 0, stopped: 0 };
  const stream = () => { m.opened++; return { getTracks: () => [{ stop: () => { m.stopped++; } }] }; };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
    getUserMedia: () => { m.asked++; return new Promise((ok, no) => { m.allow = () => ok(stream()); m.refuse = () => no(new DOMException('no', 'NotAllowedError')); }); },
  } });
  window.MediaRecorder = class {
    constructor() { this.state = 'inactive'; this.mimeType = 'audio/mp4'; }
    start() { this.state = 'recording'; }
    stop() {
      if (this.state !== 'recording') return;
      this.state = 'inactive';
      setTimeout(() => { this.ondataavailable?.({ data: new Blob(['x']) }); this.onstop?.(); }, 0);
    }
  };
});

async function flow(page, { check }) {
  /* Conversation page: Korean first, meaning on request */
  await conversation('d_cafe')(page);
  check('conversation: meaning starts hidden', await shown(page, '.bubble .more') === 0);
  await page.click('.bubble >> nth=0');
  check('conversation: tapping a line shows only its meaning', await shown(page, '.bubble .more') === 1);
  await page.click('#dlgAll');
  check('conversation: Show all shows every line', await shown(page, '.bubble .more') === 8);

  /* Role-play without a microphone */
  await page.click('#dlgStart');
  const body = () => page.locator('#stepBody').innerText();
  check('role-play: shows the English cue', (await body()).includes('One americano, please.'));
  check('role-play: keeps the Korean back', !(await body()).includes('아메리카노'));
  await page.click('#rpHint');
  check('role-play: hint shows the Korean, not the romanisation', (await body()).includes('아메리카노') && !(await body()).includes('amerikano'));
  await page.click('#rpHint');
  check('role-play: second hint adds romanisation', (await body()).includes('amerikano'));
  await answerLine(page, true);
  await answerLine(page, false);
  await answerLine(page, true);
  await answerLine(page, true);
  check('role-play: finishes with a score', (await body()).includes('3 of 4'), await body());
  check('role-play: one missed line joins the reviews', (await lineItems(page)).join() === 'dl_d_cafe_3', (await lineItems(page)).join());
  check('role-play: completes the course step', await page.evaluate(() => COURSE.some((u) => u.steps.some((s, i) => s.id === 'd_cafe' && isStepDone(u, i)))));

  /* The taxi driver has the last word */
  await rolePlay('d_taxi')(page);
  for (let i = 0; i < 3; i++) await answerLine(page, true);
  check('role-play: closing line plays before the end screen', await shown(page, '#rpFinish') === 1 && await shown(page, '.bubble') === 1);
  await page.click('#rpFinish');
  check('role-play: then the end screen', (await body()).includes('3 of 3'));

  /* Microphone: one request at a time, always released */
  await fakeMic(page);
  await rolePlay('d_cafe')(page);
  await page.evaluate(() => { const b = document.querySelector('#rpRecord'); b.click(); b.click(); });
  check('mic: a double tap asks once', await page.evaluate(() => mic.asked) === 1);
  await page.evaluate(() => mic.allow());
  await page.waitForFunction(() => /Stop/.test(document.querySelector('#rpRecord').textContent));
  await page.evaluate(() => {
    window.players = new Set();
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { players.add(this); return play.call(this); };
  });
  const sounding = () => page.evaluate(() => [...players].filter((a) => !a.paused).length);
  await page.click('#rpHear');
  check('mic: nothing plays into a recording', await sounding() === 0);
  await page.click('#rpRecord');
  await page.waitForSelector('#rpGot');
  await page.click('#rpHear');
  check('role-play: only one voice at a time', await sounding() === 1, String(await sounding()));
  check('mic: recording shows the answer and can be replayed', await shown(page, '#rpBoth') === 1);
  check('mic: released after recording', await page.evaluate(() => mic.opened === 1 && mic.stopped >= 1));
  await page.click('#rpGot');

  await page.click('#rpRecord');
  await page.evaluate(() => { window.goto('home'); mic.stopped = 0; mic.allow(); });
  await page.waitForTimeout(50);
  check('mic: leaving during the prompt releases it', await page.evaluate(() => mic.stopped) === 1);

  await rolePlay('d_cafe')(page);
  await page.click('#rpRecord');
  await page.evaluate(() => mic.allow());
  await page.waitForFunction(() => /Stop/.test(document.querySelector('#rpRecord').textContent));
  await page.evaluate(() => { mic.stopped = 0; window.goto('home'); });
  await page.waitForTimeout(50);
  check('mic: leaving while recording releases it', await page.evaluate(() => mic.stopped) >= 1);

  await rolePlay('d_cafe')(page);
  await page.click('#rpRecord');
  await page.evaluate(() => mic.refuse());
  await page.waitForFunction(() => /You can still say it/.test(document.querySelector('#stepBody').innerText));
  await answerLine(page, true);
  check('mic: refusing it still lets you carry on', (await body()).includes('Iced.'));

  /* A missed line in the daily reviews */
  await reviewOf('dl_d_cafe_3')(page);
  const review = () => page.locator('#reviewDrillWrap').innerText();
  check('review: cue without the answer', (await review()).includes('Iced.') && !(await review()).includes('아이스요.'), await review());
  await page.click('#dlReveal');
  check('review: answer and four grades', (await review()).includes('아이스요.') && await shown(page, '#reviewDrillWrap [data-g]') === 4);
  await page.click('#reviewDrillWrap [data-g="2"]');
  check('review: Good moves it on', await page.evaluate(() => state.items.dl_d_cafe_3.due > Date.now()));
  check('backup: keeps conversation lines', await page.evaluate(() => {
    const text = exportText();
    state.items = {};
    importText(text);
    return !!state.items.dl_d_cafe_3;
  }));

  await go('home')(page);
  check('Today: no empty cards', await page.evaluate(() => [...document.querySelectorAll('#view-home .card')].every((c) => !c.getBoundingClientRect().height || c.innerText.trim())));
}

await runPhoneCheck({
  name: 'hangeul-lab',
  appDir: fileURLToPath(new URL('..', import.meta.url)),
  port: 9124,
  tabs: '#tabs button',
  // Saving 1,000+ clips for offline can outlast the kit's 10-second wait on a busy laptop. Only the first page needs it.
  settle: async (p) => {
    if (p.offlineReady) return;
    p.offlineReady = true;
    await p.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => 1), new Promise((r) => setTimeout(r, 40000))]));
  },
  flow,
  screens: [
    { name: 'Practise', open: go('practise'), locked: true },
    { name: 'Letters', open: go('hangul') },
    { name: 'Letter pop-up', open: (p) => p.evaluate(() => { window.goto('hangul'); openLetterModal(HANGUL[0].id); }), overlay: '#letterOverlay' },
    { name: 'Backup pop-up', open: (p) => p.evaluate(() => { window.goto('settings'); openTextModal('Paste your backup', '', () => {}); }), overlay: '#letterOverlay' },
    { name: 'Syllable builder', open: go('builder') },
    { name: 'Letter drill', open: (p) => p.evaluate(() => { window.goto('hangul-drill'); startHangulDrill(); }) },
    { name: 'Vocab', open: go('vocab') },
    { name: 'Vocab drill', open: (p) => p.evaluate(() => { window.goto('vocab-drill'); startVocabDrill(); }) },
    { name: 'Reading and rules', open: go('read') },
    { name: 'Reading practice', open: (p) => p.evaluate(() => { window.goto('read'); startReading(); }) },
    { name: 'Grammar', open: go('grammar') },
    { name: 'Grammar lesson', open: openStepOf('lesson') },
    { name: 'Sound rule', open: openStepOf('rule') },
    { name: 'Listening', open: (p) => p.evaluate(() => { window.goto('listen'); startListen('letters'); }) },
    { name: 'Speaking', open: go('speak') },
    { name: 'Numbers', open: go('numbers') },
    { name: 'Typing', open: go('typing') },
    { name: 'Course letters', open: openStepOf('letters') },
    { name: 'Course phrases', open: openStepOf('phrases') },
    { name: 'Course known phrases', open: openStepOf('known') },
    { name: 'Conversation', open: conversation('d_cafe') },
    { name: 'Role-play your turn', open: rolePlay('d_cafe') },
    { name: 'Role-play answer', open: async (p) => { await rolePlay('d_store')(p); await answerLine(p, true); await p.click('#rpAnswer'); } },
    { name: 'Role-play finished', open: async (p) => { await rolePlay('d_cafe')(p); for (let i = 0; i < 4; i++) await answerLine(p, false); } },
    { name: 'Review a missed line', open: reviewOf('dl_d_cafe_3') },
  ],
});
