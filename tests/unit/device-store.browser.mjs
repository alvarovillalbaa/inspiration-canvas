// Node 22.13+ and Playwright Chromium. Isolated storage tests, no application mock.
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { test } from "node:test";

const { chromium } = createRequire(import.meta.url)("playwright");
const origin = "https://canvas.test";
const sources = new Map();
for (const name of ["temp-store", "device-store"]) {
  const file = new URL(`../../lib/canvas/${name}.ts`, import.meta.url);
  sources.set("/" + name, stripTypeScriptTypes(await readFile(file, "utf8")));
}

test("device canvas persistence, isolation and conflicts", async t => {
  const browser = await chromium.launch({ executablePath: process.env.CANVAS_CHROMIUM || undefined });
  t.after(() => browser.close());
  const context = await browser.newContext();
  async function load(profile) {
    const page = await profile.newPage();
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html>" });
      const js = sources.get(url.pathname);
      return js ? route.fulfill({ contentType: "text/javascript", body: js }) : route.abort();
    });
    await page.goto(origin);
    return page;
  }
  const page = await load(context);
  const { a, b } = await page.evaluate(async () => {
    const db = await import("/device-store");
    const temp = await import("/temp-store");
    const a = await db.createDeviceCanvas("A");
    const file = new File(["authored video fixture"], "clip.webm", { type: "video/webm" });
    let state = await temp.addTempFilesToCanvas(await db.openDeviceCanvas(a), [file]);
    state = await db.commitDeviceCanvas(state);
    state = temp.updateTempMediaItems(state, rows => rows.map(row => ({ ...row,
      x: 117, category: "Architecture", tagsJson: ["warm"], cropJson: { x: 0.1, y: 0, width: 0.8, height: 1 },
    })));
    state = temp.addTempComment(state, state.mediaItems[0].id, "Keep this").state;
    await db.commitDeviceCanvas(state);
    const b = await db.createDeviceCanvas("B");
    return { a, b };
  });
  assert.notEqual(a, b);

  await t.test("reload after five hours keeps media, metadata, crop and comments", async () => {
    await page.reload();
    const actual = await page.evaluate(async id => {
      const db = await import("/device-store");
      const now = Date.now();
      Date.now = () => now + 5 * 3600000;
      const previous = db.selectedDeviceCanvas("");
      const state = await db.openDeviceCanvas(db.selectedDeviceCanvas("?canvas=" + id));
      const [item] = state.mediaItems;
      const blob = state.device.originals.get(item.storageKey);
      return [previous, db.selectedDeviceCanvas(""), db.deviceCanvases().map(c => Object.keys(c).sort()),
        state.canvas.name, item.x, item.category, item.tagsJson, item.cropJson.width,
        state.commentsByMediaId[item.id][0].body, await blob.text(), item.url.startsWith("blob:"),
        localStorage.getItem("inspiration-canvas:temporary-state")];
    }, a);
    assert.deepEqual(actual, [b, a, [["id", "name"], ["id", "name"]], "A", 117, "Architecture", ["warm"], 0.8,
      "Keep this", "authored video fixture", true, null]);
  });

  await t.test("another profile, wrong grant and missing grant fail closed", async () => {
    const foreign = await load(await browser.newContext());
    await assert.rejects(foreign.evaluate(async id => (await import("/device-store")).openDeviceCanvas(id), a), /Cannot open/);
    const checks = await page.evaluate(async ({ a, b }) => {
      const db = await import("/device-store");
      const key = "inspiration-canvas:grant:v1:";
      const original = localStorage.getItem(key + a);
      const blocked = async () => {
        try { await db.openDeviceCanvas(a); return false; } catch { return true; }
      };
      localStorage.setItem(key + a, localStorage.getItem(key + b));
      const wrong = await blocked();
      localStorage.removeItem(key + a);
      const missing = await blocked();
      localStorage.setItem(key + a, original);
      return [wrong, missing, (await db.openDeviceCanvas(b)).mediaItems.length, db.deviceCanvases().length];
    }, { a, b });
    assert.deepEqual(checks, [true, true, 0, 2]);
  });

  await t.test("a stale write loses no committed edits and deletion is scoped", async () => {
    const checks = await page.evaluate(async id => {
      const db = await import("/device-store");
      const temp = await import("/temp-store");
      const first = await db.openDeviceCanvas(id);
      const stale = await db.openDeviceCanvas(id);
      const mediaId = first.mediaItems[0].id;
      await db.commitDeviceCanvas(temp.addTempComment(first, mediaId, "Newer").state);
      let blocked = false;
      try { await db.commitDeviceCanvas(await temp.deleteTempMedia(stale, [mediaId])); }
      catch (error) { blocked = error.message.includes("Another edit"); }
      const latest = await db.openDeviceCanvas(id);
      await db.commitDeviceCanvas(await temp.deleteTempMedia(latest, [mediaId]));
      const after = await db.openDeviceCanvas(id);
      return [blocked, latest.commentsByMediaId[mediaId].length, latest.device.originals.size,
        after.device.originals.size, after.mediaItems.length, Object.keys(after.commentsByMediaId).length];
    }, a);
    assert.deepEqual(checks, [true, 2, 1, 0, 0, 0]);
  });

  await t.test("copy outlives temporary cleanup and denied storage leaves existing work intact", async () => {
    const checks = await page.evaluate(async () => {
      const db = await import("/device-store");
      const temp = await import("/temp-store");
      const file = new File(["copy fixture"], "copy.webm", { type: "video/webm" });
      const before = await temp.addTempFilesToCanvas(temp.createEmptyTempCanvasState(), [file]);
      const copyId = await db.createDeviceCanvas("Copy", before);
      const intact = (await temp.loadTempCanvasState()).mediaItems.length;
      await temp.clearTempCanvasState();
      const saved = await db.openDeviceCanvas(copyId);
      const original = Storage.prototype.setItem;
      let failed = false;
      try {
        Storage.prototype.setItem = () => { throw new DOMException("Quota", "QuotaExceededError"); };
        await db.createDeviceCanvas("Denied");
      } catch { failed = true; }
      finally { Storage.prototype.setItem = original; }
      return [intact, failed, db.selectedDeviceCanvas(""), copyId, db.deviceCanvases().length,
        await saved.device.originals.get(saved.mediaItems[0].storageKey).text()];
    });
    assert.deepEqual(checks, [1, true, checks[3], checks[3], 3, "copy fixture"]);
  });
});
