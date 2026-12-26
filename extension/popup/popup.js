(function () {
  "use strict";

  var Naming = globalThis.EtsdNaming;
  if (!Naming) return;

  var $ = function (id) {
    return document.getElementById(id);
  };

  var els = {
    mainView: $("mainView"),
    settingsView: $("settingsView"),
    connectionChip: $("connectionChip"),
    paperTitle: $("paperTitle"),
    totalCount: $("totalCount"),
    tabCountAll: $("tabCountAll"),
    tabs: Array.from(document.querySelectorAll(".tab")),
    refreshBtn: $("refreshBtn"),
    listArea: $("listArea"),
    privacyText: $("privacyText"),
    downloadAllBtn: $("downloadAllBtn"),
    downloadAllText: $("downloadAllText"),
    downloadAllIcon: document.querySelector(".download-all-icon"),
    helpBtn: $("helpBtn"),
    helpBtn2: $("helpBtn2"),
    helpRow: $("helpRow"),
    settingsBtn: $("settingsBtn"),
    settingsBack: $("settingsBack"),
    presetList: $("presetList"),
    archiveToggle: $("archiveToggle"),
    previewKind: $("previewKind"),
    previewBadge: $("previewBadge"),
    previewPath: $("previewPath"),
    notice: $("notice")
  };

  var ICONS = {
    original:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.2v3.6M8 7.2v9.6M12 4.5v15M16 8.2v7.6M20 10.2v3.6"/></svg>',
    answer:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h8.8L19 8.7v10.8H6z"/><path d="M14.8 4.5v4.2H19M9 13l1.8 1.8 3.5-3.7"/></svg>',
    full:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3.8h7l4 4v12.4H8z"/><path d="M15 3.8v4h4M11 11.5v4M13.5 10v7M16 12v3"/></svg>',
    question:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 5.5h15v10.2h-7.8L7.5 19v-3.3H4.5z"/><path d="M8.2 10.7h.01M12 10.7h.01M15.8 10.7h.01"/></svg>',
    download:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10.7m0 0 3.8-3.8M12 14.7l-3.8-3.8M5.2 17.4v1.4c0 .9.7 1.6 1.6 1.6h10.4c.9 0 1.6-.7 1.6-1.6v-1.4"/></svg>',
    check:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5.5 12.5 4.2 4.2L18.6 7.8"/></svg>',
    error:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.2 3.8 18.4h16.4L12 4.2Z"/><path d="M12 9.3v4.5M12 16.5h.01"/></svg>',
    refresh:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.2 8.2V4.1m0 0h-4.1m4.1 0-3.1 3.1A7.4 7.4 0 1 0 19.3 14"/></svg>',
    inbox:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 13.8 7 5.5h10l2.5 8.3v4.2h-15z"/><path d="M4.5 13.8h4l1.2 2h4.6l1.2-2h4"/></svg>',
    external:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 5H19v5.5M19 5l-8 8M17.2 13.5v4.2c0 .7-.6 1.3-1.3 1.3H6.3c-.7 0-1.3-.6-1.3-1.3V7.9c0-.7.6-1.3 1.3-1.3h4.2"/></svg>'
  };

  var EMPTY_ART =
    '<svg class="empty-art" viewBox="0 0 180 112" aria-hidden="true">' +
    '<ellipse cx="92" cy="100" rx="58" ry="6.5" fill="#d8e5dc" opacity=".7"/>' +
    '<circle cx="39" cy="42" r="15" fill="#c9eadd" opacity=".8"/>' +
    '<circle cx="145" cy="67" r="8.5" fill="#ffe0ad" opacity=".75"/>' +
    '<path d="M23 28c3-1 5-2 7-4M145 24c3 1 6 3 8 6M29 80c2 4 5 7 8 8" fill="none" stroke="#78b6a3" stroke-width="2" stroke-linecap="round" opacity=".55"/>' +
    '<g transform="translate(49 12) rotate(-4 39 42)">' +
    '<rect x="4" y="6" width="72" height="83" rx="13" fill="#bcded2"/>' +
    '<rect x="0" y="0" width="72" height="83" rx="13" fill="#fffdf8" stroke="#164f41" stroke-width="2.2"/>' +
    '<path d="M51 0h8a13 13 0 0 1 13 13v9L51 0Z" fill="#ffd18a"/>' +
    '<path d="M51 0v9a4 4 0 0 0 4 4h17" fill="none" stroke="#164f41" stroke-width="1.7" stroke-linejoin="round"/>' +
    '<rect x="16" y="17" width="25" height="4.5" rx="2.25" fill="#afcfc2"/>' +
    '<rect x="16" y="27" width="15" height="3.5" rx="1.75" fill="#d3e4dc"/>' +
    '<rect x="14" y="42" width="5" height="16" rx="2.5" fill="#0f8b76"/>' +
    '<rect x="23" y="48" width="5" height="24" rx="2.5" fill="#0f8b76"/>' +
    '<rect x="32" y="36" width="5" height="27" rx="2.5" fill="#0f8b76"/>' +
    '<rect x="41" y="44" width="5" height="19" rx="2.5" fill="#0f8b76"/>' +
    '<rect x="50" y="50" width="5" height="9" rx="2.5" fill="#7fcdb9"/>' +
    '<rect x="16" y="66" width="28" height="3.5" rx="1.75" fill="#d5e5dd"/>' +
    "</g>" +
    '<g transform="translate(113 58)">' +
    '<circle cx="19" cy="19" r="19" fill="#0e8b76"/>' +
    '<circle cx="19" cy="19" r="22.5" fill="none" stroke="#0e8b76" stroke-width="1.5" opacity=".2"/>' +
    '<path d="M19 9.5v12.2m0 0 4.6-4.6M19 21.7l-4.6-4.6M11.5 27.7h15" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
    "</g>" +
    "</svg>";

  var ui = {
    tab: null,
    tabId: null,
    isTeacher: false,
    appState: null,
    settings: { namingPreset: "standard", archiveByPaper: true },
    filter: "all",
    busy: false,
    refreshing: false,
    view: "main",
    titleDirty: false,
    titleSeq: 0,
    titleTimer: 0,
    settingsSeq: 0,
    noticeTimer: 0,
    lastListSignature: ""
  };

  function createElement(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function icon(name) {
    var template = document.createElement("template");
    template.innerHTML = ICONS[name] || ICONS.original;
    return template.content.firstElementChild;
  }

  function renderFilename(node, filename) {
    node.replaceChildren();
    var pieces = String(filename).split("_");
    pieces.forEach(function (piece, index) {
      node.appendChild(
        document.createTextNode(piece + (index < pieces.length - 1 ? "_" : ""))
      );
      if (index < pieces.length - 1) node.appendChild(document.createElement("wbr"));
    });
  }

  function normalizeSettings(raw) {
    var source = raw && typeof raw === "object" ? raw : {};
    return {
      namingPreset: Object.prototype.hasOwnProperty.call(Naming.PRESETS, source.namingPreset)
        ? source.namingPreset
        : "standard",
      archiveByPaper:
        typeof source.archiveByPaper === "boolean" ? source.archiveByPaper : true
    };
  }

  function isTeacherTab(tab) {
    if (!tab || !tab.url) return false;
    try {
      var parsed = new URL(tab.url);
      return (
        parsed.protocol === "https:" &&
        (parsed.hostname === "teacher.ets100.com" ||
          (parsed.hostname === "jkpt.koukao.cn" &&
            (parsed.pathname === "/its" ||
              parsed.pathname.indexOf("/its/") === 0 ||
              parsed.pathname === "/analysis" ||
              parsed.pathname.indexOf("/analysis/") === 0)))
      );
    } catch (error) {
      return false;
    }
  }

  function captures() {
    var list = ui.appState && Array.isArray(ui.appState.captures) ? ui.appState.captures : [];
    // 兼容旧状态：这一版只保留「题目类型主录音」这一类原文音频。
    return list.filter(function (item) {
      return item.kind === "original";
    });
  }

  function effectivePaperTitle() {
    if (!ui.appState) return "未命名试卷";
    if (ui.titleDirty) {
      return Naming.clean(els.paperTitle.value) || "未命名试卷";
    }
    return (
      Naming.clean(ui.appState.paperTitle) ||
      Naming.clean(ui.appState.paperTitleAuto) ||
      "未命名试卷"
    );
  }

  function filenameOptions() {
    return {
      paperTitle: effectivePaperTitle(),
      namingPreset: ui.settings.namingPreset,
      archiveByPaper: ui.settings.archiveByPaper
    };
  }

  function filteredCaptures() {
    return captures();
  }

  function setNotice(text, isError, duration) {
    if (ui.noticeTimer) clearTimeout(ui.noticeTimer);
    els.notice.textContent = text || "";
    els.notice.classList.toggle("is-error", Boolean(isError));
    els.notice.classList.toggle("is-visible", Boolean(text));
    if (text) {
      ui.noticeTimer = window.setTimeout(function () {
        els.notice.classList.remove("is-visible");
        ui.noticeTimer = 0;
      }, duration || (isError ? 3600 : 2600));
    }
  }

  function updateTitleDensity() {
    var length = els.paperTitle.value.length;
    els.paperTitle.classList.toggle("is-long", length >= 22 && length < 29);
    els.paperTitle.classList.toggle("is-xlong", length >= 29);
    els.paperTitle.title = els.paperTitle.value || "";
  }

  function renderFooter(filtered) {
    var all = captures();
    var count = filtered.length;
    els.downloadAllBtn.disabled = ui.busy || count === 0;
    if (ui.busy) {
      els.downloadAllText.textContent = "正在启动下载…";
    } else if (count > 0) {
      els.downloadAllText.textContent = "下载当前列表 · " + count + " 条";
    } else if (all.length > 0) {
      els.downloadAllText.textContent = "当前分类暂无可下载音频";
    } else {
      els.downloadAllText.textContent = "等待识别原文音频";
    }
    els.downloadAllIcon.replaceChildren();
    if (ui.busy) {
      els.downloadAllIcon.appendChild(createElement("span", "download-spinner"));
    } else {
      els.downloadAllIcon.appendChild(icon("download"));
    }

    var ignored = Number(ui.appState && ui.appState.ignoredCount) || 0;
    els.privacyText.textContent =
      ignored > 0
        ? "已自动排除 " + ignored + " 条学生作答 / 非原文录音"
        : "仅保留题目类型的英语原文，不含题干标题与学生作答";
    els.privacyText.parentElement.title = els.privacyText.textContent;
  }

  function appendEmptyGuide(isOffsite) {
    var wrapper = createElement("div", "empty");
    var art = document.createElement("template");
    art.innerHTML = EMPTY_ART;
    wrapper.appendChild(art.content.firstElementChild);

    if (isOffsite) {
      wrapper.appendChild(createElement("h2", "empty-title", "先打开受支持的教师平台"));
      wrapper.appendChild(
        createElement(
          "p",
          "empty-copy",
          "登录 E 听说教师端或讯飞英语智慧教学平台，打开一套试卷的预览页面，插件只把各题目类型的英语原文列入清单。"
        )
      );
      var openBtn = createElement("button", "soft-button");
      openBtn.type = "button";
      openBtn.appendChild(icon("external"));
      openBtn.appendChild(createElement("span", "", "打开教师端"));
      openBtn.addEventListener("click", function () {
        chrome.tabs.create({ url: "https://teacher.ets100.com/" });
      });
      wrapper.appendChild(openBtn);
    } else {
      wrapper.appendChild(createElement("h2", "empty-title", "还没有识别到原文音频"));
      wrapper.appendChild(
        createElement(
          "p",
          "empty-copy",
          "打开试卷预览或课堂讲评页面，等待试卷加载。插件只保留模仿朗读、听选信息等题目类型的英语原文，题干、标题和学生作答不会列入。"
        )
      );
      var steps = createElement("ol", "guide-steps");
      [
        ["1", "打开试卷预览或课堂讲评", "进入含听力、口语题的试卷"],
        ["2", "等待试卷加载完成", "各题目类型的英语原文会自动列入清单"],
        ["3", "核对试卷名后下载", "文件名包含试卷名与题目类型，不再带题号"]
      ].forEach(function (entry) {
        var li = document.createElement("li");
        li.appendChild(createElement("span", "step-no", entry[0]));
        var copy = document.createElement("div");
        copy.appendChild(createElement("strong", "", entry[1]));
        copy.appendChild(createElement("small", "", entry[2]));
        li.appendChild(copy);
        steps.appendChild(li);
      });
      wrapper.appendChild(steps);
      var refresh = createElement("button", "soft-button");
      refresh.type = "button";
      refresh.appendChild(icon("refresh"));
      refresh.appendChild(createElement("span", "", "重新扫描本页"));
      refresh.addEventListener("click", handleRefresh);
      wrapper.appendChild(refresh);
    }
    els.listArea.appendChild(wrapper);
  }

  function cardTitle(item) {
    return Naming.clean(item.section) || "原文音频";
  }

  function createAudioCard(item) {
    var card = createElement("article", "audio-card");
    card.dataset.key = item.key;
    if (item.context) card.title = item.context;

    var kindIcon = createElement("div", "kind-icon kind-" + item.kind);
    kindIcon.appendChild(icon(item.kind === "answer" ? "answer" : item.kind === "full" ? "full" : item.kind === "question" ? "question" : "original"));

    var body = createElement("div", "card-body");
    var head = createElement("div", "card-head");
    var kindLabel = Naming.kindLabel(item.kind, item.typeLabel);
    var badgeClass = "type-badge" + (item.kind === "original" ? "" : " " + item.kind);
    head.appendChild(createElement("span", badgeClass, kindLabel));
    var title = createElement("h3", "q-title");
    title.appendChild(createElement("span", "", cardTitle(item)));
    head.appendChild(title);
    body.appendChild(head);

    if (item.clicked) {
      body.appendChild(createElement("p", "card-meta", "已捕获"));
    }

    var filename = Naming.filenameFor(item, filenameOptions());
    var filenameNode = createElement("p", "filename");
    renderFilename(filenameNode, filename);
    filenameNode.title = filename;
    body.appendChild(filenameNode);

    if (item.downloadState === "error") {
      body.appendChild(
        createElement("p", "card-error", item.downloadError || "下载失败，请点击右侧按钮重试")
      );
    }

    var actions = createElement("div", "card-actions");
    var button = createElement("button", "download-button");
    button.type = "button";
    if (item.downloadState === "done") button.classList.add("is-done");
    if (item.downloadState === "error") button.classList.add("is-error");

    if (item.downloadState === "downloading") {
      button.appendChild(createElement("span", "download-spinner"));
    } else {
      button.appendChild(icon(item.downloadState === "done" ? "check" : item.downloadState === "error" ? "error" : "download"));
    }
    button.disabled = ui.busy || item.downloadState === "downloading";
    var actionLabel =
      item.downloadState === "done"
        ? "再次下载 " + filename
        : item.downloadState === "error"
          ? "重试下载 " + filename
          : "下载 " + filename;
    button.setAttribute("aria-label", actionLabel);
    button.title =
      item.downloadState === "done"
        ? "已下载，点击可再次下载"
        : item.downloadState === "downloading"
          ? "正在下载"
          : item.downloadState === "error"
            ? "下载失败，点击重试"
            : "下载此条";
    button.addEventListener("click", function (event) {
      event.stopPropagation();
      downloadKeys([item.key]);
    });
    actions.appendChild(button);

    card.appendChild(kindIcon);
    card.appendChild(body);
    card.appendChild(actions);
    return card;
  }

  function renderList(filtered) {
    els.listArea.replaceChildren();
    var all = captures();
    if (!all.length) {
      appendEmptyGuide(!ui.isTeacher);
      return;
    }

    var list = createElement("div", "audio-list");
    var signature = JSON.stringify(
      filtered.map(function (item) {
        return [item.key, item.kind, item.section];
      })
    );
    var shouldAnimate = signature !== ui.lastListSignature;
    ui.lastListSignature = signature;
    filtered.forEach(function (item) {
      var card = createAudioCard(item);
      if (!shouldAnimate) card.style.animation = "none";
      list.appendChild(card);
    });
    els.listArea.appendChild(list);
  }

  function render() {
    var all = captures();
    els.totalCount.textContent = String(all.length);
    els.tabCountAll.textContent = String(all.length);

    var chipText = els.connectionChip.querySelector("span");
    if (!ui.isTeacher) {
      chipText.textContent = "未在支持页面";
      els.connectionChip.classList.add("is-off");
    } else if (ui.appState) {
      chipText.textContent = "本页已连接";
      els.connectionChip.classList.remove("is-off");
    } else {
      chipText.textContent = "等待识别";
      els.connectionChip.classList.add("is-off");
    }

    els.tabs.forEach(function (tab) {
      var active = tab.dataset.filter === ui.filter;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
    });

    if (document.activeElement !== els.paperTitle) {
      els.paperTitle.value = ui.isTeacher && ui.appState
        ? ui.appState.paperTitle || ui.appState.paperTitleAuto || ""
        : "";
    }
    updateTitleDensity();
    els.paperTitle.disabled = !ui.isTeacher || !ui.appState;
    els.paperTitle.placeholder = !ui.isTeacher
      ? "未在受支持的教师平台"
      : ui.appState
        ? "未命名试卷（点击修改）"
        : "等待识别试卷名称";

    els.refreshBtn.disabled = ui.refreshing || !ui.isTeacher;
    els.refreshBtn.classList.toggle("is-spinning", ui.refreshing);
    els.refreshBtn.title = ui.isTeacher ? "重新扫描本页" : "请先打开 E 听说或讯飞英语智慧教学平台";

    var filtered = filteredCaptures();
    renderList(filtered);
    renderFooter(filtered);
  }

  async function refreshState(silent) {
    if (!Number.isInteger(Number(ui.tabId))) return;
    try {
      var response = await chrome.runtime.sendMessage({ type: "GET_STATE", tabId: Number(ui.tabId) });
      if (response && response.ok) {
        var previousKey = ui.appState ? ui.appState.pageKey : "";
        ui.appState = response.state || null;
        ui.settings = normalizeSettings(response.settings);
        if (!ui.appState || !previousKey || ui.appState.pageKey !== previousKey) {
          ui.titleDirty = false;
          ui.titleSeq += 1;
        }
        if (ui.appState) ui.isTeacher = true;
        if (ui.view === "settings") renderSettings();
        render();
      } else if (!silent) {
        setNotice((response && response.error) || "读取状态失败，请重新打开弹窗", true);
      }
    } catch (error) {
      if (!silent) setNotice("无法连接扩展后台，请重新打开弹窗", true);
    }
  }

  async function downloadKeys(keys) {
    if (ui.busy || !ui.isTeacher) return;
    if (!Array.isArray(keys) || !keys.length) return;
    if (!Number.isInteger(Number(ui.tabId))) {
      setNotice("没有可用的标签页", true);
      return;
    }
    ui.busy = true;
    render();
    var response = null;
    try {
      response = await chrome.runtime.sendMessage({
        type: "DOWNLOAD_ITEMS",
        tabId: Number(ui.tabId),
        keys: keys
      });
    } catch (error) {
      response = { ok: false, error: "无法连接扩展后台，请重新打开弹窗" };
    }
    ui.busy = false;
    if (response && response.ok) {
      var message = "已开始下载 " + (response.started || 0) + " 条音频";
      if (response.failed) message += "，" + response.failed + " 条未启动";
      setNotice(message, false);
      await waitForDownloadSettlement(keys, 30000);
    } else {
      setNotice((response && response.error) || "下载未开始，请稍后重试", true);
    }
    await new Promise(function (resolve) {
      setTimeout(resolve, 180);
    });
    await refreshState(true);
    render();
  }

  async function waitForDownloadSettlement(keys, timeoutMs) {
    var wanted = new Set(keys);
    var startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      await new Promise(function (resolve) {
        setTimeout(resolve, 320);
      });
      await refreshState(true);
      var selected = captures().filter(function (item) {
        return wanted.has(item.key);
      });
      var downloading = selected.filter(function (item) {
        return item.downloadState === "downloading" || !item.downloadState;
      });
      if (!downloading.length) {
        var failed = selected.filter(function (item) {
          return item.downloadState === "error";
        });
        if (failed.length) {
          setNotice(
            "已保存 " + (selected.length - failed.length) + " 条，" + failed.length + " 条下载失败，可点击条目重试",
            true,
            5200
          );
        } else if (selected.length) {
          var folder = Naming.folderHintFor({
            paperTitle: effectivePaperTitle(),
            archiveByPaper: ui.settings.archiveByPaper
          });
          setNotice("已保存 " + selected.length + " 条到「" + folder + "」", false, 5200);
        }
        render();
        return;
      }
    }
  }

  function updateRefreshUi() {
    els.refreshBtn.disabled = ui.refreshing || !ui.isTeacher;
    els.refreshBtn.classList.toggle("is-spinning", ui.refreshing);
  }

  async function handleRefresh() {
    if (ui.refreshing || !ui.isTeacher || !Number.isInteger(Number(ui.tabId))) return;
    ui.refreshing = true;
    updateRefreshUi();
    try {
      await chrome.tabs.sendMessage(Number(ui.tabId), { type: "ETSD_RESCAN" });
    } catch (error) {
      // 页面可能尚未加载完成或不是可注入的页面。
    }
    await new Promise(function (resolve) {
      setTimeout(resolve, 420);
    });
    await refreshState(true);
    ui.refreshing = false;
    updateRefreshUi();
    render();
    if (!captures().length) {
      setNotice("未发现原文音频，请确认已打开试卷预览或课堂讲评", false);
    } else {
      setNotice("已重新扫描本页", false);
    }
  }

  function updateVisibleFilenames() {
    var options = filenameOptions();
    var byKey = new Map(
      captures().map(function (item) {
        return [item.key, item];
      })
    );
    els.listArea.querySelectorAll(".audio-card").forEach(function (card) {
      var item = byKey.get(card.dataset.key);
      if (!item) return;
      var nameNode = card.querySelector(".filename");
      if (!nameNode) return;
      var filename = Naming.filenameFor(item, options);
      renderFilename(nameNode, filename);
      nameNode.title = filename;
      var button = card.querySelector(".download-button");
      if (button) {
        button.setAttribute(
          "aria-label",
          (item.downloadState === "done" ? "再次下载 " : item.downloadState === "error" ? "重试下载 " : "下载 ") + filename
        );
      }
    });
    if (ui.view === "settings") renderSettingsPreview();
  }

  async function pushPaperTitle() {
    if (ui.titleTimer) {
      clearTimeout(ui.titleTimer);
      ui.titleTimer = 0;
    }
    if (!ui.isTeacher || !ui.appState || !Number.isInteger(Number(ui.tabId))) return;
    var title = els.paperTitle.value;
    var seq = ui.titleSeq;
    try {
      var response = await chrome.runtime.sendMessage({
        type: "UPDATE_PAPER_TITLE",
        tabId: Number(ui.tabId),
        title: title
      });
      if (response && response.ok) {
        if (seq === ui.titleSeq) {
          ui.appState = response.state;
          ui.titleDirty = false;
          els.paperTitle.value = response.state.paperTitle || response.state.paperTitleAuto || "";
          updateTitleDensity();
          updateVisibleFilenames();
          render();
        }
      } else {
        setNotice((response && response.error) || "试卷名称保存失败", true);
      }
    } catch (error) {
      setNotice("试卷名称保存失败，请重新打开弹窗", true);
    }
  }

  function handleTitleInput() {
    if (!ui.appState) return;
    if (ui.titleTimer) clearTimeout(ui.titleTimer);
    ui.titleSeq += 1;
    ui.titleDirty = true;
    updateTitleDensity();
    updateVisibleFilenames();
    ui.titleTimer = window.setTimeout(pushPaperTitle, 420);
  }

  function renderPresetList() {
    els.presetList.replaceChildren();
    Naming.presetList().forEach(function (preset) {
      var label = createElement("label", "preset-option");
      label.dataset.preset = preset.id;
      var input = document.createElement("input");
      input.type = "radio";
      input.name = "namingPreset";
      input.value = preset.id;
      var mark = createElement("span", "radio-mark");
      var copy = createElement("span", "preset-copy");
      copy.appendChild(createElement("span", "preset-name", preset.label));
      copy.appendChild(createElement("span", "preset-desc", preset.description));
      label.appendChild(input);
      label.appendChild(mark);
      label.appendChild(copy);
      input.addEventListener("change", function () {
        if (!input.checked) return;
        updateSettings({ namingPreset: preset.id });
      });
      els.presetList.appendChild(label);
    });
  }

  function renderSettingsPreview() {
    var all = captures();
    var sample = {
      kind: "original",
      typeLabel: "原文",
      section: "模仿朗读",
      url: "https://example.com/audio.mp3"
    };
    var real = all[0];
    var item = real || sample;
    var title = real ? effectivePaperTitle() : "2026年九年级英语听说模拟卷";
    var options = {
      paperTitle: title,
      namingPreset: ui.settings.namingPreset,
      archiveByPaper: ui.settings.archiveByPaper
    };
    var path = Naming.downloadPathFor(item, options);
    els.previewKind.textContent =
      (real ? "实时" : "示例") + " · " + Naming.kindLabel(item.kind, item.typeLabel);
    els.previewBadge.textContent = real ? "实时" : "示例";
    els.previewPath.textContent = path;
    els.previewPath.title = path;
  }

  function renderSettings() {
    els.presetList.querySelectorAll(".preset-option").forEach(function (option) {
      var checked = option.dataset.preset === ui.settings.namingPreset;
      option.classList.toggle("is-checked", checked);
      var input = option.querySelector("input");
      if (input) input.checked = checked;
    });
    els.archiveToggle.checked = Boolean(ui.settings.archiveByPaper);
    renderSettingsPreview();
  }

  async function updateSettings(patch) {
    ui.settings = normalizeSettings(Object.assign({}, ui.settings, patch));
    ui.settingsSeq += 1;
    var seq = ui.settingsSeq;
    if (ui.view === "settings") renderSettings();
    var response = null;
    try {
      response = await chrome.runtime.sendMessage({ type: "UPDATE_SETTINGS", settings: patch });
      if (response && response.ok && seq === ui.settingsSeq) {
        ui.settings = normalizeSettings(response.settings);
      } else if (response) {
        setNotice(response.error || "设置保存失败", true);
      }
    } catch (error) {
      setNotice("设置保存失败，请重新打开弹窗", true);
    }
    if (ui.view === "settings") renderSettings();
    render();
  }

  function setView(view) {
    ui.view = view;
    els.mainView.hidden = view !== "main";
    els.settingsView.hidden = view !== "settings";
    if (view === "settings") renderSettings();
    else render();
  }

  function openHelp() {
    chrome.tabs.create({ url: chrome.runtime.getURL("help.html") });
  }

  function bindEvents() {
    els.helpBtn.addEventListener("click", openHelp);
    els.helpBtn2.addEventListener("click", openHelp);
    els.helpRow.addEventListener("click", openHelp);
    els.settingsBtn.addEventListener("click", function () {
      setView("settings");
    });
    els.settingsBack.addEventListener("click", function () {
      setView("main");
    });

    els.tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        ui.filter = tab.dataset.filter;
        ui.lastListSignature = "";
        render();
      });
      tab.addEventListener("keydown", function (event) {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        var index = els.tabs.indexOf(tab);
        var next = els.tabs[(index + (event.key === "ArrowRight" ? 1 : els.tabs.length - 1)) % els.tabs.length];
        ui.filter = next.dataset.filter;
        ui.lastListSignature = "";
        render();
        next.focus();
      });
    });

    els.refreshBtn.addEventListener("click", handleRefresh);
    els.downloadAllBtn.addEventListener("click", function () {
      downloadKeys(
        filteredCaptures().map(function (item) {
          return item.key;
        })
      );
    });
    els.paperTitle.addEventListener("input", handleTitleInput);
    els.paperTitle.addEventListener("blur", function () {
      if (ui.titleDirty) pushPaperTitle();
    });
    els.paperTitle.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        els.paperTitle.blur();
      }
    });
    els.archiveToggle.addEventListener("change", function () {
      updateSettings({ archiveByPaper: els.archiveToggle.checked });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && ui.view === "settings") {
        setView("main");
      }
    });
  }

  function bindStorageListener() {
    chrome.storage.onChanged.addListener(function (changes, areaName) {
      if (areaName === "session" && Object.prototype.hasOwnProperty.call(changes, "state:" + ui.tabId)) {
        var previous = ui.appState;
        var next = changes["state:" + ui.tabId].newValue || null;
        if (!next || !previous || previous.pageKey !== next.pageKey) {
          ui.titleDirty = false;
          ui.titleSeq += 1;
          ui.lastListSignature = "";
        }
        ui.appState = next;
        if (ui.appState) ui.isTeacher = true;
        if (ui.view === "settings") renderSettings();
        render();
      }
      if (areaName === "local" && changes.etsd_settings) {
        ui.settings = normalizeSettings(changes.etsd_settings.newValue);
        if (ui.view === "settings") renderSettings();
        render();
      }
    });
  }

  async function init() {
    renderPresetList();
    bindEvents();
    bindStorageListener();

    var params = new URLSearchParams(location.search);
    try {
      if (params.has("tabId")) {
        ui.tab = await chrome.tabs.get(Number(params.get("tabId")));
      } else {
        var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        ui.tab = tabs && tabs[0] ? tabs[0] : null;
      }
    } catch (error) {
      ui.tab = null;
    }
    ui.tabId = ui.tab && ui.tab.id !== undefined ? ui.tab.id : null;
    ui.isTeacher = isTeacherTab(ui.tab);
    renderSettings();
    render();

    if (ui.tabId !== null && ui.isTeacher) {
      await refreshState(true);
      try {
        var response = await chrome.tabs.sendMessage(Number(ui.tabId), { type: "ETSD_RESCAN" });
        if (response && response.ok) {
          await new Promise(function (resolve) {
            setTimeout(resolve, 260);
          });
          await refreshState(true);
        }
      } catch (error) {
        // 内容脚本尚未就绪或当前页是登录页；下次刷新即可。
      }
      window.setTimeout(function () {
        refreshState(true);
      }, 500);
    }
  }

  init();
})();
