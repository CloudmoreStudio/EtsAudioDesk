(function () {
  "use strict";

  var INSTALL_FLAG = "__etsdJkptBridgeInstalled__";
  if (window[INSTALL_FLAG]) return;
  window[INSTALL_FLAG] = true;

  var SOURCE = "etsd-bridge";
  var INTERVAL_MS = 900;
  var lastSignature = "";
  var lastPlayKey = "";
  var lastPlayAt = 0;

  function clean(value) {
    if (value === null || value === undefined) return "";
    return String(value).replace(/\s+/g, " ").trim();
  }

  function readText(value, maxLength) {
    var result = clean(value);
    var limit = maxLength || 120;
    return result.length > limit ? result.slice(0, limit).trim() : result;
  }

  function post(type, payload) {
    try {
      window.postMessage(Object.assign({ source: SOURCE, type: type }, payload || {}), "*");
    } catch (error) {
      // 不影响页面本身。
    }
  }

  function resolveUrl(value) {
    var raw = typeof value === "string" ? value.trim() : "";
    if (!raw || /^(data|blob|javascript|about):/i.test(raw)) return "";
    try {
      var resolved = new URL(raw.startsWith("//") ? "https:" + raw : raw, location.href);
      if (resolved.protocol !== "https:" && resolved.protocol !== "http:") return "";
      if (/\.(png|jpe?g|gif|webp|svg|bmp|ico|mp4|m4v|mov|avi|mkv|mpg|mpeg|pdf|docx?|xlsx?|pptx?|zip|rar|7z|json|html?)$/i.test(resolved.pathname)) {
        return "";
      }
      return resolved.href;
    } catch (error) {
      return "";
    }
  }

  function audioKey(url) {
    try {
      var parsed = new URL(url);
      return parsed.origin + parsed.pathname;
    } catch (error) {
      return String(url || "").split("#")[0].split("?")[0];
    }
  }

  function hashRouteParts() {
    var hash = location.hash.replace(/^#\/?/, "");
    var index = hash.indexOf("?");
    return {
      path: index === -1 ? hash : hash.slice(0, index),
      query: index === -1 ? "" : hash.slice(index + 1)
    };
  }

  function paperKey() {
    var route = hashRouteParts();
    var params;
    try {
      params = new URLSearchParams(route.query || location.search);
    } catch (error) {
      params = new URLSearchParams();
    }
    var keys = ["paperId", "paperSign", "paperType", "paperTemplateCode", "examId", "taskId", "id"];
    var parts = [];
    keys.forEach(function (key) {
      var value = params.get(key);
      if (value !== null && value !== "") {
        parts.push(key + "=" + value.slice(0, 180));
      }
    });
    var path = route.path ? "/" + route.path : location.pathname;
    return "jkpt:" + path + (parts.length ? "?" + parts.join("&") : "");
  }

  function previewTitle() {
    var node = document.querySelector(
      ".preview-wrap .paper-title, .preview-wrap > .paper-title, .paper-title, .exam-report-header .report-title, .report-title"
    );
    var title = node ? clean(node.textContent) : "";
    if (title.length >= 2 && title.length <= 160) return title;

    // 路由跳转后立刻读取地址栏中的 paperName；仅作为标题来源，不作为音频来源。
    var route = hashRouteParts();
    try {
      var params = new URLSearchParams(route.query || location.search);
      title = clean(params.get("paperName") || params.get("name"));
      if (title.length >= 2 && title.length <= 160) return title;
    } catch (error) {}
    return "";
  }

  function isReportPage() {
    return (
      location.pathname.indexOf("/analysis") === 0 ||
      Boolean(document.querySelector(".exam-report-detail, .paper-explanation"))
    );
  }

  function audioUrlFromElement(element) {
    if (!element) return "";
    var vm = element.__vue__;
    if (vm) {
      var candidate =
        vm.url ||
        (vm.$props && vm.$props.url) ||
        (vm.$data && vm.$data.url) ||
        (vm.$options && vm.$options.propsData && vm.$options.propsData.url);
      var resolved = resolveUrl(candidate);
      if (resolved) return resolved;
    }
    // 某些嵌套情形下，AudioBar 实例挂在内部根节点上。
    var children = element.querySelectorAll("*");
    for (var i = 0; i < children.length && i < 20; i += 1) {
      var childVm = children[i].__vue__;
      if (!childVm) continue;
      var childUrl =
        childVm.url || (childVm.$props && childVm.$props.url) || "";
      var childResolved = resolveUrl(childUrl);
      if (childResolved) return childResolved;
    }
    return "";
  }

  function sectionLabelFor(element) {
    var section = element.closest(".section-wrap");
    if (!section) return "";
    var nameNode = section.querySelector(".section-title .section-name");
    var name = nameNode ? clean(nameNode.textContent) : "";
    if (!name) {
      var titleNode = section.querySelector(".section-title .title-text");
      if (titleNode) {
        var raw = clean(titleNode.textContent);
        name = clean(raw.split(/[（(]/)[0]);
      }
    }
    return name.slice(0, 80);
  }

  function itemOfVm(startVm) {
    var vm = startVm;
    for (var i = 0; i < 12 && vm; i += 1, vm = vm.$parent) {
      var props = vm.$props || {};
      if (props.item && typeof props.item === "object") return props.item;
      if (vm.item && typeof vm.item === "object" && (vm.item.groups || vm.item.content)) {
        return vm.item;
      }
    }
    return null;
  }

  function itemLabelFor(element) {
    var item = itemOfVm(element.__vue__);
    if (!item) return "";
    var label = clean(item.itemName || item.name || item.itemTitle || "");
    if (!label || label.length > 80) return "";
    if (/^(文章|练习|材料|试题|音频)$/.test(label)) return "";
    return label;
  }

  function stripReportScores(value) {
    return clean(
      String(value || "").replace(
        /[（(][^（）()]{0,40}(?:分|[×xX*]|=)[^（）()]{0,15}[）)]/g,
        " "
      )
    );
  }

  function stripReportOrdinal(value) {
    var text = clean(value);
    text = text.replace(/^[一二三四五六七八九十百]+[、.．]\s*/, "");
    text = text.replace(
      /^第[一二三四五六七八九十百\d]+(?:节|部分|大题|小题)[\s、.．:：-]*/,
      ""
    );
    return clean(text);
  }

  function reportSectionTitle(element) {
    var section = element.closest(".section-container, .section-item");
    if (!section) return "";
    var node = section.querySelector(".section-title .rich-text-content");
    if (!node) node = section.querySelector(".section-title");
    return node ? clean(node.textContent) : "";
  }

  function normalizeReportBase(value) {
    return stripReportOrdinal(stripReportScores(value));
  }

  function normalizeReportLabel(value, element) {
    var parentBase = element ? normalizeReportBase(reportSectionTitle(element)) : "";
    var text = stripReportScores(value);
    if (!text) return parentBase.slice(0, 80);
    text = text.replace(/^[一二三四五六七八九十百]+[、.．]\s*/, "");
    // 「二、信息获取（15分） 第一节 听选信息（1.5×6=9分）」先去掉最前面的
    // 顶层大标题（信息获取），再去掉节次，只留下题目类型。
    if (parentBase && text.indexOf(parentBase) === 0) {
      text = clean(text.slice(parentBase.length).replace(/^[\s、.．:：-]+/, ""));
    }
    text = stripReportOrdinal(text);
    if (parentBase && text.indexOf(parentBase) === 0) {
      text = clean(text.slice(parentBase.length).replace(/^[\s、.．:：-]+/, ""));
    }
    if (!text) text = parentBase;
    if (!text || /^第[一二三四五六七八九十百\d]+(?:节|部分)$/.test(text)) return "";
    return text.slice(0, 80);
  }

  function reportLabelFor(element) {
    var group = element.closest(".group-container");
    if (group) {
      var groupName = group.querySelector(".group-title .section-name");
      if (groupName) {
        var groupLabel = normalizeReportLabel(groupName.textContent, element);
        if (groupLabel) return groupLabel;
      }
    }
    return normalizeReportBase(reportSectionTitle(element)).slice(0, 80);
  }

  function isReportGroupAudio(element) {
    if (
      element.closest(
        ".question-wrap, .student-wrap, .parse-wrap, .answer-wrap, .question-title-box, .group-title"
      )
    ) {
      return false;
    }
    var parentVm = element.__vue__ && element.__vue__.$parent;
    if (parentVm) {
      if (parentVm.$options && parentVm.$options.name === "ListenContentAndAudio") return true;
      var props = parentVm.$props;
      // ListenContentAndAudio 的 props 为 url / content / defaultShowContent，
      // 其他 AudioBar 的父组件（题目、答案、学生录音）没有这一组 props。
      if (
        props &&
        typeof props.url === "string" &&
        Object.prototype.hasOwnProperty.call(props, "content")
      ) {
        return true;
      }
      if (props && typeof props.url === "string") return false;
    }
    // 报告页的主录音来自 ListenContentAndAudio：它的根 div 是
    // .group-content-container 的直接子元素，其唯一 AudioBar 作为孙元素渲染。
    var grandparent = element.parentElement && element.parentElement.parentElement;
    if (grandparent && grandparent.classList.contains("group-content-container")) {
      return true;
    }
    return false;
  }

  function isReportReadAloudAudio(element) {
    if (element.closest(".student-wrap, .parse-wrap, .answer-wrap")) return false;
    var itemWrap = element.closest(".item-wrap");
    var vm = itemWrap && itemWrap.__vue__;
    var name = vm && vm.$options && vm.$options.name;
    if (name) return name === "ReadPassageStandard";
    // 没有 Vue 实例信息时按可见结构回退：模仿朗读的正文录音位于
    // .question-wrap > .audio-box，而不是 .question-title-box 里的提问。
    var label = normalizeReportBase(reportSectionTitle(element));
    return (
      /模仿朗读/.test(label) &&
      Boolean(element.closest(".question-wrap .audio-box, .audio-box"))
    );
  }

  function collectCandidates() {
    var result = [];
    var seen = new Set();
    var sequence = 0;

    function add(url, label, context, source) {
      label = clean(label).slice(0, 80);
      // 与 E 听说端规则一致：「询问信息」及其标题朗读不属于要保留的英语原文。
      if (!label || /询问信息|标题/.test(label)) return;
      var labelKey = label.toLowerCase();
      if (seen.has(labelKey)) return;
      seen.add(labelKey);
      result.push({
        key: audioKey(url),
        url: url,
        kind: "original",
        typeLabel: "原文",
        section: label,
        questionNumber: "",
        subNumber: "",
        sentenceNo: "",
        context: context,
        source: source,
        pageType: "jkpt",
        firstSeen: Date.now(),
        sequence: sequence++
      });
    }

    if (isReportPage()) {
      var reportEntries = [];
      var seenEntryKeys = new Set();
      Array.from(document.querySelectorAll(".audio-bar-wrap")).forEach(function (element) {
        var kind = "";
        if (isReportGroupAudio(element)) kind = "group";
        else if (isReportReadAloudAudio(element)) kind = "read";
        else return;
        var url = audioUrlFromElement(element);
        if (!url) return;
        var label = reportLabelFor(element);
        if (!label || /询问信息|标题/.test(label)) return;
        var entryKey = audioKey(url) + "|" + label.toLowerCase();
        if (seenEntryKeys.has(entryKey)) return;
        seenEntryKeys.add(entryKey);
        reportEntries.push({
          url: url,
          baseLabel: label,
          context: kind === "read" ? "jkpt-report.read-aloud" : "jkpt-report.group-audio"
        });
      });
      var baseCounts = Object.create(null);
      reportEntries.forEach(function (entry) {
        var key = entry.baseLabel.toLowerCase();
        baseCounts[key] = (baseCounts[key] || 0) + 1;
      });
      var baseIndices = Object.create(null);
      reportEntries.forEach(function (entry) {
        var key = entry.baseLabel.toLowerCase();
        var index = baseIndices[key] || 0;
        baseIndices[key] = index + 1;
        var label =
          baseCounts[key] > 1
            ? entry.baseLabel + "（" + (index + 1) + "）"
            : entry.baseLabel;
        add(entry.url, label, entry.context, "jkpt-report");
      });
      return result;
    }

    Array.from(document.querySelectorAll(".audio-bar-wrap.group-audio")).forEach(function (element) {
      var url = audioUrlFromElement(element);
      if (!url) return;
      var section = sectionLabelFor(element);
      var itemLabel = itemLabelFor(element);
      var label = section;
      if (itemLabel && (!label || (itemLabel.indexOf(label) !== -1 && itemLabel.length > label.length))) {
        label = itemLabel;
      }
      add(url, label, "jkpt.group-audio", "jkpt");
    });
    return result;
  }

  function collectSnapshot() {
    var candidates = collectCandidates();
    return {
      appType: "jkpt",
      paperTitle: previewTitle(),
      paperKey: paperKey(),
      pageTitle: "",
      candidates: candidates,
      origin: location.origin,
      pathname: location.pathname,
      pageType: "jkpt",
      title: clean(document.title)
    };
  }

  function postSnapshot(force) {
    var snapshot = collectSnapshot();
    var signature = JSON.stringify([
      snapshot.paperKey,
      snapshot.paperTitle,
      snapshot.candidates.map(function (item) {
        return [item.key, item.section];
      })
    ]);
    if (!force && signature === lastSignature) return;
    lastSignature = signature;
    post("PAGE_SNAPSHOT", { snapshot: snapshot });
  }

  function reportPlay(wrap) {
    var url = audioUrlFromElement(wrap);
    if (!url) return;
    var key = audioKey(url);
    var now = performance.now();
    if (lastPlayKey === key && now - lastPlayAt < 320) return;
    lastPlayKey = key;
    lastPlayAt = now;
    var snapshot = collectSnapshot();
    var matched =
      snapshot.candidates.find(function (item) {
        return item.key === key;
      }) || null;
    if (!matched) return;
    post("MEDIA_PLAY", { url: url, key: key, matched: matched });
  }

  document.addEventListener(
    "click",
    function (event) {
      if (!event.isTrusted) return;
      var target = event.target && event.target.closest ? event.target : null;
      if (!target) return;
      var wrap = target.closest(".audio-bar-wrap");
      if (!wrap) return;
      // 只在实际点击播放控件时报告；音量条、原文按钮等不触发识别提示。
      if (!target.closest(".play-btn, .play-icon")) return;
      if (isReportPage()) {
        if (!isReportGroupAudio(wrap) && !isReportReadAloudAudio(wrap)) return;
      } else if (!wrap.classList.contains("group-audio")) {
        return;
      }
      reportPlay(wrap);
    },
    true
  );

  window.addEventListener("hashchange", function () {
    setTimeout(function () {
      postSnapshot(true);
    }, 120);
  });

  window.addEventListener("message", function (event) {
    if (event.source !== window) return;
    var data = event.data;
    if (!data || data.source !== "etsd-content") return;
    if (data.type === "REQUEST_SNAPSHOT") postSnapshot(true);
  });

  setInterval(function () {
    postSnapshot(false);
  }, INTERVAL_MS);

  setTimeout(function () {
    postSnapshot(true);
  }, 180);
})();
