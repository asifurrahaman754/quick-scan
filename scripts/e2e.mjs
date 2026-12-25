// End-to-end checks against the production export in out/, using an installed Chrome or Edge.
// Usage: npm run build && npm run test:e2e            (all scenarios)
//        npm run test:e2e -- offline history         (only the named ones)
// ChatGPT, Gemini and Google are stubbed; nothing leaves this machine.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const results = path.join(root, "test-results");
const PORT = 4173;
const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;
const ORIGIN = `http://localhost:${PORT}`;
const CONCURRENCY = 3;
// Expected network failures, and Tesseract noting legacy settings its LSTM-only build lacks.
const IGNORED = /Failed to load resource|net::ERR|Warning: Parameter not found/;

const PAGE_1 = `১. বাংলাদেশের রাজধানী কোনটি?
ক) ঢাকা   খ) খুলনা   গ) সিলেট   ঘ) রাজশাহী
২. বাংলাদেশের জাতীয় ফুলের নাম কী?
ক) গোলাপ   খ) শাপলা   গ) জবা   ঘ) বেলি`;
const PAGE_2 = `3. Which planet is known as the Red Planet?
a) Venus   b) Mars   c) Jupiter   d) Saturn
4. What is the synonym of the word abundant?
a) scarce   b) plentiful   c) empty   d) narrow`;

// Questions whose options sit in a grid, printed under a heading in two page columns.
const COLUMN_PAGE = {
  heading: "Bangladesh Bank Officer General Question Paper 2021 Set One",
  columns: [
    [["১. বাংলাদেশের রাজধানী কোনটি?", "ক) ঢাকা", "খ) খুলনা", "গ) সিলেট", "ঘ) রাজশাহী"],
     ["২. জাতীয় ফুলের নাম কী?", "ক) গোলাপ", "খ) শাপলা", "গ) জবা", "ঘ) বেলি"]],
    [["3. Which is the Red Planet?", "a) Venus", "b) Mars", "c) Jupiter", "d) Saturn"],
     ["4. Synonym of abundant is?", "a) scarce", "b) plentiful", "c) empty", "d) narrow"]],
  ],
};
const COLUMN_TEXT = [
  COLUMN_PAGE.heading,
  ...COLUMN_PAGE.columns.flat().map(([q, a, b, c, d]) => `${q}\n${a} ${b}\n${c} ${d}`),
].join("\n");

const similarity = (a, b) => {
  const norm = (s) => Array.from(s.normalize("NFC").replace(/\s+/g, ""));
  const [x, y] = [norm(a), norm(b)];
  let row = y.map((_, i) => i + 1);
  row.unshift(0);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    row = next;
  }
  return 1 - row[y.length] / Math.max(x.length, y.length);
};

async function makeFixtures(browser) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const shot = async (text, css = "") => {
    await page.setContent(
      `<body style="margin:0;background:#fff;height:800px;box-sizing:border-box;padding:70px;font:36px/1.9 'Nirmala UI','Noto Sans Bengali',sans-serif;white-space:pre-wrap;color:#111;${css}">${text}</body>`,
    );
    return page.screenshot();
  };
  const f = {
    bengali: await shot(PAGE_1),
    english: await shot(PAGE_2),
    shadow: await shot(PAGE_1, "color:#333;background:linear-gradient(115deg,#f3ead8 10%,#cfc4ae 45%,#6d6557 100%)"),
    blank: await shot(""),
    short: await shot("What is the capital of Japan?"),
  };
  const grid = "display:grid;grid-template-columns:1fr 1fr";
  const question = ([q, ...options]) =>
    `<div>${q}</div><div style="${grid}">${options.map((o) => `<span>${o}</span>`).join("")}</div>`;
  // The strip on the left is the cut-off edge of a facing page.
  await page.setContent(`<body style="margin:0;background:#fff;color:#111;font:28px/1.7 'Nirmala UI','Noto Sans Bengali',sans-serif">
    <div style="position:absolute;left:-30px;top:120px">variables<br>individual<br>control flow</div>
    <div style="margin:50px 50px 50px 200px"><div style="text-align:center">${COLUMN_PAGE.heading}</div>
    <div style="${grid};gap:40px">${COLUMN_PAGE.columns.map((c) => `<div>${c.map(question).join("")}</div>`).join("")}</div></div></body>`);
  f.columns = await page.screenshot();
  await page.setContent(`<body style="margin:0"><img id=i src="data:image/png;base64,${f.english.toString("base64")}"
    style="transform-origin:0 0;transform:translateX(800px) rotate(90deg)"></body>`);
  await page.setViewportSize({ width: 800, height: 1200 });
  f.sideways = await page.screenshot();
  const flip = (buffer) => sharp(buffer).rotate(180).png().toBuffer();
  f.flippedBengali = await flip(f.bengali);
  f.flippedEnglish = await flip(f.english);
  await page.close();
  return f;
}

const img = (name, buffer, mimeType = "image/png") => ({ name, mimeType, buffer });

const scenarios = {
  /** First session, remembered choice, second session, settings. */
  async core({ open, f }) {
    const { page, context, external } = await open({ blockAsyncPopups: true });
    const submit = page.getByRole("button", { name: "Submit" });
    assert.equal(await submit.isDisabled(), true, "Submit starts disabled");

    await page.getByTestId("gallery-input").setInputFiles([
      img("en.png", f.english),
      img("notes.txt", Buffer.from("x"), "text/plain"),
      img("extra.png", f.blank),
    ]);
    await page.getByText("only JPG, PNG and WEBP").waitFor();
    await page.getByTestId("camera-input").setInputFiles(img("bn.png", f.bengali));
    await page.getByRole("heading", { name: "3 images" }).waitFor();
    const names = () => page.getByTestId("image-card").evaluateAll((els) => els.map((e) => e.dataset.name));
    assert.deepEqual(await names(), ["en.png", "extra.png", "bn.png"], "camera image is appended");
    await page.getByRole("button", { name: "Remove image 2" }).click();
    await page.getByRole("button", { name: "Move image 2 earlier" }).click();
    assert.deepEqual(await names(), ["bn.png", "en.png"], "removed and reordered");
    await page.waitForTimeout(400);
    assert.equal(await page.getByRole("progressbar").count(), 0, "OCR does not start by itself");

    await submit.click();
    await page.getByText(/Processing image 1 of 2 — \d+%/).waitFor({ timeout: 60000 });
    assert.equal(external.length, 0, "no redirect while processing");
    await page.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 90000 });
    const text = await page.locator("#extracted-text").inputValue();
    const score = similarity(text, `${PAGE_1}\n${PAGE_2}`);
    console.log(`  core: combined Bengali+English similarity ${(score * 100).toFixed(1)}%`);
    assert.ok(score > 0.9, `OCR accuracy too low:\n${text}`);
    await page.screenshot({ path: path.join(results, "modal-mobile.png") });

    const remember = page.getByLabel("Remember my choice");
    assert.equal(await remember.isChecked(), false);
    await remember.check();
    await page.getByRole("button", { name: /ChatGPT/ }).click();
    await page.getByText("ChatGPT opened with your prompt.").waitFor();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(external.length, 1);
    assert.ok(external[0].startsWith("https://chatgpt.com/?prompt="));
    assert.equal(new URL(external[0]).searchParams.get("prompt"), clip.replace(/\r/g, ""), "link carries the copied prompt");
    assert.ok(clip.startsWith("Answer the following questions accurately.") && clip.replace(/\r/g, "").includes(text));
    assert.equal(
      await page.evaluate(() => localStorage.getItem("question-scanner:default-destination")),
      '{"defaultDestination":"chatgpt"}',
    );

    // Reload: the scan and the preference survive.
    await page.reload();
    await page.locator("#extracted-text").waitFor();
    assert.equal(await page.locator("#extracted-text").inputValue(), text, "session restored after reload");

    // Second session skips the popup and falls back to one Continue button.
    await page.getByRole("button", { name: "New scan" }).click();
    await page.getByTestId("gallery-input").setInputFiles(img("short.png", f.short));
    await submit.click();
    const go = page.getByRole("button", { name: "Continue to ChatGPT" });
    await go.waitFor({ timeout: 60000 });
    assert.equal(await page.getByRole("dialog").count(), 0, "popup skipped with a saved preference");
    await page.screenshot({ path: path.join(results, "continue-mobile.png") });
    await go.click();
    await page.getByText("ChatGPT opened with your prompt.").waitFor();
    assert.equal(external.length, 2);

    // Change to Gemini, then back to asking.
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("radio", { name: "Google Gemini" }).check();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /in Gemini/ }).click();
    await page.getByText(/Paste it into Gemini/).waitFor();
    assert.equal(external[2], "https://gemini.google.com/");
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("radio", { name: "Ask every time" }).check();
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => localStorage.getItem("question-scanner:default-destination")), null);
    await page.getByRole("button", { name: "New scan" }).click();
    await page.getByTestId("gallery-input").setInputFiles(img("short.png", f.short));
    await submit.click();
    await page.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 60000 });
    await page.keyboard.press("Escape");
    assert.match(await page.locator("#extracted-text").inputValue(), /capital of Japan/, "dismissing keeps the text");
    await context.close();
  },

  /** With no blocking, a saved destination opens without any tap. */
  async autoOpen({ open, f }) {
    const { page, context, external } = await open({ preference: "gemini" });
    await page.getByTestId("gallery-input").setInputFiles(img("short.png", f.short));
    await page.getByRole("button", { name: "Submit" }).click();
    await page.getByText(/Paste it into Gemini/).waitFor({ timeout: 60000 });
    assert.deepEqual(external, ["https://gemini.google.com/"]);
    await context.close();
  },

  async google({ open, f }) {
    const { page, context, external } = await open({ preference: "not-a-destination" });
    await page.getByTestId("gallery-input").setInputFiles(img("short.png", f.short));
    await page.getByRole("button", { name: "Submit" }).click();
    await page.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 60000 });
    await page.getByRole("button", { name: /Google Search/ }).click();
    await page.getByText("Google Search opened").waitFor();
    assert.equal(external[0], "https://www.google.com/search?q=What%20is%20the%20capital%20of%20Japan%3F");

    const area = page.locator("#extracted-text");
    await area.fill(`${PAGE_1}\n${PAGE_2}\n${"long tail ".repeat(20)}`);
    await page.getByRole("button", { name: "Research all questions" }).click();
    await page.getByRole("button", { name: /Google Search/ }).click();
    await page.getByRole("heading", { name: "Choose what to search" }).waitFor();
    await page.getByRole("button", { name: /Question ২/ }).click();
    await page.getByRole("button", { name: "Search on Google" }).click();
    await page.getByText("Google Search opened").waitFor();
    assert.ok(new URL(external[1]).searchParams.get("q").startsWith("২. বাংলাদেশের জাতীয়"));

    // Text selection and ticked questions narrow what is sent.
    await area.evaluate((el) => {
      const at = el.value.indexOf("Red Planet");
      el.focus();
      el.setSelectionRange(at, at + 10);
    });
    await page.getByRole("button", { name: /Search Google for “Red Planet”/ }).click();
    await expectSoon(() => external.length === 3);
    assert.equal(new URL(external[2]).searchParams.get("q"), "Red Planet");
    await page.getByText("Select individual questions").click();
    await page.getByRole("checkbox", { name: /Question 3/ }).check();
    await page.getByRole("button", { name: "Research 1 selected question" }).click();
    await page.getByRole("button", { name: /ChatGPT/ }).click();
    await page.getByText("ChatGPT opened with your prompt.").waitFor();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(clip.includes("Red Planet") && !clip.includes("synonym"));
    await context.close();
  },

  async errors({ open, f }) {
    const { page, context, external } = await open({ breakClipboard: true });
    const submit = page.getByRole("button", { name: "Submit" });
    const gallery = page.getByTestId("gallery-input");

    await gallery.setInputFiles(img("broken.png", Buffer.from("not an image")));
    await page.getByText(/broken\.png: This image is damaged/).waitFor();
    await gallery.setInputFiles(img("huge.png", Buffer.alloc(26 * 1024 * 1024)));
    await page.getByText(/larger than 25 MB/).waitFor();

    // A language file that can't be downloaded fails cleanly and can be retried.
    await context.route("**/ben.traineddata.gz", (r) => r.abort());
    await gallery.setInputFiles(img("short.png", f.short));
    await submit.click();
    await page.getByText("Couldn't download the OCR files").waitFor({ timeout: 60000 });
    assert.equal(await page.getByRole("button", { name: "Continue with extracted text" }).count(), 0);
    await context.unroute("**/ben.traineddata.gz");
    await page.getByRole("button", { name: "Retry failed image" }).click();
    await page.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 60000 });

    // Clipboard blocked: nothing opens, the prompt stays selectable, and there is a link.
    await page.getByRole("button", { name: /ChatGPT/ }).click();
    await page.getByText("didn't allow copying").waitFor();
    assert.equal(external.length, 0);
    assert.match(await page.getByLabel("Prepared prompt").inputValue(), /capital of Japan/);
    assert.equal(await page.getByRole("link", { name: "Open ChatGPT" }).getAttribute("href").then((h) => h.split("?")[0]), "https://chatgpt.com/");

    // Cancel mid-run keeps the images.
    await page.getByRole("button", { name: "New scan" }).click();
    await gallery.setInputFiles([img("a.png", f.bengali), img("b.png", f.english)]);
    await submit.click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("heading", { name: "2 images" }).waitFor();
    assert.ok((await page.getByText("Cancelled").count()) >= 1);

    // Blank page: error, no popup.
    await page.getByRole("button", { name: "Clear All" }).click();
    await gallery.setInputFiles(img("blank.png", f.blank));
    await submit.click();
    await page.getByText("No text was found").waitFor({ timeout: 60000 });
    assert.equal(await page.getByRole("dialog").count(), 0);
    await context.close();
  },

  /** Rotating a sideways page, and reading through a heavy shadow. */
  async images({ open, f }) {
    const { page, context } = await open();
    await page.getByTestId("gallery-input").setInputFiles([img("side.png", f.sideways), img("shadow.png", f.shadow)]);
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Rotate image 1" }).click();
    await page.waitForTimeout(500);
    await page.reload(); // Drafts, order and rotation survive a killed tab.
    await page.getByRole("heading", { name: "2 images" }).waitFor();
    await page.getByRole("button", { name: "Preview image 1" }).click();
    await page.getByRole("heading", { name: "Image 1 of 2" }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Submit" }).click();
    await page.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 90000 });
    const text = await page.locator("#extracted-text").inputValue();
    const split = text.search(/^১/m);
    const [side, shadow] = [similarity(text.slice(0, split), PAGE_2), similarity(text.slice(split), PAGE_1)];
    console.log(`  images: rotated ${(side * 100).toFixed(1)}%, shadowed Bengali ${(shadow * 100).toFixed(1)}%`);
    assert.ok(side > 0.9 && shadow > 0.85, text);
    await context.close();
  },

  /** Upside-down photos are detected and corrected; long prompts fall back to the clipboard. */
  async upsideDown({ open, f }) {
    const { page, context, external } = await open();
    await page.getByTestId("gallery-input").setInputFiles([img("bn.png", f.flippedBengali), img("en.png", f.flippedEnglish)]);
    await page.getByRole("button", { name: "Submit" }).click();
    await page.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 90000 });
    await page.keyboard.press("Escape");
    const area = page.locator("#extracted-text");
    const score = similarity(await area.inputValue(), `${PAGE_1}\n${PAGE_2}`);
    console.log(`  upsideDown: similarity ${(score * 100).toFixed(1)}%`);
    assert.ok(score > 0.9, await area.inputValue());
    await area.fill(PAGE_1.repeat(20));
    await page.getByRole("button", { name: "Research all questions" }).click();
    await page.getByRole("button", { name: /ChatGPT/ }).click();
    await page.getByText(/Paste it into ChatGPT/).waitFor();
    assert.deepEqual(external, ["https://chatgpt.com/"]);
    await context.close();
  },

  /** Two columns, option grids and a facing page; and sideways photos nobody rotated. */
  async layout({ open, f }) {
    const { page, context } = await open();
    const scan = async (name, buffer, truth) => {
      await page.getByTestId("gallery-input").setInputFiles(img(name, buffer));
      await page.getByRole("button", { name: "Submit" }).click();
      await page.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 90000 });
      await page.keyboard.press("Escape");
      const text = await page.locator("#extracted-text").inputValue();
      const score = similarity(text, truth);
      console.log(`  layout: ${name} ${(score * 100).toFixed(1)}%`);
      assert.ok(score > 0.95, `${name}\n${text}`);
      await page.getByRole("button", { name: "New scan" }).click();
    };
    await scan("columns", f.columns, COLUMN_TEXT);
    await scan("turned-90", await sharp(f.english).rotate(90).toBuffer(), PAGE_2);
    await scan("turned-270", await sharp(f.english).rotate(270).toBuffer(), PAGE_2);
    await context.close();
  },

  /** Cropping by drag, on a rotated photo, across a reload, and undoing it. */
  async crop({ open, f }) {
    const { page, context } = await open();
    await page.getByTestId("gallery-input").setInputFiles(img("en.png", f.flippedEnglish));
    await page.getByRole("button", { name: "Rotate image 1" }).click();
    await page.getByRole("button", { name: "Rotate image 1" }).click();
    const openCrop = async () => {
      await page.getByRole("button", { name: "Preview image 1" }).click();
      await page.getByRole("button", { name: "Crop", exact: true }).click();
      await page.getByTestId("crop-frame").waitFor();
    };
    const box = () => page.getByTestId("crop-frame").boundingBox();
    await openCrop();
    const full = await box();
    // Question 3 and its options fill the top 200 of 800 px; drag the top edge below them.
    await page.mouse.move(full.x + full.width / 2, full.y + 2);
    await page.mouse.down();
    await page.mouse.move(full.x + full.width / 2, full.y + 2 + full.height * 0.26, { steps: 5 });
    await page.mouse.up();
    const cut = await box();
    assert.ok(Math.abs((cut.y - full.y) / full.height - 0.26) < 0.02 && Math.abs(cut.y + cut.height - full.y - full.height) < 2);
    await page.screenshot({ path: path.join(results, "crop-mobile.png") });
    await page.getByRole("button", { name: "Apply crop" }).click();
    await page.getByRole("heading", { name: "Image 1 of 1" }).waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(results, "cropped-mobile.png") });
    await page.reload();
    await page.getByRole("button", { name: "Submit" }).click();
    await page.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 90000 });
    await page.keyboard.press("Escape");
    const text = await page.locator("#extracted-text").inputValue();
    assert.ok(similarity(text, PAGE_2.split("\n").slice(2).join("\n")) > 0.9, `only question 4 is read:\n${text}`);

    // Keyboard, Cancel and Reset.
    await page.getByRole("button", { name: "New scan" }).click();
    await page.getByTestId("gallery-input").setInputFiles(img("en.png", f.english));
    await openCrop();
    await page.getByRole("button", { name: "Crop bottom edge" }).focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowUp");
    const [start, shorter] = [full.height, (await box()).height];
    assert.ok(Math.abs(shorter / start - 0.9) < 0.02);
    await page.getByRole("button", { name: "Apply crop" }).click();
    await page.getByRole("button", { name: "Crop", exact: true }).click();
    await page.getByTestId("crop-frame").waitFor();
    assert.ok(Math.abs((await box()).height - shorter) < 2, "earlier crop is remembered");
    await page.getByRole("button", { name: "Reset" }).click();
    assert.ok(Math.abs((await box()).height - start) < 2, "whole photo is still available");
    await page.keyboard.press("Escape");
    await page.getByRole("heading", { name: "Image 1 of 1" }).waitFor();
    await context.close();
  },

  async offline({ open, f }) {
    const { page, context, requests } = await open();
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.getByRole("button", { name: "Settings" }).click();
    const status = page.getByTestId("offline-status");
    await expectSoon(async () => (await status.getAttribute("data-status")) === "not-ready");
    await page.getByRole("button", { name: "Download for offline use" }).click();
    await expectSoon(async () => (await status.getAttribute("data-status")) === "ready", 30000);

    await context.setOffline(true);
    const page2 = await context.newPage();
    await page2.goto(ORIGIN + BASE);
    await page2.getByText("You're offline").waitFor();
    await page2.getByText("Offline OCR ready").waitFor();
    await page2.getByTestId("gallery-input").setInputFiles(img("bn.png", f.bengali));
    await page2.getByRole("button", { name: "Submit" }).click();
    await page2.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 60000 });
    const score = similarity(await page2.locator("#extracted-text").inputValue(), PAGE_1);
    console.log(`  offline: Bengali similarity ${(score * 100).toFixed(1)}%`);
    assert.ok(score > 0.85);
    await page2.getByRole("button", { name: /ChatGPT/ }).click();
    await page2.getByText("ChatGPT needs an internet connection").waitFor();
    assert.deepEqual(requests.filter((u) => !u.startsWith(ORIGIN) && !/^(blob|data):/.test(u)), [], "no third-party requests");
    await context.close();
  },

  async history({ open, f }) {
    const { page, context } = await open();
    await page.getByTestId("gallery-input").setInputFiles(img("short.png", f.short));
    await page.getByRole("button", { name: "Submit" }).click();
    await page.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 60000 });
    await page.keyboard.press("Escape");
    const area = page.locator("#extracted-text");
    await area.fill("1. Edited question?\na) yes\nb) no");
    await page.getByText("7 words · 32 characters").waitFor();
    await page.getByRole("button", { name: "Clear text" }).click();
    assert.equal(await area.inputValue(), "");
    await page.getByRole("button", { name: "Undo" }).click();
    assert.match(await area.inputValue(), /Edited question/);
    await page.waitForTimeout(800);

    await page.getByRole("button", { name: "New scan" }).click();
    await page.reload();
    await page.getByRole("button", { name: "History" }).click();
    const item = page.getByTestId("history-item");
    await item.getByText(/Edited question/).waitFor();
    await page.getByRole("button", { name: /^Rename/ }).click();
    await page.getByLabel("Scan title").fill("BCS practice");
    await page.getByRole("button", { name: "Save" }).click();
    await page.getByLabel("Search history").fill("zzz");
    await page.getByText("No scans match").waitFor();
    await page.getByLabel("Search history").fill("bcs");
    await item.getByText("BCS practice").click();
    assert.match(await area.inputValue(), /Edited question/);

    // Custom prompt template.
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Create custom template" }).click();
    await page.getByLabel("Template name").fill("Mine");
    await page.getByRole("textbox", { name: /^Prompt/ }).fill("Solve: {{question_text}} END");
    await page.getByRole("button", { name: "Save template" }).click();
    assert.equal(await page.getByRole("radio", { name: /Mine/ }).isChecked(), true);
    await page.getByText("Preview generated prompt").click();
    assert.match(await page.getByTestId("prompt-preview").innerText(), /^Solve: 1\. Edited question\?[^]*END$/);
    page.on("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Edit Mine" }).click();
    await page.getByLabel("Template name").fill("Mine 2");
    await page.getByRole("button", { name: "Save template" }).click();
    await page.getByRole("button", { name: "Delete Mine 2" }).click();
    assert.equal(await page.getByRole("radio", { name: /Mine/ }).count(), 0);
    assert.equal(await page.getByRole("radio", { name: /Detailed Explanation/ }).isChecked(), true);

    await page.getByLabel("Dark theme").check();
    await page.screenshot({ path: path.join(results, "settings-dark-mobile.png") });
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), true);
    await page.getByRole("button", { name: "Reset Preferences" }).click();
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), false);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "History" }).click();
    await page.getByRole("button", { name: "Delete BCS practice" }).click();
    await page.getByText("Your scans will appear here").waitFor();
    await page.reload();
    await page.getByRole("button", { name: "History" }).click();
    await page.getByText("Your scans will appear here").waitFor();

    // Only the five most recent scans are kept, both on load and after a new scan.
    const stored = (seed) =>
      page.evaluate(
        (seed) =>
          new Promise((resolve, reject) => {
            const opening = indexedDB.open("question-scanner");
            opening.onerror = () => reject(opening.error);
            opening.onsuccess = () => {
              const db = opening.result;
              const tx = db.transaction("sessions", "readwrite");
              const store = tx.objectStore("sessions");
              for (let i = 1; i <= seed; i++)
                store.put({ id: `s${i}`, title: `Old ${i}`, text: `Text ${i}`, language: "eng", createdAt: i * 1000, updatedAt: i * 1000, promptId: "detailed" });
              const all = store.getAll();
              tx.oncomplete = () => (db.close(), resolve(all.result.map((s) => s.title).sort()));
            };
          }),
        seed,
      );
    await stored(7);
    await page.reload();
    await page.getByRole("button", { name: "History" }).click();
    await item.first().getByText("Old 7").waitFor();
    assert.equal(await item.count(), 5);
    assert.deepEqual(await stored(0), ["Old 3", "Old 4", "Old 5", "Old 6", "Old 7"]);
    await page.keyboard.press("Escape");
    await page.getByTestId("gallery-input").setInputFiles(img("short.png", f.short));
    await page.getByRole("button", { name: "Submit" }).click();
    await page.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 60000 });
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "History" }).click();
    await item.first().getByText(/capital of Japan/).waitFor();
    assert.equal(await item.count(), 5);
    await expectSoon(async () => (await stored(0)).length === 5);
    assert.ok(!(await stored(0)).includes("Old 3"), "oldest scan removed");
    await context.close();
  },

  /** Manifest, installability, hydration, and overflow at common widths. */
  async shell({ open, f }) {
    const { page, context } = await open();
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    const cdp = await context.newCDPSession(page);
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    const real = installabilityErrors.filter((e) => e.errorId !== "in-incognito");
    assert.deepEqual(real, [], "installable");
    const manifest = await cdp.send("Page.getAppManifest");
    assert.deepEqual(manifest.errors, []);

    await page.getByTestId("gallery-input").setInputFiles([
      img("a.png", f.bengali),
      img("b.png", f.english),
      img("c.png", f.shadow),
    ]);
    await page.getByRole("heading", { name: "3 images" }).waitFor();
    for (const [width, height] of [[320, 640], [393, 851], [820, 1180], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflow <= 0, `horizontal overflow of ${overflow}px at ${width}px`);
      await page.screenshot({ path: path.join(results, `home-${width}.png`) });
    }
    await page.getByRole("button", { name: "Submit" }).click();
    await page.getByRole("heading", { name: "Where do you want to research?" }).waitFor({ timeout: 90000 });
    await page.keyboard.press("Escape");
    await page.screenshot({ path: path.join(results, "workspace-1366.png"), fullPage: true });
    await page.setViewportSize({ width: 320, height: 640 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 0, `workspace overflow of ${overflow}px at 320px`);
    await page.screenshot({ path: path.join(results, "workspace-320.png"), fullPage: true });
    await context.close();
  },
};

async function expectSoon(check, timeout = 10000) {
  const end = Date.now() + timeout;
  while (!(await check())) {
    if (Date.now() > end) throw new Error(`Timed out waiting for: ${check}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function main() {
  const wanted = process.argv.slice(2);
  const names = Object.keys(scenarios).filter((n) => !wanted.length || wanted.includes(n));
  assert.ok(names.length, `Unknown scenario. Available: ${Object.keys(scenarios).join(", ")}`);
  await rm(results, { recursive: true, force: true });
  await mkdir(results, { recursive: true });

  const server = spawn(process.execPath, [path.join(root, "scripts/serve.mjs")], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", () => reject(new Error(`Server failed to start on port ${PORT}`)));
  });

  let browser;
  for (const channel of ["chrome", "msedge"]) {
    browser ??= await chromium.launch({ channel }).catch(() => undefined);
  }
  assert.ok(browser, "Install Chrome or Edge to run these tests");

  const failures = [];
  try {
    const f = await makeFixtures(browser);
    const runOne = async (name) => {
      const started = Date.now();
      const problems = [];
      const pages = [];
      const open = async ({ preference, blockAsyncPopups = false, breakClipboard = false } = {}) => {
        const context = await browser.newContext({ viewport: { width: 393, height: 851 }, hasTouch: true });
        await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: ORIGIN });
        const external = [];
        const requests = [];
        context.on("request", (r) => requests.push(r.url()));
        await context.route(/^https:\/\/(chatgpt\.com|gemini\.google\.com|www\.google\.com)\//, (route) => {
          external.push(route.request().url());
          return route.fulfill({ contentType: "text/html", body: "<title>stub</title>" });
        });
        await context.addInitScript(
          ({ preference, blockAsyncPopups, breakClipboard }) => {
            const key = "question-scanner:default-destination";
            if (preference && !localStorage.getItem(key)) {
              localStorage.setItem(key, JSON.stringify({ defaultDestination: preference }));
            }
            if (blockAsyncPopups) {
              // Mimics a popup blocker: window.open works right after a tap, but never after OCR.
              let tapped = 0;
              addEventListener(
                "click",
                (e) => (tapped = e.target.closest("button")?.innerText.trim() === "Submit" ? 0 : Date.now()),
                true,
              );
              const real = window.open.bind(window);
              window.open = (...a) => (Date.now() - tapped < 800 ? real(...a) : null);
            }
            if (breakClipboard) {
              navigator.clipboard.writeText = () => Promise.reject(new DOMException("no", "NotAllowedError"));
              document.execCommand = () => false;
            }
          },
          { preference, blockAsyncPopups, breakClipboard },
        );
        const page = await context.newPage();
        pages.push(page);
        page.setDefaultTimeout(15000);
        // Return to the app after each destination opens; clipboard access needs a focused tab.
        page.on("popup", (tab) => void tab.waitForLoadState().then(() => tab.close()).catch(() => {}));
        page.on("pageerror", (e) => problems.push(String(e)));
        page.on("console", (m) => {
          if (m.type() === "error" && !IGNORED.test(m.text())) problems.push(m.text());
        });
        await page.goto(ORIGIN + BASE);
        return { page, context, external, requests };
      };
      try {
        await scenarios[name]({ open, f });
        assert.deepEqual(problems, [], "no console errors");
        console.log(`PASS ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
      } catch (error) {
        failures.push(name);
        console.log(`FAIL ${name}\n${error.stack}\nconsole: ${problems.join("\n")}`);
        const page = pages.at(-1);
        await page?.screenshot({ path: path.join(results, `fail-${name}.png`) }).catch(() => {});
      }
    };
    const queue = [...names];
    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, names.length) }, async () => {
        for (let name; (name = queue.shift()); ) await runOne(name);
      }),
    );
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures.length ? `\n${failures.length} failed: ${failures.join(", ")}` : `\nAll ${names.length} scenarios passed`);
  process.exitCode = failures.length ? 1 : 0;
}

await main();
