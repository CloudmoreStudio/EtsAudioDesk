(function () {
  "use strict";

  var Naming = globalThis.EtsdNaming;
  var Extract = globalThis.EtsdExtract;
  if (!Naming || !Extract || globalThis.__etsdContentInstalled__) return;
  globalThis.__etsdContentInstalled__ = true;

  var VALID_KINDS = ["original", "answer", "full", "question"];
  var SNAPSHOT_SOURCE = "etsd-bridge";
  var TOAST_DURATION_MS = 4200;

  var state = {
    bridgeInfo: {
      appType: "",
      paperTitle: "",
      paperKey: "",
      candidates: []
    },
    bridgeCandidates: [],
    domCandidates: [],
    merged: [],
    domIgnored: 0,
    mediaIgnored: 0,
    clickedKeys: new Set(),
    lastPlayed: null,
    lastSignature: "",
    lastToastAt: 0,
    lastToastKey: "",
    lastHref: location.href,
    syncTimer: 0,
    toastTimer: 0,
    uiRoot: null,
    shadow: null,
    scanning: false
  };

  function currentPageType() {
    return (
      state.bridgeInfo.appType ||
      (location.hostname === "jkpt.koukao.cn"
        ? "jkpt"
        : Extract.pageTypeFromPath(location.pathname))
    );
  }

  function selectedPaperKey(type) {
    var params = new URLSearchParams(location.search);
    var keys =
      type === "preview"
        ? [
            "homework_id",
            "id",
            "c_id",
            "exam_id",
            "preview_params",
            "composition_id",
            "resource_article_id",
            "content_id"
          ]
        : type === "review"
          ? ["homework_id", "id", "exam_id", "c_id", "column_id"]
          : [];
    var parts = [];
    keys.forEach(function (key) {
      var value = params.get(key);
      if (value !== null && value !== "") {
        parts.push(key + "=" + (value.length > 240 ? value.slice(0, 240) : value));
      }
    });
    return type + ":" + location.pathname + (parts.length ? "?" + parts.join("&") : "");
  }

  function currentPaperKey() {
    if (state.bridgeInfo.paperKey) return state.bridgeInfo.paperKey;
    var type = currentPageType();
    if (type === "jkpt") {
      return "jkpt:" + location.pathname + (location.hash.split("?")[0] || "");
    }
    if (type === "classroom") return "";
    return selectedPaperKey(type);
  }

  function sendRuntimeMessage(message) {
    try {
      return Promise.resolve(chrome.runtime.sendMessage(message)).catch(function () {
        return null;
      });
    } catch (error) {
      return Promise.resolve(null);
    }
  }

  function toastTitle(candidate) {
    var label = Naming.kindLabel(candidate.kind, candidate.typeLabel);
    var section = Naming.clean(candidate.section);
    return section ? label + " · " + section : label;
  }

  function ensureShadowUi() {
    if (state.uiRoot && state.uiRoot.isConnected && state.shadow) return state.shadow;
    var parent = document.documentElement || document.body;
    if (!parent) return null;
    var host = document.createElement("div");
    host.id = "etsd-ui-root";
    host.setAttribute("data-etsd-extension", "true");
    host.style.position = "fixed";
    host.style.top = "0";
    host.style.left = "0";
    host.style.width = "0";
    host.style.height = "0";
    host.style.zIndex = "2147483647";
    parent.appendChild(host);
    var shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML =
      "<style>" +
      ":host{all:initial}" +
      ".etsd-toast{position:fixed;top:18px;right:18px;display:flex;align-items:center;gap:11px;" +
      "width:min(398px,calc(100vw - 28px));box-sizing:border-box;padding:11px 11px 11px 13px;" +
      "border:1px solid rgba(255,255,255,.12);border-radius:16px;background:#142622;color:#f6fbf9;" +
      "box-shadow:0 18px 48px rgba(6,40,33,.28),0 2px 8px rgba(6,40,33,.16);" +
      "font-family:'MiSans','HarmonyOS Sans SC','PingFang SC','Microsoft YaHei',system-ui,sans-serif;" +
      "opacity:0;transform:translateY(-9px) scale(.985);pointer-events:none;" +
      "transition:opacity .22s ease,transform .22s cubic-bezier(.2,.8,.2,1);z-index:2147483647}" +
      ".etsd-toast.is-visible{opacity:1;transform:translateY(0) scale(1);pointer-events:auto}" +
      ".etsd-toast.is-error{background:#3a1e1b}" +
      ".etsd-icon{flex:0 0 34px;width:34px;height:34px;display:grid;place-items:center;border-radius:11px;" +
      "background:rgba(93,224,190,.16);color:#84f0d2}" +
      ".etsd-icon svg{width:19px;height:19px;display:block}" +
      ".etsd-copy{min-width:0;flex:1 1 auto;display:flex;flex-direction:column;gap:2px}" +
      ".etsd-copy strong{font-size:13.5px;font-weight:650;line-height:1.35;letter-spacing:.01em;" +
      "overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".etsd-copy span{font-size:11.5px;color:rgba(233,247,242,.68);line-height:1.4;" +
      "overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".etsd-action{flex:0 0 auto;border:0;border-radius:9px;padding:8px 11px;background:#6ee7c3;color:#0c332a;" +
      "font:650 12px/1 'MiSans','HarmonyOS Sans SC','PingFang SC','Microsoft YaHei',system-ui,sans-serif;" +
      "cursor:pointer;transition:background .15s ease,transform .15s ease}" +
      ".etsd-action:hover{background:#8df0d4}.etsd-action:active{transform:translateY(1px)}" +
      ".etsd-close{flex:0 0 24px;width:24px;height:24px;border:0;border-radius:7px;background:transparent;" +
      "color:rgba(240,251,247,.55);font:400 18px/1 system-ui,sans-serif;cursor:pointer}" +
      ".etsd-close:hover{background:rgba(255,255,255,.08);color:#fff}" +
      ".etsd-toast button:focus-visible{outline:2px solid #9ef7df;outline-offset:2px}" +
      "@media (max-width:520px){.etsd-toast{top:10px;right:10px}}" +
      "</style>" +
      '<div class="etsd-toast" role="status" aria-live="polite">' +
      '<span class="etsd-icon" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" fill="none"><path d="M5 12.5a7 7 0 0 1 14 0M8 14.5v-2.2a4 4 0 0 1 8 0v2.2M4 13.2l1.6-.5M20 13.2l-1.6-.5M9.2 17.5v2.2M14.8 17.5v2.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>' +
      "</span>" +
      '<div class="etsd-copy"><strong></strong><span></span></div>' +
      '<button type="button" class="etsd-action"></button>' +
      '<button type="button" class="etsd-close" aria-label="关闭提示">×</button>' +
      "</div>";
    state.uiRoot = host;
    state.shadow = shadow;
    return shadow;
  }

  function hideToast() {
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
      state.toastTimer = 0;
    }
    if (!state.shadow) return;
    var toast = state.shadow.querySelector(".etsd-toast");
    if (toast) toast.classList.remove("is-visible");
  }

  function showToast(options) {
    var shadow = ensureShadowUi();
    if (!shadow) return;
    var toast = shadow.querySelector(".etsd-toast");
    var titleNode = shadow.querySelector(".etsd-copy strong");
    var subNode = shadow.querySelector(".etsd-copy span");
    var action = shadow.querySelector(".etsd-action");
    var close = shadow.querySelector(".etsd-close");
    if (!toast || !titleNode || !subNode || !action || !close) return;

    titleNode.textContent = options.title || "";
    subNode.textContent = options.sub || "";
    toast.classList.toggle("is-error", Boolean(options.error));
    action.hidden = !options.actionLabel;
    action.textContent = options.actionLabel || "";
    action.onclick = options.onAction || null;
    close.onclick = hideToast;

    hideToast();
    // 强制重排以便连续两次提示也有进入动画。
    void toast.offsetWidth;
    toast.classList.add("is-visible");
    state.toastTimer = window.setTimeout(hideToast, options.duration || TOAST_DURATION_MS);
  }

  function triggerDownload(keys) {
    if (!Array.isArray(keys) || !keys.length) return;
    sendRuntimeMessage({ type: "DOWNLOAD_ITEMS", keys: keys }).then(function (response) {
      if (response && response.ok === false) {
        showToast({
          title: "下载未开始",
          sub: response.error || "请稍后重试",
          error: true
        });
      }
    });
  }

  function markClicked(key) {
    if (!key) return;
    state.clickedKeys.add(key);
    var current = state.merged.find(function (item) {
      return item.key === key;
    });
    if (current) current.clicked = true;
  }

  function normalizeKind(kind) {
    return VALID_KINDS.indexOf(kind) !== -1 ? kind : "original";
  }

  function buildCandidate(raw, fallbackSequence) {
    if (!raw || !raw.url) return null;
    var key = Naming.candidateKey(raw.url);
    if (!key) return null;
    var kind = normalizeKind(raw.kind);
    return {
      key: key,
      url: Naming.clean(raw.url),
      kind: kind,
      typeLabel: Naming.kindLabel(kind, raw.typeLabel),
      section: Naming.clean(raw.section).slice(0, 80),
      questionNumber: Naming.normalizeNumber(raw.questionNumber),
      subNumber: Naming.normalizeNumber(raw.subNumber),
      sentenceNo: Naming.normalizeNumber(raw.sentenceNo),
      context: Naming.clean(raw.context).slice(0, 160),
      source: raw.source === "classroom" ? "classroom" : "dom",
      pageType: raw.pageType || currentPageType(),
      firstSeen: Number(raw.firstSeen) || Date.now(),
      sequence: Number.isFinite(Number(raw.sequence))
        ? Number(raw.sequence)
        : 10000 + fallbackSequence,
      clicked: false
    };
  }

  function mergeAllCandidates() {
    var map = new Map();
    var counter = 0;
    function add(raw) {
      var candidate = buildCandidate(raw, counter++);
      if (!candidate) return;
      var previous = map.get(candidate.key);
      var merged = previous
        ? Naming.mergeCandidate(previous, candidate)
        : candidate;
      merged.clicked = Boolean(
        previous && previous.clicked || state.clickedKeys.has(candidate.key)
      );
      map.set(candidate.key, merged);
    }
    state.domCandidates.forEach(add);
    state.bridgeCandidates.forEach(add);
    return Array.from(map.values()).sort(function (a, b) {
      return a.sequence - b.sequence;
    });
  }

  function refreshDomAndMerge() {
    var dom = Extract.extractDomCandidates(document);
    state.domCandidates = dom.candidates;
    state.domIgnored = dom.ignored;
    state.merged = mergeAllCandidates();
    return state.merged;
  }

  function autoPaperTitle() {
    var bridgeTitle = Naming.clean(state.bridgeInfo.paperTitle);
    if (bridgeTitle.length >= 2) return bridgeTitle;
    return Extract.getDomPaperTitle(document);
  }

  function scheduleSync(delay) {
    if (state.syncTimer) clearTimeout(state.syncTimer);
    state.syncTimer = window.setTimeout(function () {
      state.syncTimer = 0;
      performSync(false);
    }, typeof delay === "number" ? delay : 180);
  }

  function performSync(force) {
    if (state.scanning) return;
    state.scanning = true;
    try {
      refreshDomAndMerge();
      var type = currentPageType();
      var paperKey = currentPaperKey();
      var paperTitle = autoPaperTitle();
      var candidates = state.merged.map(function (item) {
        return {
          key: item.key,
          url: item.url,
          kind: item.kind,
          typeLabel: item.typeLabel,
          section: item.section,
          questionNumber: item.questionNumber,
          subNumber: item.subNumber,
          sentenceNo: item.sentenceNo,
          context: item.context,
          source: item.source,
          pageType: item.pageType,
          firstSeen: item.firstSeen,
          sequence: item.sequence,
          clicked: Boolean(item.clicked || state.clickedKeys.has(item.key))
        };
      });
      var ignoredCount = state.domIgnored + state.mediaIgnored;
      var signature = JSON.stringify([
        type,
        paperKey,
        paperTitle,
        ignoredCount,
        candidates.map(function (item) {
          return [
            item.key,
            item.kind,
            item.section,
            item.questionNumber,
            item.subNumber,
            item.sentenceNo,
            item.typeLabel,
            item.clicked
          ];
        })
      ]);
      if (!force && signature === state.lastSignature) return;
      state.lastSignature = signature;
      sendRuntimeMessage({
        type: "SYNC_STATE",
        appType: type,
        pageKey: paperKey,
        pageUrl:
          type === "jkpt"
            ? location.origin + location.pathname + location.hash.split("?")[0]
            : Extract.publicUrl(location.href),
        pageTitle: Naming.clean(document.title).slice(0, 160),
        paperTitleAuto: paperTitle,
        candidates: candidates,
        ignoredCount: ignoredCount
      });
    } catch (error) {
      // 页面结构变化不应中断内容脚本。
    } finally {
      state.scanning = false;
    }
  }

  function requestSnapshot() {
    try {
      window.postMessage(
        { source: "etsd-content", type: "REQUEST_SNAPSHOT" },
        "*"
      );
    } catch (error) {
      // 忽略。
    }
  }

  function showCaptureToast(candidate) {
    var now = Date.now();
    if (
      state.lastToastKey === candidate.key &&
      now - state.lastToastAt < 1700
    ) {
      return;
    }
    state.lastToastKey = candidate.key;
    state.lastToastAt = now;
    var label = toastTitle(candidate);
    showToast({
      title: "已识别 " + label,
      sub: "已加入原文音频清单，可在扩展中统一下载",
      actionLabel: "下载此条",
      onAction: function () {
        hideToast();
        triggerDownload([candidate.key]);
      }
    });
  }

  function findCurrentAudioKey() {
    var node = document.querySelector("audio#audio, #audio");
    if (!node) return "";
    var raw = node.currentSrc || node.src || node.getAttribute("src") || "";
    return raw ? Naming.candidateKey(raw) : "";
  }

  function handleSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== "object") return;
    var nextType = snapshot.appType || Extract.pageTypeFromPath(location.pathname);
    var previousType = state.bridgeInfo.appType;
    var previousKey = state.bridgeInfo.paperKey;
    var nextKey = Naming.clean(snapshot.paperKey);
    var nextTitle = Naming.clean(snapshot.paperTitle);
    var paperChanged = Boolean(nextKey && previousKey && nextKey !== previousKey);

    state.bridgeInfo.appType = nextType;
    if (nextKey) state.bridgeInfo.paperKey = nextKey;
    if (nextTitle) state.bridgeInfo.paperTitle = nextTitle;
    else if (paperChanged || nextType !== previousType) {
      state.bridgeInfo.paperTitle = "";
    }
    if (paperChanged) state.clickedKeys.clear();
    if (
      (nextType === "classroom" || nextType === "jkpt") &&
      Array.isArray(snapshot.candidates)
    ) {
      state.bridgeCandidates = snapshot.candidates;
    } else if (nextType !== "classroom" && nextType !== "jkpt") {
      state.bridgeCandidates = [];
    }
    scheduleSync(80);
  }

  function handleMediaPlay(message) {
    var url = Naming.clean(message.url);
    if (!url) return;
    var key = Naming.candidateKey(url);
    var candidate = state.merged.find(function (item) {
      return item.key === key;
    });

    if (!candidate && message.matched) {
      var matched = buildCandidate(message.matched, state.bridgeCandidates.length);
      if (matched) {
        state.bridgeCandidates = state.bridgeCandidates.concat([message.matched]);
        state.merged = mergeAllCandidates();
        candidate = state.merged.find(function (item) {
          return item.key === key;
        });
      }
    }
    if (!candidate) {
      // DOM 可能刚完成一次渲染；立即补扫一次，但不把任何未知录音加入清单。
      refreshDomAndMerge();
      candidate = state.merged.find(function (item) {
        return item.key === key;
      });
    }
    if (candidate) {
      markClicked(key);
      state.lastPlayed = { key: key, safe: true, time: Date.now() };
      showCaptureToast(candidate);
      scheduleSync(50);
    } else {
      state.lastPlayed = { key: key, safe: false, time: Date.now() };
      state.mediaIgnored += 1;
      scheduleSync(180);
    }
  }

  function finishDirectDownload(candidate, title) {
    markClicked(candidate.key);
    triggerDownload([candidate.key]);
    showToast({
      title: title || "已开始下载 " + toastTitle(candidate),
      sub: "文件名将按当前试卷名与题号自动生成"
    });
    scheduleSync(30);
  }

  function interceptClick(event) {
    if (!event.isTrusted) return;
    var target = event.target && event.target.closest ? event.target : null;
    if (!target) return;
    if (state.uiRoot && state.uiRoot.contains(target)) return;

    var fullDownload = target.closest(".fullaudioDownload[data-src]");
    if (fullDownload) {
      if (Extract.isStudentTrigger(fullDownload)) return;
      var url = Extract.absoluteAudioUrl(
        fullDownload.getAttribute("data-src"),
        document.baseURI
      );
      if (!url) return;
      var key = Naming.candidateKey(url);
      refreshDomAndMerge();
      var fullCandidate = state.merged.find(function (item) {
        return item.key === key;
      });
      if (!fullCandidate) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      finishDirectDownload(fullCandidate, "正在下载全文音频");
      return;
    }

    var nativeDownload = target.closest(".audio-div .audio-download");
    if (nativeDownload) {
      var currentKey = findCurrentAudioKey();
      var last = state.lastPlayed;
      if (
        last &&
        last.safe &&
        currentKey &&
        last.key === currentKey &&
        Date.now() - last.time < 120000
      ) {
        var currentCandidate = state.merged.find(function (item) {
          return item.key === currentKey;
        });
        if (currentCandidate) {
          event.preventDefault();
          event.stopImmediatePropagation();
          finishDirectDownload(currentCandidate, "正在下载 " + toastTitle(currentCandidate));
        }
      }
      return;
    }

    var trigger = target.closest(".horn-icon[data-src]");
    if (!trigger) return;
    if (Extract.isStudentTrigger(trigger)) {
      state.lastPlayed = { key: "", safe: false, time: Date.now() };
      return;
    }
    var triggerUrl = Extract.absoluteAudioUrl(
      trigger.getAttribute("data-src"),
      document.baseURI
    );
    if (!triggerUrl) return;
    var triggerKey = Naming.candidateKey(triggerUrl);
    refreshDomAndMerge();
    var clickedCandidate = state.merged.find(function (item) {
      return item.key === triggerKey;
    });
    if (!clickedCandidate) return;
    markClicked(triggerKey);
    state.lastPlayed = { key: triggerKey, safe: true, time: Date.now() };
    showCaptureToast(clickedCandidate);
    scheduleSync(40);
  }

  function handleRuntimeMessage(message, sender, sendResponse) {
    if (!message || typeof message !== "object") return false;
    if (message.type === "ETSD_RESCAN") {
      requestSnapshot();
      state.lastSignature = "";
      scheduleSync(0);
      sendResponse({ ok: true });
      return false;
    }
    return false;
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window) return;
    var data = event.data;
    if (!data || data.source !== SNAPSHOT_SOURCE) return;
    if (data.type === "PAGE_SNAPSHOT") handleSnapshot(data.snapshot);
    else if (data.type === "MEDIA_PLAY") handleMediaPlay(data);
  });

  window.addEventListener("click", interceptClick, true);
  chrome.runtime.onMessage.addListener(handleRuntimeMessage);

  document.addEventListener(
    "DOMContentLoaded",
    function () {
      requestSnapshot();
      scheduleSync(0);
    },
    { once: true }
  );

  window.addEventListener("load", function () {
    requestSnapshot();
    scheduleSync(80);
  });

  window.addEventListener("pageshow", function () {
    requestSnapshot();
    scheduleSync(100);
  });

  if (document.documentElement) {
    var observer = new MutationObserver(function (mutations) {
      var relevant = false;
      for (var i = 0; i < mutations.length; i += 1) {
        var mutation = mutations[i];
        if (state.uiRoot && state.uiRoot.contains(mutation.target)) continue;
        if (mutation.type === "attributes") {
          var name = mutation.attributeName;
          if (
            name === "data-src" ||
            name === "data-index_text" ||
            name === "data-group_name" ||
            name === "data-answer_audio" ||
            name === "data-fenju" ||
            name === "data-fullaudio"
          ) {
            relevant = true;
            break;
          }
        } else if (mutation.addedNodes && mutation.addedNodes.length) {
          for (var j = 0; j < mutation.addedNodes.length; j += 1) {
            var node = mutation.addedNodes[j];
            if (node.nodeType === 1 && node.id !== "etsd-ui-root") {
              relevant = true;
              break;
            }
          }
          if (relevant) break;
        }
      }
      if (relevant) {
        requestSnapshot();
        scheduleSync(360);
      }
    });
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [
        "data-src",
        "data-index_text",
        "data-group_name",
        "data-answer_audio",
        "data-fenju",
        "data-fullaudio"
      ]
    });
  }

  window.setInterval(function () {
    if (location.href !== state.lastHref) {
      state.lastHref = location.href;
      requestSnapshot();
      scheduleSync(80);
    }
    requestSnapshot();
    scheduleSync(0);
  }, 1800);

  requestSnapshot();
  if (document.readyState !== "loading") scheduleSync(0);
})();
