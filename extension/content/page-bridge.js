(function () {
  "use strict";

  var INSTALL_FLAG = "__etsdPageBridgeInstalled__";
  if (window[INSTALL_FLAG]) return;
  window[INSTALL_FLAG] = true;

  var SOURCE = "etsd-bridge";
  var SNAPSHOT_INTERVAL_MS = 900;
  var lastSnapshotSignature = "";
  var lastMediaReport = { key: "", time: 0 };
  var classroomMemo = { sig: "", snapshot: null };
  var candidateSequence = 0;

  var STUDENT_BRANCH = /^(feedback|studentDOList|studentList|students|classAnswerResultModel|userAnswer|userRecord|recordList|studentRecord|classStudentList)$/i;
  // 同时覆盖 audio、questionAudio、modelAudio、sentenceAudio_m 等字段，
  // 但不匹配 feedback.answer 或非音频列表。
  var AUDIO_FIELD = /^[a-z0-9_]*audio(?:url)?(?:_[a-z0-9]+)?$/i;

  function clean(value) {
    if (value === null || value === undefined) return "";
    return String(value).replace(/\s+/g, " ").trim();
  }

  function post(type, payload) {
    try {
      window.postMessage(
        Object.assign({ source: SOURCE, type: type }, payload || {}),
        "*"
      );
    } catch (error) {
      // postMessage 不应影响页面功能。
    }
  }

  function readText(value, maxLength) {
    var result = "";
    try {
      if (typeof value === "string" || typeof value === "number") {
        result = clean(value);
      } else if (value && typeof value === "object") {
        if (typeof value.value === "string") result = clean(value.value);
        else if (typeof value.text === "string") result = clean(value.text);
      }
    } catch (error) {
      return "";
    }
    var limit = maxLength || 120;
    return result.length > limit ? result.slice(0, limit).trim() : result;
  }

  function resolveUrl(value) {
    var raw = "";
    if (typeof value === "string") raw = value.trim();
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

  function pageType() {
    var path = location.pathname.toLowerCase();
    if (path.indexOf("/ets-teacher-classroom") !== -1) return "classroom";
    if (path.indexOf("/preview") !== -1) return "preview";
    if (path.indexOf("/mark-con") !== -1 || path.indexOf("/check-homework") !== -1) {
      return "review";
    }
    return "teacher";
  }

  function urlPaperKey(type) {
    var params = new URLSearchParams(location.search);
    if (type === "classroom") {
      var state = window.globalStore && window.globalStore.state;
      var taskId = state && state.item && state.item.taskInfo && readText(state.item.taskInfo.taskId);
      return taskId ? "classroom:" + taskId : "";
    }
    var keys = [
      "homework_id",
      "id",
      "c_id",
      "exam_id",
      "preview_params",
      "composition_id",
      "resource_article_id",
      "content_id"
    ];
    var parts = [];
    keys.forEach(function (key) {
      var value = params.get(key);
      if (value !== null && value !== "") {
        parts.push(key + "=" + (value.length > 240 ? value.slice(0, 240) : value));
      }
    });
    return type + ":" + location.pathname + (parts.length ? "?" + parts.join("&") : "");
  }

  function urlsFromValue(value) {
    var result = [];
    if (!value) return result;
    if (typeof value === "string") {
      var direct = resolveUrl(value);
      if (direct) result.push(direct);
      return result;
    }
    if (Array.isArray(value)) {
      value.forEach(function (entry) {
        result = result.concat(urlsFromValue(entry));
      });
      return result;
    }
    if (typeof value === "object") {
      ["url", "src", "fileUrl", "audioUrl", "path"].forEach(function (key) {
        if (typeof value[key] === "string") {
          var resolved = resolveUrl(value[key]);
          if (resolved) result.push(resolved);
        }
      });
    }
    return Array.from(new Set(result));
  }

  function indexAfter(path, names) {
    for (var i = 0; i < path.length - 1; i += 1) {
      if (names.indexOf(String(path[i])) !== -1 && /^\d+$/.test(String(path[i + 1]))) {
        return Number(path[i + 1]);
      }
    }
    return -1;
  }

  function kindForAudioField(fieldName) {
    if (/modelAudio|referenceAudio|answerAudio|standardAudio|stdAudio/i.test(fieldName)) {
      return "answer";
    }
    if (/questionAudio|promptAudio|askAudio/i.test(fieldName)) return "question";
    return "original";
  }

  function toAudioCandidates(content, info, taskInfo) {
    var result = [];
    if (!content || typeof content !== "object") return result;
    var visited = new WeakSet();
    var stack = [{ value: content, path: [] }];
    var steps = 0;
    candidateSequence = 0;

    while (stack.length && steps < 9000) {
      var frame = stack.pop();
      steps += 1;
      var value = frame.value;
      var path = frame.path;
      if (!value || typeof value !== "object") continue;
      if (visited.has(value)) continue;
      visited.add(value);

      var keys = Object.keys(value);
      for (var i = keys.length - 1; i >= 0; i -= 1) {
        var key = keys[i];
        if (STUDENT_BRANCH.test(key) || /student|user/i.test(key)) continue;
        var child;
        try {
          child = value[key];
        } catch (error) {
          continue;
        }
        if (child === null || child === undefined) continue;
        if (Array.isArray(child)) {
          for (var j = child.length - 1; j >= 0; j -= 1) {
            var entry = child[j];
            if (entry && typeof entry === "object") {
              stack.push({ value: entry, path: path.concat(key, j) });
            }
          }
          continue;
        }
        if (typeof child === "object") {
          if (AUDIO_FIELD.test(key)) {
            // 音频字段对象通常只含 url / beginPos 等属性，不再递归其内部。
            var nestedUrls = urlsFromValue(child);
            if (nestedUrls.length) {
              nestedUrls.forEach(function (url) {
                addCandidate(url, key, path, value, content, info, taskInfo, result);
              });
            }
          } else {
            stack.push({ value: child, path: path.concat(key) });
          }
          continue;
        }
        if (AUDIO_FIELD.test(key)) {
          urlsFromValue(child).forEach(function (url) {
            addCandidate(url, key, path, value, content, info, taskInfo, result);
          });
        }
      }
    }

    return result;
  }

  function addCandidate(url, fieldName, parentPath, parentValue, content, info, taskInfo, result) {
    var kind = kindForAudioField(fieldName);
    var groupIndex = indexAfter(parentPath, ["group", "groups"]);
    var questionIndex = indexAfter(parentPath, ["question", "questions"]);
    var itemName = readText(info.itemName);
    var paperTitle = readText(taskInfo && taskInfo.taskName) || itemName;

    // 只保留该题型的第一段主录音（group.audio）。questionAudio / audioUrl
    // 通常是题目标题或提问语音，不能算英语原文；feedback.answer 等学生数据已在上层跳过。
    if (kind === "answer") return;
    var isPrimaryGroupAudio =
      fieldName === "audio" && questionIndex < 0 && groupIndex === 0;
    if (!isPrimaryGroupAudio) {
      return;
    }

    var section = paperTitle === itemName ? "" : itemName;

    result.push({
      key: audioKey(url),
      url: url,
      kind: kind,
      typeLabel: kind === "answer" ? "参考答案" : "原文",
      section: section,
      questionNumber: "",
      subNumber: "",
      sentenceNo: "",
      context: fieldName,
      source: "classroom",
      pageType: "classroom",
      firstSeen: Date.now(),
      sequence: candidateSequence++
    });
  }

  function classroomSnapshot() {
    try {
      var state = window.globalStore && window.globalStore.state;
      var item = state && state.item;
      var info = item && item.itemInfo;
      if (!info) return null;
      var taskInfo = item.taskInfo || {};
      var content = info.itemContent;
      if (typeof content === "string") {
        try {
          content = JSON.parse(content);
        } catch (error) {
          content = null;
        }
      }
      if (!content || typeof content !== "object") return null;
      var signature = [
        readText(taskInfo.taskName),
        readText(info.itemName),
        readText(info.itemIndex),
        readText(info.itemId),
        readText(taskInfo.taskId)
      ].join("|");
      if (
        classroomMemo.sig === signature &&
        classroomMemo.contentRef === content &&
        classroomMemo.snapshot
      ) {
        return classroomMemo.snapshot;
      }
      var candidates = toAudioCandidates(content, info, taskInfo);
      var taskId = readText(taskInfo.taskId);
      var itemName = readText(info.itemName);
      var paperTitle = readText(taskInfo.taskName) || itemName;
      classroomMemo = {
        sig: signature,
        contentRef: content,
        snapshot: {
          appType: "classroom",
          paperTitle: paperTitle,
          paperKey: taskId ? "classroom:" + taskId : "",
          pageTitle: "课堂讲评",
          candidates: candidates
        }
      };
      return classroomMemo.snapshot;
    } catch (error) {
      return null;
    }
  }

  function setAppSnapshot() {
    try {
      var app = window.setApp;
      if (!app || typeof app !== "object") return null;
      var titles = [];
      try {
        titles.push(readText(app.homework_name));
      } catch (error) {}
      try {
        if (app.struct) titles.push(readText(app.struct.name));
      } catch (error) {}
      try {
        if (app.homework) titles.push(readText(app.homework.name));
      } catch (error) {}
      try {
        if (app.now_work && app.now_work.set && app.now_work.set[0]) {
          titles.push(readText(app.now_work.set[0].name));
        }
      } catch (error) {}
      var title = titles.find(function (entry) {
        return entry && entry.length >= 2;
      }) || "";
      if (!title) return null;
      var type = pageType();
      return {
        appType: type,
        paperTitle: title,
        paperKey: urlPaperKey(type),
        pageTitle: "",
        candidates: []
      };
    } catch (error) {
      return null;
    }
  }

  function collectSnapshot() {
    var type = pageType();
    var snapshot = null;
    if (type === "classroom") {
      snapshot = classroomSnapshot();
    } else {
      snapshot = setAppSnapshot();
    }
    if (!snapshot) {
      snapshot = {
        appType: type,
        paperTitle: "",
        paperKey: urlPaperKey(type),
        pageTitle: "",
        candidates: []
      };
    }
    snapshot.origin = location.origin;
    snapshot.pathname = location.pathname;
    snapshot.pageType = type;
    snapshot.title = clean(document.title);
    return snapshot;
  }

  function postSnapshot(force) {
    var snapshot = collectSnapshot();
    var signature = JSON.stringify([
      snapshot.paperKey,
      snapshot.paperTitle,
      snapshot.candidates.map(function (item) {
        return [
          item.key,
          item.kind,
          item.section,
          item.questionNumber,
          item.subNumber,
          item.typeLabel
        ];
      })
    ]);
    if (!force && signature === lastSnapshotSignature) return;
    lastSnapshotSignature = signature;
    post("PAGE_SNAPSHOT", { snapshot: snapshot });
  }

  function classroomCandidatesForUrl(url) {
    var snapshot = classroomSnapshot();
    if (!snapshot || !snapshot.candidates) return null;
    var key = audioKey(url);
    var matches = snapshot.candidates.filter(function (item) {
      return item.key === key;
    });
    if (!matches.length) return null;
    return matches.sort(function (a, b) {
      var rank = { full: 1, original: 2, question: 3, answer: 4 };
      return (rank[b.kind] || 0) - (rank[a.kind] || 0);
    })[0];
  }

  function reportMedia(element) {
    try {
      if (!element || element.tagName !== "AUDIO") return;
      var url = resolveUrl(element.currentSrc || element.src || element.getAttribute("src"));
      if (!url) return;
      var key = audioKey(url);
      var now = performance.now();
      if (lastMediaReport.key === key && now - lastMediaReport.time < 260) return;
      lastMediaReport = { key: key, time: now };
      var matched = pageType() === "classroom" ? classroomCandidatesForUrl(url) : null;
      post("MEDIA_PLAY", { url: url, key: key, matched: matched });
    } catch (error) {
      // 保持页面播放逻辑不受影响。
    }
  }

  if (window.HTMLMediaElement && typeof window.HTMLMediaElement.prototype.play === "function") {
    var nativePlay = window.HTMLMediaElement.prototype.play;
    window.HTMLMediaElement.prototype.play = function () {
      reportMedia(this);
      return nativePlay.apply(this, arguments);
    };
  }

  document.addEventListener(
    "play",
    function (event) {
      var target = event.target;
      if (target && target.tagName === "AUDIO") reportMedia(target);
    },
    true
  );

  window.addEventListener("message", function (event) {
    if (event.source !== window) return;
    var data = event.data;
    if (!data || data.source !== "etsd-content") return;
    if (data.type === "REQUEST_SNAPSHOT") postSnapshot(true);
  });

  setInterval(function () {
    postSnapshot(false);
  }, SNAPSHOT_INTERVAL_MS);

  setTimeout(function () {
    postSnapshot(true);
  }, 180);
})();
