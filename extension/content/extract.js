(function (root, factory) {
  "use strict";
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  root.EtsdExtract = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  var TRIGGER_SELECTOR = ".horn-icon[data-src], .fullaudioDownload[data-src]";
  var STUDENT_CONTAINER_SELECTOR = [
    ".stu-ans-win",
    ".stu-ans-3-win",
    ".stu-ans-box",
    ".stu-ans",
    ".student-repeat-report",
    ".student-answer",
    ".stu-answer",
    ".audio-list",
    ".record-list",
    ".horn-record",
    ".horn-one-stu"
  ].join(", ");
  var NON_AUDIO_EXTENSION =
    /\.(png|jpe?g|gif|webp|svg|bmp|ico|mp4|m4v|mov|avi|mkv|webm|mpg|mpeg|pdf|docx?|xlsx?|pptx?|zip|rar|7z|json|txt|html?)(?:$|[?#])/i;
  var GENERIC_TITLES = /^(讯飞E听说|E听说教师端|登录|首页|教师端|试题预览|作业讲评)$/i;

  function clean(value) {
    if (value === null || value === undefined) return "";
    return String(value).replace(/\s+/g, " ").trim();
  }

  function pageTypeFromPath(pathname) {
    var path = String(pathname || "").toLowerCase();
    if (path.indexOf("/ets-teacher-classroom") !== -1) return "classroom";
    if (path.indexOf("/preview") !== -1) return "preview";
    if (path.indexOf("/mark-con") !== -1 || path.indexOf("/check-homework") !== -1) {
      return "review";
    }
    return "teacher";
  }

  function publicUrl(url) {
    try {
      var parsed = new URL(url);
      return parsed.origin + parsed.pathname;
    } catch (error) {
      return String(url || "").split(/[?#]/)[0];
    }
  }

  function absoluteAudioUrl(value, base) {
    var raw = clean(value);
    if (!raw) return "";
    if (/^(javascript|data|blob|about):/i.test(raw)) return "";
    try {
      var resolved = new URL(raw.startsWith("//") ? "https:" + raw : raw, base || location.href);
      if (resolved.protocol !== "https:" && resolved.protocol !== "http:") return "";
      if (NON_AUDIO_EXTENSION.test(resolved.pathname)) return "";
      return resolved.href;
    } catch (error) {
      return "";
    }
  }

  function isStudentTrigger(element) {
    if (!element || !element.matches) return false;
    if (
      element.matches(
        "[data-stu-id], [data-stu-name], .horn-record, .horn-one-stu, .student-repeat-report"
      )
    ) {
      return true;
    }
    return Boolean(element.closest(STUDENT_CONTAINER_SELECTOR));
  }

  function classifyTrigger(element) {
    if (element.hasAttribute("data-answer_audio")) return "answer";
    if (element.classList.contains("fullaudioDownload")) return "full";
    var fullFlag = element.getAttribute("data-fullaudio");
    if (fullFlag && fullFlag !== "0" && fullFlag !== "false") return "full";
    return "original";
  }

  function getSection(element) {
    var groupName = clean(element.getAttribute("data-group_name"));
    var partBox = element.closest(".part-box, .part-con, .one-question");
    var partName = "";
    if (partBox) {
      var named = partBox.querySelector(
        ".part-title .part-name, .part-name, .part-model-name, .one-question-title"
      );
      if (named) {
        var text = clean(named.textContent);
        if (text && text.length <= 80) partName = text;
      }
    }
    // 若题块标题比 data-group_name 更具体（如「听选信息1」），优先它。
    if (partName && groupName && partName.indexOf(groupName) !== -1) return partName;
    return groupName || partName;
  }

  function hasEnglishText(element) {
    var holder = element.closest(".part-que, .one-question, .part-que-que");
    if (!holder) return false;
    var original = holder.querySelector(".original-text");
    var text = clean((original || holder).textContent);
    var letters = text.match(/[A-Za-z]/g);
    return Boolean(letters && letters.length >= 8);
  }

  function getQuestionNumber(element, naming) {
    var own = naming.normalizeNumber(element.getAttribute("data-index_text"));
    if (own) return own;
    var holder = element.closest(
      ".ans-que-box, .part-que, .one-question, [data-one-question-id]"
    );
    if (!holder) return "";
    var sibling = holder.querySelector("[data-index_text]");
    if (sibling) {
      var siblingNumber = naming.normalizeNumber(sibling.getAttribute("data-index_text"));
      if (siblingNumber) return siblingNumber;
    }
    var partBox = holder.closest(".part-box, .part-con");
    if (!partBox) return "";
    var peer = partBox.querySelector(".ans-que-box [data-index_text], .part-que [data-index_text]");
    return peer ? naming.normalizeNumber(peer.getAttribute("data-index_text")) : "";
  }

  function getContextText(element) {
    var box = element.closest(".ans-que-box, .part-que, .one-question, .part-que-que");
    if (!box) return "";
    var content = box.querySelector(".part-que-que, .que-paper, .ans-con, .part-que") || box;
    var text = clean(content.textContent);
    return text.length > 160 ? text.slice(0, 160) + "…" : text;
  }

  function extractDomCandidates(doc) {
    var documentRef = doc || document;
    var naming = root.EtsdNaming;
    if (!naming) throw new Error("EtsdNaming is not loaded");

    var elements = Array.from(documentRef.querySelectorAll(TRIGGER_SELECTOR));
    var candidates = [];
    var ignored = 0;
    var sequence = 0;
    var seenOriginalSections = new Set();

    elements.forEach(function (element) {
      if (isStudentTrigger(element)) {
        ignored += 1;
        return;
      }
      if (element.hasAttribute("data-stu-id") || element.hasAttribute("data-stu-name")) {
        ignored += 1;
        return;
      }
      var url = absoluteAudioUrl(element.getAttribute("data-src"), documentRef.baseURI);
      if (!url) return;

      var kind = classifyTrigger(element);
      // 全文音频是合并音轨，不属于任何题型；本版只收题目类型的主录音。
      if (kind === "full" || kind === "answer") return;

      var inAnswerBox = Boolean(
        element.closest(".ans-que-box, .answer-box, .answer-list, .que-ans")
      );
      var section = getSection(element);

      // 题块内部或答案区里的音频是题干 / 提问 / 答案语音，不是英语原文主录音。
      if (inAnswerBox) return;
      // 复述题按句切片的触发点共享同一整段音频，不应每句各占一条。
      if (element.hasAttribute("data-fenju")) return;
      // 「询问信息」及其标题朗读不是要保留的英语原文。
      if (/询问信息|标题/.test(section)) return;
      // 标题栏 / 题块标题里的语音。
      if (element.closest(".part-title, .part-model, .question-title, .group-info")) return;
      // 只保留页面上确实展示英语原文的题型；中文指令语音自动排除。
      if (!hasEnglishText(element)) return;
      // 每个题目类型只取页面上第一条主录音（通常就是 item.info.audio）。
      var sectionKey = clean(section).toLowerCase().replace(/\s+/g, "") || "__default__";
      if (seenOriginalSections.has(sectionKey)) return;
      seenOriginalSections.add(sectionKey);

      var typeLabel = "原文";

      candidates.push({
        key: naming.candidateKey(url),
        url: url,
        kind: kind,
        typeLabel: typeLabel,
        section: section,
        // 题号不再显示或进入文件名，只为兼容旧状态保留空字段。
        questionNumber: "",
        sentenceNo: "",
        context: getContextText(element),
        source: "dom",
        pageType: pageTypeFromPath(documentRef.location ? documentRef.location.pathname : ""),
        firstSeen: Date.now(),
        sequence: sequence++
      });
    });

    return { candidates: candidates, ignored: ignored };
  }

  function getDomPaperTitle(doc) {
    var documentRef = doc || document;
    var selectors = [
      ".moni-title",
      ".homework-name-class",
      ".homework-name-text",
      ".homework-name",
      ".exam-name-text",
      ".paper-name",
      ".set-name",
      ".mark-top .name"
    ];
    for (var i = 0; i < selectors.length; i += 1) {
      var node = documentRef.querySelector(selectors[i]);
      if (!node) continue;
      var text = clean(node.textContent);
      // 讲评页的标题节点会在试卷名后追加「（九年级1班）」，这里只取试卷名本身。
      if (selectors[i] === ".homework-name-class") {
        var firstSpan = node.querySelector(":scope > span");
        if (firstSpan) text = clean(firstSpan.textContent);
      }
      if (text.length >= 2 && text.length <= 120 && !GENERIC_TITLES.test(text)) {
        return text;
      }
    }
    try {
      var params = new URLSearchParams(documentRef.location.search);
      var named = clean(params.get("homework_name") || params.get("paper_name"));
      if (named.length >= 2 && named.length <= 120) return named;
    } catch (error) {
      // URLSearchParams 不可用或参数非法时直接忽略。
    }
    return "";
  }

  return {
    TRIGGER_SELECTOR: TRIGGER_SELECTOR,
    STUDENT_CONTAINER_SELECTOR: STUDENT_CONTAINER_SELECTOR,
    clean: clean,
    pageTypeFromPath: pageTypeFromPath,
    publicUrl: publicUrl,
    absoluteAudioUrl: absoluteAudioUrl,
    isStudentTrigger: isStudentTrigger,
    classifyTrigger: classifyTrigger,
    getSection: getSection,
    getQuestionNumber: getQuestionNumber,
    extractDomCandidates: extractDomCandidates,
    getDomPaperTitle: getDomPaperTitle
  };
});
