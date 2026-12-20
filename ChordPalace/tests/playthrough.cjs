/* Optional integration check for the production file, with no server,
   page-source replacement or external resource access. */
const { chromium } = require("playwright-core");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");

const file = pathToFileURL(
  process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, "..", "index.html"),
).href;
async function open(browser, width, height, mobile = false, motion = "no-preference") {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: mobile,
    reducedMotion: motion,
    offline: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || /GL_INVALID_/.test(m.text())) errors.push(m.text().slice(0, 240));
  });
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.addInitScript(() => {
    const queue = [];
    let t = 0;
    window.requestAnimationFrame = (fn) => queue.push(fn);
    window.advanceFrames = (n, hz) => {
      if (!t) t = performance.now() - 1000 / hz;
      for (let j = 0; j < n; j++) {
        t += 1000 / hz;
        for (const fn of queue.splice(0)) fn(t);
      }
    };
  });
  await page.goto(file);
  await page.waitForFunction(
    () => document.querySelectorAll("#health i").length === 8 || !document.querySelector("#fault").hidden,
    null,
    { polling: 50, timeout: 15000 },
  );
  const step = (n, hz = 60) => page.evaluate(({ n, hz }) => window.advanceFrames(n, hz), { n, hz });
  const key = (k) => page.keyboard.press(k);
  const drag = async (x, y, a, b) => {
    await page.mouse.move(x * width, y * height);
    await page.mouse.down();
    await page.mouse.move(a * width, b * height, { steps: 8 });
    await step(3);
    await page.mouse.up();
  };
  const state = () =>
    page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      return {
        life: document.querySelectorAll("#health .full").length,
        place: q("#place").textContent,
        score: q("#counter").textContent,
        focus: document.body.classList.contains("aiming"),
        over: !q("#fallen").hidden,
        destination: q("#route").hidden ? null : q("#route b").textContent,
        crossing: document.body.classList.contains("crossing"),
        failed: !q("#fault").hidden,
      };
    });
  await step(5);
  assert.deepEqual(errors, []);
  assert.ok(!(await state()).failed);
  return {
    page,
    step,
    key,
    drag,
    state,
    async done() {
      assert.deepEqual(errors, []);
      assert.ok(!(await state()).failed);
      await page.close();
    },
  };
}

async function desktop(browser) {
  const { page, key, drag, state, step, done } = await open(browser, 1200, 720);
  assert.equal((await state()).life, 8);
  await key("c");
  await step(7);
  assert.ok((await state()).focus);
  await drag(0.19, 0.407, 0.31, 0.407);
  await step(17);
  assert.match((await state()).score, /断刃/);
  await step(20);
  await drag(0.3, 0.395, 0.74, 0.624);
  await step(23);
  assert.match((await state()).score, /01/);
  await key("r");
  await step(8);
  await key("ArrowUp");
  await step(85);
  await key("q");
  await step(24);
  assert.match((await state()).score, /弹刀/);
  assert.equal((await state()).life, 8);
  await key("f");
  await step(58);
  await key("r");
  await step(5);
  await key("6");
  await step(27);
  await key("c");
  await step(10);
  await drag(0.27, 0.34, 0.721, 0.71);
  await step(24);
  const won = await state();
  assert.equal(won.destination, "五重楼");
  await key("e");
  await step(52);
  assert.ok((await state()).crossing);
  await step(83);
  const there = await state();
  assert.ok(!there.focus && !there.crossing);
  assert.equal(there.place, "五重楼");
  assert.equal(there.life, won.life);
  await key("v");
  await step(10);
  assert.equal((await state()).destination, null, "distant tower does not break on launch");
  await step(34);
  assert.ok(!(await state()).focus);
  assert.equal((await state()).destination, "万灯渊");
  await key("v");
  await step(65);
  assert.ok(!(await state()).focus);
  await key("e");
  await step(132);
  assert.equal((await state()).place, "万灯渊");
  await key("r");
  await key("6");
  await step(7);
  await key("ArrowUp");
  await step(470);
  assert.ok((await state()).over);
  assert.equal((await state()).life, 0);
  await page.click("#retry");
  await step(7);
  assert.equal((await state()).life, 8);
  await key("i");
  await step(4);
  assert.ok(await page.locator("#resume").isVisible());
  await page.click("#spire");
  await step(10);
  assert.ok(!(await state()).focus);
  await key("r");
  await step(6);
  await page.keyboard.down("f");
  await step(39);
  assert.match((await state()).score, /架刀/);
  await step(24);
  await page.keyboard.up("f");
  assert.match((await state()).score, /迎击/);
  await step(21);
  await key("q");
  await step(18);
  assert.equal((await state()).life, 8);
  assert.equal(await page.locator("#duel").getAttribute("data-mode"), "broken");
  await step(9);
  await key("f");
  await step(60);
  assert.equal(await page.locator("#adversary b").textContent(), "霜刃");
  await key("r");
  await step(7);
  await key("v");
  await step(19);
  assert.match((await state()).score, /架刀/);
  await key("r");
  await step(4);
  await page.mouse.move(575, 370);
  await page.mouse.down({ button: "right" });
  await step(105);
  assert.ok(!(await state()).focus, "held guard must not open precision mode");
  assert.equal((await state()).life, 8);
  assert.ok(await page.locator("#strain").isVisible(), "sustained blocking adds posture strain");
  await page.mouse.up({ button: "right" });
  await done();
  console.log("Offline desktop, parry, blade cut, passage, tower, restart and menu passed.");
}

async function touch(browser) {
  const { page, step, state, done } = await open(browser, 390, 844, true, "reduce");
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  await page.tap("#focusKey");
  await step(10);
  await touch("touchStart", [{ id: 1, x: 26, y: 336 }]);
  await touch("touchMove", [{ id: 1, x: 350, y: 481 }]);
  await step(5);
  await touch("touchEnd", []);
  await step(18);
  assert.match((await state()).score, /01/);
  await page.tap("#menu");
  await page.tap("#spire");
  await step(8);
  await page.setViewportSize({ width: 844, height: 390 });
  // CSS viewport changes and the browser resize event are asynchronous,
  // whereas the test's animation steps advance in one JavaScript task.
  await page.waitForFunction(
    () => innerWidth === 844 && document.querySelector("#guide").width === innerWidth,
    null,
    { polling: 16, timeout: 3000 },
  );
  await step(6);
  assert.deepEqual(
    await page.evaluate(() => {
      const g = document.querySelector("#guide");
      return [g.width, g.height];
    }),
    [844, 390],
  );
  assert.ok(!(await state()).focus);
  await page.tap("#sendWave");
  await step(41);
  assert.equal((await state()).destination, "万灯渊");
  await page.tap("#reverb");
  await step(48);
  assert.equal((await state()).place, "万灯渊");
  assert.ok(!(await state()).crossing);
  await page.tap("#menu");
  const rect = await page.locator("#resume").boundingBox();
  assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= 390);
  await done();
  console.log("Offline touch, portrait, rotation, reduced motion and landscape controls passed.");
}
async function framePacing(browser) {
  const { page, key, step, state, done } = await open(browser, 1050, 664);
  for (const hz of [30, 60, 120]) {
    const ticks = (n) => step(n, hz);
    await key("r");
    await ticks(5);
    await page.keyboard.down("f");
    // Let a real game event trigger the switch, so this catches both
    // missed collisions and input queues that are tied to a render rate.
    let repel = false;
    for (let i = 0; i < Math.ceil(1.5 * hz); i++) {
      await ticks(1);
      if ((await state()).score.includes("迎击")) {
        repel = true;
        break;
      }
    }
    await page.keyboard.up("f");
    assert.ok(repel, hz + " Hz never entered the counterattack");
    await ticks(Math.round(0.417 * hz));
    await key("q");
    await ticks(Math.round(0.276 * hz));
    assert.match((await state()).score, /追斩/);
    assert.equal((await state()).life, 8);
    await key("f");
    await ticks(Math.round(0.61 * hz));
    assert.match((await state()).score, /01/);
    await key("r");
    await ticks(3);
    await key("f");
    await ticks(1);
    await key("q");
    await ticks(Math.round(0.29 * hz));
    assert.match((await state()).score, /架 势/);
    assert.equal((await state()).life, 8);
    console.log(hz + " Hz: combo, timed deflect, return cut and cancelled wind-up passed.");
  }
  await done();
}
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu"] });
  try {
    await desktop(browser);
    await touch(browser);
    await framePacing(browser);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
