import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CdpClient,
  attach,
  captureScreenshot,
  clickByMouse,
  createPage,
  evaluate,
  navigate,
  sleep,
  waitFor
} from "./cdp.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extensionDir = path.join(root, "extension");
const fixturesDir = path.join(root, "tests", "fixtures");
const screenshotsDir = path.join(root, "tests", "screenshots");
const downloadsDir = path.join(root, ".test-downloads");
const profileDir = path.join(root, ".test-profile");
const browserPath =
  process.env.ETSD_TEST_CHROME ||
  path.join(root, ".browsers", "chromium-1260", "chrome-win64", "chrome.exe");

fs.mkdirSync(screenshotsDir, { recursive: true });
fs.rmSync(downloadsDir, { recursive: true, force: true });
fs.rmSync(profileDir, { recursive: true, force: true });
fs.mkdirSync(downloadsDir, { recursive: true });
fs.mkdirSync(path.join(profileDir, "Default"), { recursive: true });
fs.writeFileSync(
  path.join(profileDir, "Default", "Preferences"),
  JSON.stringify({
    download: {
      default_directory: downloadsDir,
      prompt_for_download: false,
      directory_upgrade: true
    },
    savefile: { default_directory: downloadsDir },
    profile: { default_content_setting_values: { automatic_downloads: 1 } }
  })
);
assert.ok(
  fs.existsSync(browserPath),
  "缺少测试用 Chromium；请设置 ETSD_TEST_CHROME，或按 README 的「自动化测试」准备浏览器"
);

const PAPER = "2026年九年级英语听说模拟卷";
const RENAMED_PAPER = "2026年5月九年级英语听说模拟卷（一模）";
const SECTION_ORDER = ["模仿朗读", "听选信息1", "听选信息2", "听选信息3", "回答问题", "短文复述"];
const CLASSROOM_PAPER = "2026年5月九年级英语听说模拟卷（课堂讲评）";
const JKPT_PAPER = "2026年高一英语听说模拟卷（智慧平台）";
const REPORT_PAPER = "2026年九年级英语听说模拟卷（分析报告）";
const REPORT_SECTION_ORDER = [
  "模仿朗读",
  "听选信息（1）",
  "听选信息（2）",
  "听选信息（3）",
  "回答问题",
  "短文复述"
];
const phaseLog = [];

function logPhase(message) {
  phaseLog.push(message);
  console.log("[e2e] " + message);
}

function makeWav(seconds = 0.35, frequency = 440, sampleRate = 8000) {
  const samples = Math.floor(seconds * sampleRate);
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i += 1) {
    buffer.writeInt16LE(
      Math.round(Math.sin((2 * Math.PI * frequency * i) / sampleRate) * 9000),
      44 + i * 2
    );
  }
  return buffer;
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const port = probe.address().port;
      probe.close(() => resolve(port));
    });
  });
}

const previewHtml = fs.readFileSync(path.join(fixturesDir, "preview.html"));
const classroomHtml = fs.readFileSync(path.join(fixturesDir, "classroom.html"));
const jkptHtml = fs.readFileSync(path.join(fixturesDir, "jkpt.html"));
const reportHtml = fs.readFileSync(path.join(fixturesDir, "jkpt-report.html"));
const wav = makeWav();
const serverLog = [];

const server = https.createServer(
  {
    key: fs.readFileSync(path.join(fixturesDir, "test-key.pem")),
    cert: fs.readFileSync(path.join(fixturesDir, "test-cert.pem"))
  },
  (request, response) => {
    const url = new URL(request.url, "https://teacher.ets100.com");
    serverLog.push((request.headers.host || "") + url.pathname);
    const sendHtml = (html) => {
      response.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Length": html.length,
        "Cache-Control": "no-store"
      });
      response.end(request.method === "HEAD" ? undefined : html);
    };
    if (url.pathname === "/dist/preview.html") return sendHtml(previewHtml);
    if (url.pathname === "/ets-teacher-classroom/index.html") return sendHtml(classroomHtml);
    if (url.pathname === "/its/" || url.pathname === "/its/index.html") return sendHtml(jkptHtml);
    if (url.pathname === "/analysis/" || url.pathname === "/analysis/index.html") {
      return sendHtml(reportHtml);
    }
    if (url.pathname.startsWith("/mock/audio/")) {
      response.writeHead(200, {
        "Content-Type": "audio/wav",
        "Content-Length": wav.length,
        "Accept-Ranges": "none",
        "Cache-Control": "no-store",
        // 真实站点会用 Content-Disposition 让 Chrome 退回 content.mp3；
        // 必须验证扩展的 onDeterminingFilename 能覆盖它。
        "Content-Disposition": 'attachment; filename="content (server-name).mp3"'
      });
      response.end(request.method === "HEAD" ? undefined : wav);
      return;
    }
    if (url.pathname === "/favicon.ico") {
      response.writeHead(204);
      response.end();
      return;
    }
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("not found");
  }
);

await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolve);
});
const serverPort = server.address().port;
const fixtureUrl = `https://teacher.ets100.com:${serverPort}/dist/preview.html?homework_id=demo-2026`;
const classroomUrl = `https://teacher.ets100.com:${serverPort}/ets-teacher-classroom/index.html?data=demo`;
const jkptUrl = `https://jkpt.koukao.cn:${serverPort}/its/#/exam/preview?paperId=demo&paperSign=sign-demo&paperName=${encodeURIComponent(JKPT_PAPER)}`;
const reportUrl = `https://jkpt.koukao.cn:${serverPort}/analysis/#/exam/reportDetail?taskId=report-demo&sourcePlanType=3`;

let client = null;
let browserProcess = null;
let extensionId = "";
let serviceWorker = null;
let fixturePage = null;
let popupPage = null;
let helpPage = null;
let activeTabId = null;

async function swEval(expression) {
  return evaluate(client, serviceWorker.sessionId, expression);
}

async function pageEval(page, expression) {
  return evaluate(client, page.sessionId, expression);
}

async function clickJs(page, selector, index = 0) {
  return pageEval(
    page,
    `(() => {
      const el = document.querySelectorAll(${JSON.stringify(selector)})[${Number(index)}];
      if (!el) throw new Error("not found: " + ${JSON.stringify(selector)});
      el.click();
      return true;
    })()`
  );
}

async function snapshotState(tabId = activeTabId) {
  const all = await swEval("chrome.storage.session.get(null)");
  const key =
    tabId !== null
      ? "state:" + tabId
      : Object.keys(all).find((entry) => entry.startsWith("state:")) || "";
  const resolvedTabId = tabId !== null ? tabId : key ? Number(key.slice(6)) : null;
  if (activeTabId === null && resolvedTabId !== null) activeTabId = resolvedTabId;
  return { key, tabId: resolvedTabId, state: key ? all[key] || null : null };
}

async function waitForState(predicate, label, timeout = 15000) {
  return waitFor(async () => {
    const snapshot = await snapshotState();
    if (snapshot.state && predicate(snapshot.state, snapshot)) return snapshot;
    return null;
  }, label, timeout);
}

async function searchDownloads() {
  return swEval("chrome.downloads.search({orderBy:['startTime'],limit:100})");
}

async function getSettings() {
  const result = await swEval("chrome.storage.local.get('etsd_settings')");
  return result.etsd_settings || null;
}

function basename(filePath) {
  return String(filePath).replace(/\\/g, "/").split("/").pop();
}

function findStateItem(state, suffix) {
  const item = state.captures.find((entry) => entry.key.endsWith(suffix));
  assert.ok(item, `未找到音频 ${suffix}`);
  return item;
}

async function waitForCaptureDownload(captureKey, label) {
  const snapshot = await waitForState((state) => {
    const item = state.captures.find((entry) => entry.key === captureKey);
    return item && item.downloadState === "done" ? state : null;
  }, label);
  return {
    snapshot,
    item: snapshot.state.captures.find((entry) => entry.key === captureKey)
  };
}

async function findExtensionWorker() {
  const { targetInfos } = await client.send("Target.getTargets");
  const workers = targetInfos.filter(
    (target) => target.type === "service_worker" && target.url.endsWith("/background.js")
  );
  for (const target of workers) {
    const sessionId = await attach(client, target.targetId);
    const name = await evaluate(client, sessionId, "chrome.runtime.getManifest().name").catch(
      () => ""
    );
    if (name.includes("原文音频助手")) {
      return { targetId: target.targetId, sessionId, name, extensionId: new URL(target.url).host };
    }
  }
  return null;
}

async function setInputValue(page, selector, value) {
  await pageEval(
    page,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error("input not found");
      el.focus();
      el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return el.value;
    })()`
  );
}

async function toastText(page) {
  return pageEval(
    page,
    `(() => {
      const host = document.querySelector("#etsd-ui-root");
      const toast = host && host.shadowRoot && host.shadowRoot.querySelector(".etsd-toast.is-visible");
      return toast ? toast.innerText : "";
    })()`
  );
}

async function cardFilenames() {
  return pageEval(
    popupPage,
    'Array.from(document.querySelectorAll(".audio-card")).map(card => ({ title: card.querySelector(".q-title").textContent.trim(), filename: card.querySelector(".filename").textContent }))'
  );
}

try {
  const debugPort = await freePort();
  browserProcess = spawn(
    browserPath,
    [
      "--headless",
      "--no-sandbox",
      "--disable-gpu",
      `--remote-debugging-port=${debugPort}`,
      "--remote-allow-origins=*",
      `--user-data-dir=${profileDir}`,
      `--disable-extensions-except=${extensionDir}`,
      `--load-extension=${extensionDir}`,
      "--ignore-certificate-errors",
      "--host-resolver-rules=MAP teacher.ets100.com 127.0.0.1, MAP jkpt.koukao.cn 127.0.0.1",
      "--no-first-run",
      "--no-default-browser-check",
      "--window-size=1280,900",
      "about:blank"
    ],
    { stdio: "ignore" }
  );
  client = await CdpClient.connect(debugPort);
  serviceWorker = await waitFor(findExtensionWorker, "扩展的 Service Worker", 15000, 250);
  extensionId = serviceWorker.extensionId;
  logPhase(`扩展已加载：${extensionId}`);

  fixturePage = await createPage(client, { url: fixtureUrl, width: 1280, height: 900 });
  const initial = await waitForState(
    (state) => state.captures.length === 6 && state.paperTitle === PAPER,
    "预览页只识别 6 个题目类型的英语原文"
  );
  activeTabId = initial.tabId;
  assert.equal(initial.state.appType, "preview");
  assert.deepEqual(
    initial.state.captures.map((item) => item.section),
    SECTION_ORDER
  );
  assert.equal(initial.state.captures.every((item) => item.kind === "original"), true);
  assert.deepEqual(
    initial.state.captures.map((item) => new URL(item.url).pathname),
    [
      "/mock/audio/read.wav",
      "/mock/audio/listen1.wav",
      "/mock/audio/listen2.wav",
      "/mock/audio/listen3.wav",
      "/mock/audio/respond.wav",
      "/mock/audio/retell.wav"
    ]
  );
  assert.ok(initial.state.ignoredCount >= 3, "应忽略 3 条学生作答录音");
  for (const excluded of [
    "title-ignore",
    "listen1-extra",
    "listen2-extra",
    "askaudio",
    "ref-ignore",
    "retell-sentence",
    "title-ask",
    "full.wav",
    "student-secret"
  ]) {
    assert.equal(
      initial.state.captures.some((item) => item.url.includes(excluded)),
      false,
      `${excluded} 不应入库`
    );
  }
  assert.equal(
    await swEval(`chrome.action.getBadgeText({tabId:${initial.tabId}})`),
    "6"
  );
  logPhase("初始扫描：只保留 6 个题型主录音；题干/标题/分句/全文/学生录音全部排除");

  // 全文音频按钮不再纳入清单，网站原生点击计数应照常加一。
  await clickByMouse(client, fixturePage.sessionId, ".fullaudioDownload");
  await waitFor(
    async () => (await pageEval(fixturePage, "window.nativeFullClicks")) === 1,
    "全文按钮不再被接管"
  );
  assert.equal((await snapshotState()).state.captures.length, 6);

  // 题干 / 答案区语音被点击时只算忽略，不入库。
  const ignoredBeforePrompt = (await snapshotState()).state.ignoredCount;
  await clickByMouse(
    client,
    fixturePage.sessionId,
    '.horn-icon[data-src="/mock/audio/askaudio-listen1.wav"]'
  );
  await waitForState(
    (state) => state.ignoredCount > ignoredBeforePrompt && state.captures.length === 6,
    "题干音频仅计数不入库"
  );
  logPhase("全文按钮、答案区题干音频均被排除且不会新增列表项");

  // 点击「模仿朗读」的原文播放键：提示按题目类型显示，不带题号。
  await clickByMouse(client, fixturePage.sessionId, '.horn-icon[data-src="/mock/audio/read.wav"]');
  await waitFor(
    () =>
      pageEval(fixturePage, 'document.querySelector("#audio").currentSrc.includes("read.wav")'),
    "原文音频进入网站播放器"
  );
  const originalToast = await waitFor(async () => {
    const text = await toastText(fixturePage);
    return text && text.includes("已识别") ? text : null;
  }, "原文识别提示");
  assert.ok(originalToast.includes("原文 · 模仿朗读"));
  assert.equal(/第\d+题/.test(originalToast), false, "提示中不再出现题号");
  const afterPlay = await waitForState(
    (state) => findStateItem(state, "/mock/audio/read.wav").clicked === true,
    "模仿朗读 clicked 状态"
  );
  await captureScreenshot(
    client,
    fixturePage.sessionId,
    path.join(screenshotsDir, "page-toast.png")
  );
  logPhase("页内提示只显示「原文 · 模仿朗读」，不显示题号");

  // 点击网站原下载按钮：强制按我们的命名落盘，覆盖 Content-Disposition。
  await clickByMouse(client, fixturePage.sessionId, ".audio-div .audio-download");
  const readItem = findStateItem(afterPlay.state, "/mock/audio/read.wav");
  const readDone = await waitForCaptureDownload(readItem.key, "模仿朗读下载完成");
  assert.equal(await pageEval(fixturePage, "window.nativeDownloadClicks"), 0);
  const readDownload = (await searchDownloads()).find(
    (entry) => entry.id === readDone.item.downloadId
  );
  assert.ok(readDownload, "下载 API 中应有模仿朗读");
  assert.equal(readDownload.state, "complete");
  assert.equal(readDownload.mime, "audio/wav");
  assert.equal(basename(readDownload.filename), `${PAPER}_模仿朗读_原文.wav`);
  assert.equal(/\bcontent\b/i.test(basename(readDownload.filename)), false, "文件名不能被 content 覆盖");
  assert.ok(fs.existsSync(readDownload.filename), "模仿朗读应真正写入磁盘");
  assert.equal(fs.statSync(readDownload.filename).size, wav.length, "落盘文件大小应与音频一致");
  logPhase("网站原下载按钮被接管，Content-Disposition 未覆盖命名：" + basename(readDownload.filename));

  // 打开弹窗，核对 6 个题目类型、无题号、文件名与隐私提示。
  popupPage = await createPage(client, {
    url: `chrome-extension://${extensionId}/popup/popup.html?tabId=${initial.tabId}`,
    width: 416,
    height: 600
  });
  await waitFor(
    async () => (await pageEval(popupPage, 'document.querySelectorAll(".audio-card").length')) === 6,
    "弹窗加载 6 个题目类型"
  );
  await captureScreenshot(
    client,
    popupPage.sessionId,
    path.join(screenshotsDir, "popup-main.png")
  );
  assert.equal(await pageEval(popupPage, 'document.querySelector("#totalCount").textContent'), "6");
  assert.equal(await pageEval(popupPage, 'document.querySelector("#paperTitle").value'), PAPER);
  let cards = await cardFilenames();
  assert.deepEqual(
    cards.map((card) => card.title),
    SECTION_ORDER
  );
  assert.equal(cards.some((card) => /第\d+题|第\d+小题|第\d+句/.test(card.title)), false);
  assert.equal(
    cards.find((card) => card.title === "模仿朗读").filename,
    `${PAPER}_模仿朗读_原文.wav`
  );
  for (const filename of cards.map((card) => card.filename)) {
    assert.equal(/_第\d+题/.test(filename), false, "文件名不应再包含题号");
  }
  const popupText = await pageEval(popupPage, 'document.querySelector("#app").innerText');
  assert.equal(/student-secret|张三|李四|王五/.test(popupText), false);
  assert.ok(popupText.includes("已自动排除"));
  logPhase("弹窗只展示 6 个题目类型（无题号），并沿用「试卷名_题目类型_原文」命名");

  // 修改试卷名。
  await setInputValue(popupPage, "#paperTitle", RENAMED_PAPER);
  await waitForState(
    (state) => state.paperTitle === RENAMED_PAPER && state.paperTitleOverride === RENAMED_PAPER,
    "修改试卷名已保存"
  );
  await waitFor(async () => {
    const list = await cardFilenames();
    return list.find((card) => card.title === "模仿朗读").filename.startsWith(RENAMED_PAPER + "_")
      ? list
      : null;
  }, "文件名预览跟随试卷名更新");
  await pageEval(popupPage, 'document.querySelector("#paperTitle").blur()');
  logPhase("手动修改试卷名后，文件名预览即时更新");

  // 设置：三种命名预设均不带题号；关闭归档后直接保存到下载目录。
  await clickJs(popupPage, "#settingsBtn");
  await waitFor(
    async () => (await pageEval(popupPage, '!document.querySelector("#settingsView").hidden')) === true,
    "设置页打开"
  );
  assert.deepEqual(
    await pageEval(
      popupPage,
      'Array.from(document.querySelectorAll(".preset-option .preset-name")).map(el => el.textContent)'
    ),
    ["标准命名", "精简命名", "题型优先"]
  );
  await clickJs(popupPage, 'input[name="namingPreset"][value="compact"]');
  await waitFor(async () => (await getSettings())?.namingPreset === "compact", "精简命名设置已保存");
  await waitFor(async () => {
    const preview = await pageEval(popupPage, 'document.querySelector("#previewPath").textContent');
    return preview === `E听说原文/${RENAMED_PAPER}/${RENAMED_PAPER}_模仿朗读.wav` ? preview : null;
  }, "精简命名预览");
  await clickJs(popupPage, "#archiveToggle");
  await waitFor(async () => (await getSettings())?.archiveByPaper === false, "关闭按试卷归档");
  await waitFor(async () => {
    const preview = await pageEval(popupPage, 'document.querySelector("#previewPath").textContent');
    return preview === `${RENAMED_PAPER}_模仿朗读.wav` ? preview : null;
  }, "关闭归档后的文件路径预览");
  await captureScreenshot(
    client,
    popupPage.sessionId,
    path.join(screenshotsDir, "popup-settings.png")
  );
  await clickJs(popupPage, 'input[name="namingPreset"][value="standard"]');
  await clickJs(popupPage, "#archiveToggle");
  await waitFor(async () => {
    const settings = await getSettings();
    return settings?.namingPreset === "standard" && settings?.archiveByPaper === true
      ? settings
      : null;
  }, "恢复标准命名与归档设置");
  await clickJs(popupPage, "#settingsBack");
  await waitFor(
    async () => (await pageEval(popupPage, '!document.querySelector("#mainView").hidden')) === true,
    "返回主界面"
  );
  logPhase("设置页：三种预设与归档开关即时保存，预览均使用题目类型且无题号");

  // 批量下载 6 个题型；再验证落盘文件名和目录。
  await waitFor(async () => {
    const label = await pageEval(popupPage, 'document.querySelector("#downloadAllText").textContent');
    return label === "下载当前列表 · 6 条" ? label : null;
  }, "底部批量下载按钮显示 6 条");
  await clickJs(popupPage, "#downloadAllBtn");
  const bulkDone = await waitForState(
    (state) =>
      state.captures.length === 6 &&
      state.captures.every((item) => item.downloadState === "done"),
    "批量下载全部完成",
    30000
  );
  const allDownloads = await searchDownloads();
  const completed = allDownloads.filter((entry) => entry.state === "complete");
  assert.ok(completed.length >= 7, `预期至少 7 条下载记录（1 条单独 + 6 条批量），实际 ${completed.length}`);
  assert.equal(
    completed.some((entry) => /student|secret|张三|李四|王五|content \(server-name\)/i.test(entry.filename)),
    false
  );
  const renamedDownloads = completed.filter((entry) =>
    basename(entry.filename).startsWith(RENAMED_PAPER + "_")
  );
  const expectedRenamedNames = SECTION_ORDER.map(
    (section) => `${RENAMED_PAPER}_${section}_原文.wav`
  );
  assert.deepEqual(
    [...new Set(renamedDownloads.map((entry) => basename(entry.filename)))].sort(),
    expectedRenamedNames.slice().sort()
  );
  for (const entry of renamedDownloads) {
    assert.equal(entry.error || "", "");
    assert.ok(fs.existsSync(entry.filename), `应存在：${entry.filename}`);
    assert.ok(
      entry.filename.replace(/\\/g, "/").includes("/E听说原文/" + RENAMED_PAPER + "/"),
      "默认归档目录应包含修改后的试卷名"
    );
    assert.equal(fs.statSync(entry.filename).size, wav.length);
  }
  await waitFor(async () => {
    const text = await pageEval(popupPage, 'document.querySelector("#notice").textContent');
    return text && text.includes("已保存 6 条到") && text.includes(RENAMED_PAPER) ? text : null;
  }, "下载完成后提示真实保存目录", 10000);
  await captureScreenshot(
    client,
    popupPage.sessionId,
    path.join(screenshotsDir, "popup-complete.png")
  );
  assert.equal(
    await pageEval(popupPage, 'document.querySelectorAll(".download-button.is-done").length'),
    6
  );
  logPhase("批量下载：6 条题目类型原文真实落盘，文件名/归档目录正确；提示显示保存路径");

  // 未知录音不入库。
  const ignoredBeforeUnknown = bulkDone.state.ignoredCount;
  await clickByMouse(client, fixturePage.sessionId, "#playUnknown");
  await waitForState(
    (state) => state.ignoredCount > ignoredBeforeUnknown && state.captures.length === 6,
    "未知录音仅计数"
  );

  // 学生作答下载仍由网站原生处理，不被插件接管。
  await clickByMouse(client, fixturePage.sessionId, "#studentTrigger");
  await waitFor(
    () =>
      pageEval(
        fixturePage,
        'document.querySelector("#audio").currentSrc.includes("student-secret-3.wav")'
      ),
    "学生录音进入网站播放器"
  );
  await sleep(260);
  await clickByMouse(client, fixturePage.sessionId, ".audio-div .audio-download");
  assert.equal(await pageEval(fixturePage, "window.nativeDownloadClicks"), 1);
  await sleep(350);
  const afterStudent = await snapshotState();
  assert.equal(afterStudent.state.captures.length, 6);
  assert.equal(afterStudent.state.captures.some((item) => item.url.includes("student")), false);
  logPhase("未知录音与学生作答均不入库；学生下载不被接管");

  // 帮助页。
  helpPage = await createPage(client, {
    url: `chrome-extension://${extensionId}/help.html`,
    width: 1200,
    height: 900
  });
  assert.ok((await pageEval(helpPage, 'document.querySelector("h1").innerText')).length > 3);
  assert.ok((await pageEval(helpPage, 'document.querySelectorAll(".faq-list details").length')) >= 7);
  await captureScreenshot(client, helpPage.sessionId, path.join(screenshotsDir, "help.png"));
  logPhase("帮助页加载正常");

  // 课堂讲评：只取 group.audio；questionAudio / modelAudio / feedback.answer 均不入库。
  await navigate(client, fixturePage.sessionId, classroomUrl);
  const classroomState = await waitForState(
    (state) =>
      state.appType === "classroom" &&
      state.captures.length === 1 &&
      state.paperTitle === CLASSROOM_PAPER,
    "课堂讲评只识别 1 条题型主录音"
  );
  assert.equal(findStateItem(classroomState.state, "/classroom-original.wav").section, "听短对话");
  for (const excluded of ["classroom-question.wav", "classroom-model.wav", "classroom-student.wav"]) {
    assert.equal(
      classroomState.state.captures.some((item) => item.url.includes(excluded)),
      false,
      `${excluded} 不应入库`
    );
  }
  const classroomIgnoredBefore = classroomState.state.ignoredCount || 0;
  await clickByMouse(client, fixturePage.sessionId, "#playModelAnswer");
  await waitFor(
    () =>
      pageEval(fixturePage, 'document.querySelector("#player").currentSrc.includes("classroom-model.wav")'),
    "课堂讲评标题/答案音频开始播放"
  );
  await waitForState(
    (state) => state.appType === "classroom" && state.ignoredCount > classroomIgnoredBefore,
    "课堂讲评非主录音仅计数"
  );
  const classroomAfterModel = await snapshotState();
  assert.equal(classroomAfterModel.state.captures.length, 1);
  await clickByMouse(client, fixturePage.sessionId, "#playOriginal");
  await waitFor(
    () =>
      pageEval(fixturePage, 'document.querySelector("#player").currentSrc.includes("classroom-original.wav")'),
    "课堂讲评题型主录音开始播放"
  );
  const classroomToast = await waitFor(async () => {
    const text = await toastText(fixturePage);
    return text && text.includes("原文") && text.includes("听短对话") ? text : null;
  }, "课堂讲评主录音识别提示");
  assert.equal(/第\d+题/.test(classroomToast), false);
  await waitForState(
    (state) => findStateItem(state, "/classroom-original.wav").clicked === true,
    "课堂讲评主录音 clicked 状态"
  );
  await waitFor(async () => {
    const info = await pageEval(
      popupPage,
      '({ total: document.querySelector("#totalCount").textContent, cards: document.querySelectorAll(".audio-card").length, title: document.querySelector("#paperTitle").value, heading: document.querySelector(".q-title").textContent.trim(), filename: document.querySelector(".filename").textContent })'
    );
    return info.total === "1" && info.title === CLASSROOM_PAPER ? info : null;
  }, "弹窗同步课堂讲评清单");
  const classroomCard = await cardFilenames();
  assert.deepEqual(classroomCard, [
    {
      title: "听短对话",
      filename: `${CLASSROOM_PAPER}_听短对话_原文.wav`
    }
  ]);
  await captureScreenshot(
    client,
    popupPage.sessionId,
    path.join(screenshotsDir, "popup-classroom.png")
  );
  logPhase("课堂讲评：只保留 group.audio，标题/答案/学生录音均仅计数不入库");

  // 讯飞英语智慧教学平台（jkpt）：按 .group-audio 的 Vue 实例 URL 采集，按题型去重。
  await navigate(client, fixturePage.sessionId, jkptUrl);
  const jkptState = await waitForState(
    (state) =>
      state.appType === "jkpt" &&
      state.captures.length === 6 &&
      state.paperTitle === JKPT_PAPER,
    "jkpt 预览识别 6 个题型主录音"
  );
  assert.deepEqual(
    jkptState.state.captures.map((item) => item.section),
    SECTION_ORDER
  );
  assert.deepEqual(
    jkptState.state.captures.map((item) => new URL(item.url).pathname),
    [
      "/mock/audio/jk-read.wav",
      "/mock/audio/jk-listen1.wav",
      "/mock/audio/jk-listen2.wav",
      "/mock/audio/jk-listen3.wav",
      "/mock/audio/jk-respond.wav",
      "/mock/audio/jk-retell.wav"
    ]
  );
  for (const excluded of [
    "jk-ignore",
    "jk-listen1-second",
    "jk-title-ignore",
    "jk-ignore-foo"
  ]) {
    assert.equal(
      jkptState.state.captures.some((item) => item.url.includes(excluded)),
      false,
      `${excluded} 不应在 jkpt 清单中`
    );
  }
  assert.ok(jkptState.state.pageKey.startsWith("jkpt:/exam/preview?paperId=demo"));
  await clickByMouse(
    client,
    fixturePage.sessionId,
    '.group-audio[data-audio="/mock/audio/jk-read.wav"] .play-btn'
  );
  const jkptToast = await waitFor(async () => {
    const text = await toastText(fixturePage);
    return text && text.includes("原文") && text.includes("模仿朗读") ? text : null;
  }, "jkpt 原文识别提示");
  assert.equal(/第\d+题/.test(jkptToast), false);
  await waitForState(
    (state) =>
      state.appType === "jkpt" &&
      findStateItem(state, "/mock/audio/jk-read.wav").clicked === true,
    "jkpt 模仿朗读 clicked 状态"
  );
  assert.equal(await pageEval(fixturePage, "window.jkptPlayClicks"), 1);
  await waitFor(async () => {
    const info = await pageEval(
      popupPage,
      '({ total: document.querySelector("#totalCount").textContent, title: document.querySelector("#paperTitle").value, cards: document.querySelectorAll(".audio-card").length })'
    );
    return info.total === "6" && info.cards === 6 && info.title === JKPT_PAPER ? info : null;
  }, "弹窗同步 jkpt 清单");
  const jkptCards = await cardFilenames();
  assert.deepEqual(
    jkptCards.map((card) => card.title),
    SECTION_ORDER
  );
  assert.equal(
    jkptCards.find((card) => card.title === "模仿朗读").filename,
    `${JKPT_PAPER}_模仿朗读_原文.wav`
  );
  await captureScreenshot(
    client,
    popupPage.sessionId,
    path.join(screenshotsDir, "popup-jkpt.png")
  );
  logPhase("jkpt：按 .group-audio Vue 数据识别 6 个题型，忽略标题/题目音频，命名同步");

  // jkpt 模拟考试分析报告：试卷讲解页的主录音来自 ListenContentAndAudio，
  // 模仿朗读走 ReadPassageStandard 的正文 .audio-box；同一题型的多段主录音
  // 必须全部保留，并用（1）（2）…区分，同时清理分值、节次和顶层大标题。
  await navigate(client, fixturePage.sessionId, reportUrl);
  const reportState = await waitForState(
    (state) =>
      state.appType === "jkpt" &&
      state.captures.length === 6 &&
      state.paperTitle === REPORT_PAPER,
    "分析报告试卷讲解页识别模仿朗读、3 段听选信息、回答问题、短文复述"
  );
  assert.deepEqual(
    reportState.state.captures.map((item) => item.section),
    REPORT_SECTION_ORDER
  );
  for (const label of REPORT_SECTION_ORDER) {
    assert.equal(/[（(]?\d+(?:\.\d+)?\s*分|[×xX*=]|信息获取|^第.+节/.test(label), false, `报告页标签不应残留分值/节次/大标题：${label}`);
  }
  assert.deepEqual(
    reportState.state.captures.map((item) => new URL(item.url).pathname),
    [
      "/mock/audio/report-read.wav",
      "/mock/audio/report-listen1.wav",
      "/mock/audio/report-listen2.wav",
      "/mock/audio/report-listen3.wav",
      "/mock/audio/report-respond.wav",
      "/mock/audio/report-retell.wav"
    ]
  );
  for (const excluded of [
    "report-question-ignore",
    "report-prompt-ignore",
    "report-student-secret",
    "report-ask-ignore"
  ]) {
    assert.equal(
      reportState.state.captures.some((item) => item.url.includes(excluded)),
      false,
      `${excluded} 不应进入报告页清单`
    );
  }
  await waitFor(async () => {
    const info = await pageEval(
      popupPage,
      '({ total: document.querySelector("#totalCount").textContent, title: document.querySelector("#paperTitle").value, cards: document.querySelectorAll(".audio-card").length })'
    );
    return info.total === "6" && info.cards === 6 && info.title === REPORT_PAPER ? info : null;
  }, "弹窗同步分析报告页清单");
  const reportCards = await cardFilenames();
  assert.deepEqual(
    reportCards.map((card) => card.title),
    REPORT_SECTION_ORDER
  );
  assert.equal(
    reportCards.find((card) => card.title === "模仿朗读").filename,
    `${REPORT_PAPER}_模仿朗读_原文.wav`
  );
  assert.equal(
    reportCards.find((card) => card.title === "听选信息（2）").filename,
    `${REPORT_PAPER}_听选信息（2）_原文.wav`
  );
  await clickByMouse(
    client,
    fixturePage.sessionId,
    '.audio-bar-wrap[data-audio="/mock/audio/report-read.wav"] .play-btn'
  );
  const reportToast = await waitFor(async () => {
    const text = await toastText(fixturePage);
    return text && text.includes("原文") && text.includes("模仿朗读") ? text : null;
  }, "分析报告页原文识别提示");
  assert.equal(/第\d+题/.test(reportToast), false);
  await waitForState(
    (state) =>
      state.appType === "jkpt" &&
      findStateItem(state, "/mock/audio/report-read.wav").clicked === true,
    "分析报告页模仿朗读 clicked 状态"
  );
  assert.equal(await pageEval(fixturePage, "window.reportPlayClicks"), 1);
  await waitFor(async () => {
    const text = await pageEval(popupPage, "document.body.innerText");
    return text.includes("已捕获") ? null : true;
  }, "弹窗不再显示“已捕获”文字");
  await captureScreenshot(
    client,
    popupPage.sessionId,
    path.join(screenshotsDir, "popup-report.png")
  );
  logPhase("jkpt /analysis 报告讲解页：补齐模仿朗读与听选信息（1/2/3），清理分值/节次/大标题并去除“已捕获”");

  console.log("\n[e2e] PASS");
  console.log(
    JSON.stringify(
      {
        extensionId,
        serverRequests: serverLog.length,
        completedDownloads: completed.length,
        snapshots: phaseLog
      },
      null,
      2
    )
  );
} catch (error) {
  console.error("\n[e2e] FAIL: " + error.stack);
  for (const [name, page] of [
    ["e2e-failure-page.png", fixturePage],
    ["e2e-failure-popup.png", popupPage],
    ["e2e-failure-help.png", helpPage]
  ]) {
    if (!page || !client) continue;
    try {
      await captureScreenshot(client, page.sessionId, path.join(screenshotsDir, name));
    } catch {}
  }
  try {
    console.error("state:", JSON.stringify((await snapshotState()).state, null, 2).slice(0, 5000));
    console.error("downloads:", JSON.stringify(await searchDownloads(), null, 2).slice(0, 5000));
    console.error("server log tail:", JSON.stringify(serverLog.slice(-20)));
  } catch {}
  process.exitCode = 1;
} finally {
  if (client) {
    await client.send("Browser.close").catch(() => {});
    client.close();
  }
  if (browserProcess && browserProcess.exitCode === null) {
    await sleep(300);
    if (browserProcess.exitCode === null) browserProcess.kill();
  }
  await new Promise((resolve) => server.close(resolve));
}
