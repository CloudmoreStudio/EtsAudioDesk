"use strict";

importScripts("shared/naming.js");

const Naming = self.EtsdNaming;
const STATE_PREFIX = "state:";
const DOWNLOAD_PREFIX = "download:";
const SETTINGS_KEY = "etsd_settings";
const DEFAULT_SETTINGS = Object.freeze({
  namingPreset: "standard",
  archiveByPaper: true
});

const downloadingTabs = new Set();
const pendingDownloadNames = [];
let stateQueue = Promise.resolve();

function enqueueState(task) {
  const result = stateQueue.then(task, task);
  stateQueue = result.catch(function () {});
  return result;
}

function clean(value, maxLength) {
  const text = value === null || value === undefined ? "" : String(value).replace(/\s+/g, " ").trim();
  return maxLength ? text.slice(0, maxLength) : text;
}

function stateKey(tabId) {
  return STATE_PREFIX + Number(tabId);
}

function normalizeSettings(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    namingPreset: Object.prototype.hasOwnProperty.call(Naming.PRESETS, source.namingPreset)
      ? source.namingPreset
      : DEFAULT_SETTINGS.namingPreset,
    archiveByPaper:
      typeof source.archiveByPaper === "boolean"
        ? source.archiveByPaper
        : DEFAULT_SETTINGS.archiveByPaper
  };
}

async function getSettings() {
  try {
    const stored = await chrome.storage.local.get(SETTINGS_KEY);
    return normalizeSettings(stored[SETTINGS_KEY]);
  } catch (error) {
    return { ...DEFAULT_SETTINGS };
  }
}

async function getState(tabId) {
  if (!Number.isInteger(Number(tabId))) return null;
  const key = stateKey(tabId);
  try {
    const stored = await chrome.storage.session.get(key);
    return stored[key] || null;
  } catch (error) {
    return null;
  }
}

async function saveState(tabId, state) {
  const key = stateKey(tabId);
  await chrome.storage.session.set({ [key]: state });
}

async function removeState(tabId) {
  const key = stateKey(tabId);
  try {
    await chrome.storage.session.remove(key);
  } catch (error) {
    // 标签页可能已关闭。
  }
}

function blankState(info) {
  const now = Date.now();
  return {
    appType: clean(info.appType, 24) || "teacher",
    pageKey: clean(info.pageKey, 600),
    pageUrl: clean(info.pageUrl, 500),
    pageTitle: clean(info.pageTitle, 180),
    paperTitleAuto: "",
    paperTitleOverride: "",
    paperTitle: "",
    captures: [],
    ignoredCount: 0,
    createdAt: now,
    updatedAt: now
  };
}

function sanitizeCandidate(raw) {
  if (!raw || typeof raw !== "object") return null;
  const url = clean(raw.url, 4096);
  if (!/^https?:\/\//i.test(url)) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch (error) {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const kind = ["original", "answer", "full", "question"].includes(raw.kind)
    ? raw.kind
    : "original";
  const key = Naming.candidateKey(url);
  if (!key) return null;
  return {
    key: key,
    url: url,
    kind: kind,
    typeLabel: Naming.kindLabel(kind, clean(raw.typeLabel, 32)),
    section: clean(raw.section, 80),
    questionNumber: Naming.normalizeNumber(raw.questionNumber),
    subNumber: Naming.normalizeNumber(raw.subNumber),
    sentenceNo: Naming.normalizeNumber(raw.sentenceNo),
    context: clean(raw.context, 160),
    source: ["classroom", "jkpt", "jkpt-report"].includes(raw.source) ? raw.source : "dom",
    pageType: clean(raw.pageType, 24) || "teacher",
    firstSeen: Number(raw.firstSeen) || Date.now(),
    sequence: Number.isFinite(Number(raw.sequence)) ? Number(raw.sequence) : 0,
    clicked: Boolean(raw.clicked),
    downloadState: "",
    downloadId: null,
    downloadError: "",
    downloadedAt: 0
  };
}

function copyDownloadFields(from, to) {
  if (!from || !to) return to;
  ["downloadState", "downloadId", "downloadError", "downloadedAt"].forEach(function (field) {
    if (from[field] !== undefined) to[field] = from[field];
  });
  return to;
}

async function updateBadge(tabId, state) {
  const count = state && Array.isArray(state.captures) ? state.captures.length : 0;
  try {
    await chrome.action.setBadgeBackgroundColor({ color: "#0E8F7B" });
    await chrome.action.setBadgeText({
      tabId: Number(tabId),
      text: count > 0 ? (count > 99 ? "99+" : String(count)) : ""
    });
    await chrome.action.setTitle({
      tabId: Number(tabId),
      title: count > 0 ? "E听说原文音频助手 · 已发现 " + count + " 条原文 / 参考答案音频" : "E听说 · 原文音频助手"
    });
  } catch (error) {
    // 标签页关闭或尚未就绪时忽略徽标错误。
  }
}

async function clearTabState(tabId) {
  await removeState(tabId);
  try {
    await chrome.action.setBadgeText({ tabId: Number(tabId), text: "" });
  } catch (error) {
    // 标签页关闭后忽略。
  }
}

function paperIdentityChanged(existing, nextPageKey) {
  if (!existing) return false;
  if (!nextPageKey || !existing.pageKey) return false;
  return existing.pageKey !== nextPageKey;
}

async function applySync(tabId, incoming) {
  return enqueueState(async function () {
    let state = await getState(tabId);
    const pageKey = clean(incoming.pageKey, 600);
    const pageUrl = clean(incoming.pageUrl, 500);
    const appType = clean(incoming.appType, 24) || "teacher";
    const pageTitle = clean(incoming.pageTitle, 180);

    if (!state || paperIdentityChanged(state, pageKey)) {
      state = blankState({ appType, pageKey, pageUrl, pageTitle });
    } else {
      if (pageKey) state.pageKey = pageKey;
      state.appType = appType;
      if (pageUrl) state.pageUrl = pageUrl;
      state.pageTitle = pageTitle;
    }

    const autoTitle = clean(incoming.paperTitleAuto, 120);
    if (autoTitle) state.paperTitleAuto = autoTitle;
    if (!state.paperTitleOverride) {
      state.paperTitle = state.paperTitleAuto || state.paperTitle || "";
    } else if (!state.paperTitle) {
      state.paperTitle = state.paperTitleOverride;
    }

    const byKey = new Map();
    state.captures.forEach(function (candidate) {
      byKey.set(candidate.key, candidate);
    });
    const incomingList = Array.isArray(incoming.candidates) ? incoming.candidates : [];
    incomingList.forEach(function (raw) {
      const next = sanitizeCandidate(raw);
      if (!next) return;
      const previous = byKey.get(next.key);
      if (!previous) {
        byKey.set(next.key, next);
        return;
      }
      const merged = Naming.mergeCandidate(previous, next);
      merged.url = next.url || merged.url;
      if (next.source === "jkpt-report") {
        // 报告页的录音会随着分组加载出现序号（听选信息（1）/（2）/（3））；
        // 用最新快照的题型名与顺序，避免先返回的第一条一直停留在旧标签。
        merged.section = next.section || merged.section;
        merged.sequence = next.sequence;
      } else {
        merged.sequence = previous.sequence;
      }
      merged.firstSeen = previous.firstSeen || next.firstSeen;
      merged.clicked = Boolean(previous.clicked || next.clicked);
      copyDownloadFields(previous, merged);
      byKey.set(next.key, merged);
    });

    state.captures = Array.from(byKey.values()).sort(function (a, b) {
      return (Number(a.sequence) || 0) - (Number(b.sequence) || 0);
    });
    state.ignoredCount = Math.max(
      Number(state.ignoredCount) || 0,
      Number(incoming.ignoredCount) || 0
    );
    state.updatedAt = Date.now();
    await saveState(tabId, state);
    await updateBadge(tabId, state);
    return state;
  });
}

async function updatePaperTitle(tabId, title) {
  return enqueueState(async function () {
    const state = await getState(tabId);
    if (!state) return null;
    const override = clean(title, 120);
    state.paperTitleOverride = override;
    state.paperTitle = override || state.paperTitleAuto || "";
    state.updatedAt = Date.now();
    await saveState(tabId, state);
    await updateBadge(tabId, state);
    return state;
  });
}

function downloadErrorMessage(code) {
  switch (code) {
    case "SERVER_FORBIDDEN":
      return "服务器拒绝访问（403），请刷新试卷页面后重试";
    case "SERVER_UNAUTHORIZED":
      return "登录状态失效，请重新登录教师端";
    case "SERVER_FAILED":
      return "服务器暂时无法提供该音频，请稍后重试";
    case "NETWORK_FAILED":
    case "NETWORK_TIMEOUT":
      return "网络异常，请检查网络后重试";
    case "FILE_NO_SPACE":
      return "磁盘空间不足";
    case "USER_CANCELED":
      return "下载已取消";
    case "FILE_ACCESS_DENIED":
      return "无法写入下载文件夹，请检查权限";
    default:
      return "下载中断" + (code ? "（" + code + "）" : "") + "，请稍后重试";
  }
}

function downloadUrlKey(url) {
  try {
    const parsed = new URL(url);
    return parsed.origin + parsed.pathname;
  } catch (error) {
    return String(url || "").split("#")[0].split("?")[0];
  }
}

function startDownload(options) {
  // 网站的 Content-Disposition 可能把 downloads.download 的 filename 覆盖成
  // content.mp3；注册 onDeterminingFilename 后在其回调里强制我们生成的路径。
  const pending = {
    url: options.url,
    urlKey: downloadUrlKey(options.url),
    filename: options.filename,
    conflictAction: options.conflictAction || "uniquify",
    createdAt: Date.now()
  };
  pendingDownloadNames.push(pending);
  return new Promise(function (resolve, reject) {
    try {
      chrome.downloads.download(options, function (downloadId) {
        const error = chrome.runtime.lastError;
        if (error) {
          const pendingIndex = pendingDownloadNames.indexOf(pending);
          if (pendingIndex !== -1) pendingDownloadNames.splice(pendingIndex, 1);
          reject(new Error(error.message || "下载未启动"));
          return;
        }
        if (typeof downloadId !== "number") {
          const pendingIndex = pendingDownloadNames.indexOf(pending);
          if (pendingIndex !== -1) pendingDownloadNames.splice(pendingIndex, 1);
          reject(new Error("下载未启动"));
          return;
        }
        resolve(downloadId);
      });
    } catch (error) {
      reject(error);
    }
  });
}

chrome.downloads.onDeterminingFilename.addListener(function (item, suggest) {
  const now = Date.now();
  for (let i = pendingDownloadNames.length - 1; i >= 0; i -= 1) {
    if (now - pendingDownloadNames[i].createdAt > 60000) pendingDownloadNames.splice(i, 1);
  }
  const itemKeys = [downloadUrlKey(item.url || ""), downloadUrlKey(item.finalUrl || "")];
  const index = pendingDownloadNames.findIndex(function (entry) {
    return itemKeys.indexOf(entry.urlKey) !== -1;
  });
  if (index !== -1) {
    const entry = pendingDownloadNames.splice(index, 1)[0];
    try {
      suggest({ filename: entry.filename, conflictAction: entry.conflictAction });
      return;
    } catch (error) {
      // 若 suggest 参数被系统拒绝，退回到接受当前建议，避免下载挂起。
    }
  }
  // 非本扩展发起的下载也要明确接受当前文件名，否则会一直等待决定。
  try {
    suggest();
  } catch (error) {}
});

async function mutateCapture(tabId, key, patch) {
  return enqueueState(async function () {
    const state = await getState(tabId);
    if (!state) return null;
    const item = state.captures.find(function (entry) {
      return entry.key === key;
    });
    if (!item) return state;
    Object.assign(item, patch);
    state.updatedAt = Date.now();
    await saveState(tabId, state);
    await updateBadge(tabId, state);
    return state;
  });
}

async function finishTrackedDownload(downloadId, terminalState, errorCode) {
  const mappingKey = DOWNLOAD_PREFIX + downloadId;
  let mapping = null;
  try {
    const stored = await chrome.storage.session.get(mappingKey);
    mapping = stored[mappingKey] || null;
  } catch (error) {
    return;
  }
  if (!mapping) return;
  try {
    await chrome.storage.session.remove(mappingKey);
  } catch (error) {}
  await enqueueState(async function () {
    const state = await getState(mapping.tabId);
    if (!state) return;
    const item = state.captures.find(function (entry) {
      return entry.key === mapping.key;
    });
    if (!item || item.downloadId !== downloadId) return;
    if (terminalState === "complete") {
      item.downloadState = "done";
      item.downloadError = "";
      item.downloadedAt = Date.now();
    } else {
      item.downloadState = "error";
      item.downloadError = downloadErrorMessage(errorCode);
    }
    state.updatedAt = Date.now();
    await saveState(mapping.tabId, state);
    await updateBadge(mapping.tabId, state);
  });
}

async function settleDownloadIfFinished(downloadId) {
  try {
    const result = await chrome.downloads.search({ id: downloadId });
    const entry = result && result[0];
    if (!entry) return;
    if (entry.state === "complete") await finishTrackedDownload(downloadId, "complete", "");
    else if (entry.state === "interrupted") {
      await finishTrackedDownload(downloadId, "interrupted", entry.error || "");
    }
  } catch (error) {
    // 查询失败时保留进行中状态，由 onChanged 继续更新。
  }
}

async function downloadItems(tabId, keys) {
  const numericTabId = Number(tabId);
  if (!Number.isInteger(numericTabId)) {
    return { ok: false, error: "没有可用的标签页" };
  }
  if (downloadingTabs.has(numericTabId)) {
    return { ok: false, error: "当前标签页正在下载，请稍候再试" };
  }
  downloadingTabs.add(numericTabId);
  try {
    const state = await getState(numericTabId);
    if (!state) return { ok: false, error: "尚未识别到本页音频，请刷新后重试" };
    const settings = await getSettings();
    const requested = Array.isArray(keys) ? new Set(keys.map(String)) : null;
    const targets = state.captures.filter(function (item) {
      return requested ? requested.has(item.key) : true;
    });
    if (!targets.length) return { ok: false, error: "当前列表中没有可下载的音频" };

    let started = 0;
    let failed = 0;
    let skipped = 0;
    const errors = [];

    for (const target of targets) {
      const latestState = await getState(numericTabId);
      if (!latestState) break;
      const current = latestState.captures.find(function (item) {
        return item.key === target.key;
      });
      if (!current) {
        skipped += 1;
        continue;
      }
      const options = {
        paperTitle: latestState.paperTitle || latestState.paperTitleAuto || "未命名试卷",
        namingPreset: settings.namingPreset,
        archiveByPaper: settings.archiveByPaper
      };
      const filename = Naming.downloadPathFor(current, options);

      await mutateCapture(numericTabId, current.key, {
        downloadState: "downloading",
        downloadError: "",
        downloadId: null
      });

      try {
        const downloadId = await startDownload({
          url: current.url,
          filename: filename,
          conflictAction: "uniquify",
          saveAs: false
        });
        await mutateCapture(numericTabId, current.key, {
          downloadState: "downloading",
          downloadId: downloadId,
          downloadError: ""
        });
        await chrome.storage.session.set({
          [DOWNLOAD_PREFIX + downloadId]: {
            tabId: numericTabId,
            key: current.key,
            filename: filename,
            createdAt: Date.now()
          }
        });
        started += 1;
        // 极小文件可能在映射写入前已完成，补查一次终态。
        await settleDownloadIfFinished(downloadId);
      } catch (error) {
        failed += 1;
        const message = clean(error && error.message, 180) || "下载未启动";
        await mutateCapture(numericTabId, current.key, {
          downloadState: "error",
          downloadError: message,
          downloadId: null
        });
        errors.push({ key: current.key, error: message });
      }
    }

    return {
      ok: started > 0 || (failed === 0 && skipped === 0),
      started: started,
      failed: failed,
      skipped: skipped,
      errors: errors.slice(0, 8),
      error: started === 0 && failed > 0 ? errors[0].error : ""
    };
  } finally {
    downloadingTabs.delete(numericTabId);
  }
}

async function handleMessage(message, sender) {
  if (!message || typeof message !== "object") return { ok: false, error: "无效请求" };
  if (message.type === "SYNC_STATE") {
    const tabId = sender && sender.tab ? sender.tab.id : null;
    if (!Number.isInteger(tabId)) return { ok: false, error: "缺少标签页信息" };
    await applySync(tabId, message);
    return { ok: true };
  }
  if (message.type === "GET_STATE") {
    const tabId = Number(message.tabId);
    const state = await getState(tabId);
    const settings = await getSettings();
    return { ok: true, state: state, settings: settings };
  }
  if (message.type === "UPDATE_PAPER_TITLE") {
    const tabId = Number.isInteger(Number(message.tabId))
      ? Number(message.tabId)
      : sender && sender.tab
        ? sender.tab.id
        : null;
    if (!Number.isInteger(tabId)) return { ok: false, error: "缺少标签页信息" };
    const state = await updatePaperTitle(tabId, message.title);
    if (!state) return { ok: false, error: "当前页面尚未识别到试卷" };
    return { ok: true, state: state };
  }
  if (message.type === "UPDATE_SETTINGS") {
    return enqueueState(async function () {
      const current = await getSettings();
      const next = normalizeSettings(Object.assign({}, current, message.settings || {}));
      await chrome.storage.local.set({ [SETTINGS_KEY]: next });
      return { ok: true, settings: next };
    });
  }
  if (message.type === "DOWNLOAD_ITEMS") {
    const tabId = Number.isInteger(Number(message.tabId))
      ? Number(message.tabId)
      : sender && sender.tab
        ? sender.tab.id
        : null;
    if (message.keys !== undefined && !Array.isArray(message.keys)) {
      return { ok: false, error: "下载列表格式不正确" };
    }
    const result = await downloadItems(tabId, message.keys);
    return result;
  }
  return { ok: false, error: "未知请求" };
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  handleMessage(message, sender)
    .then(sendResponse)
    .catch(function (error) {
      sendResponse({ ok: false, error: clean(error && error.message, 180) || "操作失败" });
    });
  return true;
});

chrome.tabs.onUpdated.addListener(function (tabId, changeInfo) {
  if (changeInfo.status === "loading") {
    enqueueState(async function () {
      await clearTabState(tabId);
    }).catch(function () {});
  }
});

chrome.tabs.onRemoved.addListener(function (tabId) {
  enqueueState(async function () {
    await removeState(tabId);
  }).catch(function () {});
});

chrome.downloads.onChanged.addListener(function (delta) {
  if (!delta || typeof delta.id !== "number" || !delta.state) return;
  const nextState = delta.state.current;
  if (nextState === "complete") {
    finishTrackedDownload(delta.id, "complete", "").catch(function () {});
  } else if (nextState === "interrupted") {
    finishTrackedDownload(delta.id, "interrupted", delta.error ? delta.error.current : "").catch(
      function () {}
    );
  }
});

chrome.runtime.onInstalled.addListener(function () {
  chrome.action.setBadgeBackgroundColor({ color: "#0E8F7B" }).catch(function () {});
});
