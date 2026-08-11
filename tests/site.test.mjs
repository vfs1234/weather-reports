import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("ships the Yunhou product surface without starter preview markers", async () => {
  const [page, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(page, /云候/);
  assert.match(page, /今日降雨判断/);
  assert.match(page, /地图点选与48小时预报/);
  assert.match(page, /模式云图 · 未来 48h/);
  assert.match(page, /InteractiveMap/);
  assert.match(page, /ForecastChart/);
  assert.match(layout, /官方云图与降雨判断/);
  assert.match(packageJson, /"name": "yunhou-weather"/);
  assert.doesNotMatch(`${page}${layout}`, /codex-preview|SkeletonPreview|Starter Project/);
});
