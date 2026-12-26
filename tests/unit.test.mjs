import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const naming = require(path.join(root, "extension/shared/naming.js"));

const PAPER = "2026年九年级英语听说模拟卷";
const baseItem = {
  kind: "original",
  typeLabel: "原文",
  section: "听选信息1",
  url: "https://cdn.example.test/audio/resource.wav?sign=abc"
};

test("standard naming follows 试卷名 + 题目类型 + 原文 (no question numbers)", () => {
  assert.equal(
    naming.filenameFor(baseItem, { paperTitle: PAPER, namingPreset: "standard" }),
    `${PAPER}_听选信息1_原文.wav`
  );
});

test("compact and type-first presets remain readable", () => {
  assert.equal(
    naming.filenameFor(baseItem, { paperTitle: PAPER, namingPreset: "compact" }),
    `${PAPER}_听选信息1.wav`
  );
  assert.equal(
    naming.filenameFor(baseItem, { paperTitle: PAPER, namingPreset: "typeFirst" }),
    `听选信息1_原文_${PAPER}.wav`
  );
});

test("full audio and missing question numbers are handled without dangling separators", () => {
  assert.equal(
    naming.filenameFor(
      { kind: "full", section: "", url: "https://cdn.example.test/full.mp3" },
      { paperTitle: "模拟卷", namingPreset: "standard" }
    ),
    "模拟卷_全文音频.mp3"
  );
  assert.equal(
    naming.filenameFor(
      { kind: "original", section: "", url: "https://cdn.example.test/a.mp3" },
      { paperTitle: "模拟卷", namingPreset: "standard" }
    ),
    "模拟卷_原文.mp3"
  );
});

test("old sub-question and sentence numbers never leak into the new filenames", () => {
  assert.equal(
    naming.filenameFor(
      { ...baseItem, questionNumber: "3", subNumber: "2", sentenceNo: "4" },
      { paperTitle: "模拟卷", namingPreset: "standard" }
    ),
    "模拟卷_听选信息1_原文.wav"
  );
});

test("Windows-invalid characters and path traversal are removed from filename segments", () => {
  const filename = naming.filenameFor(baseItem, {
    paperTitle: ' ../试卷:A/B\\C?*"<>|  ',
    namingPreset: "standard"
  });
  assert.equal(filename.includes("/"), false);
  assert.equal(filename.includes("\\"), false);
  assert.equal(/[<>:"?*|]/.test(filename), false);
  assert.equal(filename, "试卷 A B C_听选信息1_原文.wav");
  assert.equal(naming.safeSegment("CON"), "_CON");
});

test("download path optionally archives by paper and always stays within E听说原文", () => {
  assert.equal(
    naming.downloadPathFor(baseItem, {
      paperTitle: "模拟卷/一模",
      namingPreset: "standard",
      archiveByPaper: true
    }),
    "E听说原文/模拟卷 一模/模拟卷 一模_听选信息1_原文.wav"
  );
  assert.equal(
    naming.downloadPathFor(baseItem, {
      paperTitle: "模拟卷",
      namingPreset: "standard",
      archiveByPaper: false
    }),
    "模拟卷_听选信息1_原文.wav"
  );
});

test("long paper titles are shortened without losing the section and original type", () => {
  const long = "超长试卷标题".repeat(50);
  for (const preset of ["standard", "compact", "typeFirst"]) {
    const filename = naming.filenameFor(baseItem, { paperTitle: long, namingPreset: preset });
    assert.ok(naming.utf8Length(filename) <= 168, `${preset}: ${naming.utf8Length(filename)} bytes`);
    assert.ok(filename.endsWith(".wav"));
    if (preset !== "compact") assert.ok(filename.includes("原文"));
    if (preset === "typeFirst") {
      assert.ok(filename.startsWith("听选信息1_原文_"));
    } else {
      assert.ok(filename.includes("听选信息1"));
    }
    assert.equal(filename.includes("第3题"), false);
  }
  const ascii = naming.filenameFor(baseItem, {
    paperTitle: "a".repeat(500),
    namingPreset: "standard"
  });
  assert.ok(ascii.endsWith("_听选信息1_原文.wav"));
});

test("file extensions are inferred from the URL and audio types get sane defaults", () => {
  assert.equal(naming.extensionOf("https://cdn.example.test/a.M4A?x=1#y"), "m4a");
  assert.equal(naming.extensionOf("https://cdn.example.test/stream?id=3"), "mp3");
  assert.equal(naming.extensionOf("https://cdn.example.test/a.mp3.jpg?x=1"), "mp3");
});

test("audio key ignores signed query strings and fragments", () => {
  assert.equal(
    naming.candidateKey("https://cdn.example.test/a/b.mp3?token=1#part"),
    "https://cdn.example.test/a/b.mp3"
  );
  assert.equal(
    naming.candidateKey("https://cdn.example.test/a/b.mp3?token=2"),
    "https://cdn.example.test/a/b.mp3"
  );
});

test("duplicate audio URLs keep the stronger classification and OR the captured flag", () => {
  const original = {
    key: "https://cdn.example.test/a.mp3",
    url: "https://cdn.example.test/a.mp3?old=1",
    kind: "original",
    typeLabel: "原文",
    section: "听短文",
    questionNumber: "3",
    clicked: true,
    sequence: 4,
    firstSeen: 100
  };
  const answer = {
    key: original.key,
    url: "https://cdn.example.test/a.mp3?new=1",
    kind: "answer",
    typeLabel: "参考答案",
    section: "",
    questionNumber: "",
    clicked: false,
    sequence: 1,
    firstSeen: 200
  };
  const merged = naming.mergeCandidate(original, answer);
  assert.equal(merged.kind, "answer");
  assert.equal(merged.typeLabel, "参考答案");
  assert.equal(merged.section, "听短文");
  assert.equal(merged.questionNumber, "3");
  assert.equal(merged.clicked, true);
  assert.equal(merged.sequence, 1);
  assert.equal(merged.firstSeen, 100);
});

test("the same raw audio reused for several sentences is not mislabeled as one sentence", () => {
  const first = { ...baseItem, key: naming.candidateKey(baseItem.url), sentenceNo: "1" };
  const second = { ...baseItem, key: naming.candidateKey(baseItem.url), sentenceNo: "2" };
  assert.equal(naming.mergeCandidate(first, second).sentenceNo, "");
});

test("manifest scopes content scripts to the two supported portals", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "extension/manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.host_permissions.slice().sort(), [
    "https://jkpt.koukao.cn/analysis/*",
    "https://jkpt.koukao.cn/its/*",
    "https://teacher.ets100.com/*"
  ]);
  assert.deepEqual([...manifest.permissions].sort(), ["downloads", "storage"]);
  const scripts = manifest.content_scripts.flatMap((entry) => entry.js);
  assert.ok(scripts.includes("content/page-bridge.js"));
  assert.ok(scripts.includes("content/jkpt-bridge.js"));
  assert.ok(scripts.includes("content/content.js"));
  const isolated = manifest.content_scripts.filter((entry) =>
    entry.js.includes("content/content.js")
  );
  assert.deepEqual(
    [...new Set(isolated.flatMap((entry) => entry.matches))].sort(),
    [
      "https://jkpt.koukao.cn/analysis/*",
      "https://jkpt.koukao.cn/its/*",
      "https://teacher.ets100.com/*"
    ]
  );
});

test("every extension reference in popup and help HTML exists locally", () => {
  const htmlFiles = [
    path.join(root, "extension/popup/popup.html"),
    path.join(root, "extension/help.html")
  ];
  for (const htmlFile of htmlFiles) {
    const html = fs.readFileSync(htmlFile, "utf8");
    const dir = path.dirname(htmlFile);
    for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const ref = match[1];
      if (/^https?:/.test(ref) || ref.startsWith("#")) continue;
      assert.ok(fs.existsSync(path.resolve(dir, ref)), `${path.basename(htmlFile)} -> ${ref}`);
    }
  }
});
