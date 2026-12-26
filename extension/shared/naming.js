(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.EtsdNaming = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var PRESETS = {
    standard: {
      label: "标准命名",
      description: "试卷名 · 题目类型 · 原文",
      pattern: "{paper}_{section}_{type}"
    },
    compact: {
      label: "精简命名",
      description: "试卷名 · 题目类型",
      pattern: "{paper}_{section}"
    },
    typeFirst: {
      label: "题型优先",
      description: "题目类型 · 原文 · 试卷名",
      pattern: "{section}_{type}_{paper}"
    }
  };

  var KIND_INFO = {
    original: { label: "原文", rank: 2 },
    answer: { label: "参考答案", rank: 4 },
    full: { label: "全文音频", rank: 1 },
    question: { label: "题目原文", rank: 3 }
  };

  var RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  var ILLEGAL_FILENAME = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;
  var MAX_FILENAME_BYTES = 168;

  function clean(value) {
    if (value === null || value === undefined) return "";
    return String(value).replace(/\s+/g, " ").trim();
  }

  function utf8Length(value) {
    var bytes = 0;
    for (var i = 0; i < value.length; i += 1) {
      var code = value.charCodeAt(i);
      if (code < 0x80) bytes += 1;
      else if (code < 0x800) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff) {
        bytes += 4;
        i += 1;
      } else bytes += 3;
    }
    return bytes;
  }

  function truncateUtf8(value, maxBytes) {
    var result = "";
    var bytes = 0;
    for (var char of String(value)) {
      var code = char.codePointAt(0);
      var size = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
      if (bytes + size > maxBytes) break;
      result += char;
      bytes += size;
    }
    return result;
  }

  function safeSegment(value, maxBytes) {
    var result = clean(value)
      .replace(ILLEGAL_FILENAME, " ")
      .replace(/[. ]+/g, " ")
      .trim();
    if (!result) return "";
    if (maxBytes) {
      result = truncateUtf8(result, maxBytes).replace(/[. ]+$/g, "").trim();
    }
    if (RESERVED_NAME.test(result)) result = "_" + result;
    return result;
  }

  function stripKnownAudioExtension(value) {
    return clean(value).replace(/\.(mp3|wav|m4a|aac|ogg|oga|flac|opus)$/i, "");
  }

  function normalizeNumber(value) {
    var match = clean(value).match(/\d+/);
    if (!match) return "";
    var number = parseInt(match[0], 10);
    return Number.isFinite(number) ? String(number) : "";
  }

  function extensionOf(url) {
    var allowed = /^(mp3|wav|m4a|aac|ogg|oga|flac|opus|webm)$/i;
    try {
      var parsed = new URL(String(url));
      var match = parsed.pathname.match(/\.([a-z0-9]+)$/i);
      if (match && allowed.test(match[1])) return match[1].toLowerCase();
    } catch (error) {
      var fallback = String(url || "").split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i);
      if (fallback && allowed.test(fallback[1])) return fallback[1].toLowerCase();
    }
    return "mp3";
  }

  function normalizeKey(url) {
    var raw = clean(url);
    if (!raw) return "";
    try {
      var parsed = new URL(raw.startsWith("//") ? "https:" + raw : raw);
      return parsed.origin + parsed.pathname;
    } catch (error) {
      return raw.split("#")[0].split("?")[0];
    }
  }

  function kindLabel(kind, customLabel) {
    return clean(stripKnownAudioExtension(customLabel)) || (KIND_INFO[kind] && KIND_INFO[kind].label) || "音频";
  }

  function kindRank(kind) {
    return (KIND_INFO[kind] && KIND_INFO[kind].rank) || 0;
  }

  function assemble(pattern, tokens) {
    var pieces = String(pattern)
      .split("_")
      .map(function (piece) {
        return piece
          .replace(/\{([a-zA-Z]+)\}/g, function (_, key) {
            return tokens[key] || "";
          })
          .trim();
      })
      .filter(Boolean);
    return pieces
      .filter(function (piece, index) {
        return index === 0 || piece !== pieces[index - 1];
      })
      .join("_")
      .replace(/_+/g, "_")
      .replace(/^[_\-\s]+|[_\-\s]+$/g, "");
  }

  function namingTokens(item, options) {
    var opts = options || {};
    var paper = safeSegment(
      stripKnownAudioExtension(opts.paperTitle || item.paperTitle || "未命名试卷"),
      150
    );
    var section = safeSegment(item.section || "", 64);
    var type = safeSegment(kindLabel(item.kind, item.typeLabel || opts.typeLabel), 28);
    return {
      paper: paper || "未命名试卷",
      section: section,
      type: type
    };
  }

  function filenameFor(item, options) {
    var opts = options || {};
    var presetId = Object.prototype.hasOwnProperty.call(PRESETS, opts.namingPreset)
      ? opts.namingPreset
      : "standard";
    var tokens = namingTokens(item, opts);
    var pattern = PRESETS[presetId].pattern;
    var base = assemble(pattern, tokens);
    if (!base) base = "E听说音频";

    var ext = extensionOf(item.url);
    var suffix = "." + ext;
    var maxBaseBytes = MAX_FILENAME_BYTES - utf8Length(suffix);
    if (utf8Length(base) > maxBaseBytes) {
      // 优先缩短试卷名与题型，保留音频类型等最有检索价值的尾部信息。
      var overflow = utf8Length(base) - maxBaseBytes;
      var paperBytes = utf8Length(tokens.paper);
      var reducedPaperBytes = Math.max(24, paperBytes - overflow - 2);
      if (reducedPaperBytes < paperBytes) {
        tokens.paper = truncateUtf8(tokens.paper, reducedPaperBytes).replace(/[_\-\s.]+$/g, "");
        base = assemble(pattern, tokens);
      }
      if (utf8Length(base) > maxBaseBytes) {
        overflow = utf8Length(base) - maxBaseBytes;
        var sectionBytes = utf8Length(tokens.section);
        var reducedSectionBytes = Math.max(12, sectionBytes - overflow - 2);
        if (reducedSectionBytes < sectionBytes) {
          tokens.section = truncateUtf8(tokens.section, reducedSectionBytes).replace(/[_\-\s.]+$/g, "");
          base = assemble(pattern, tokens);
        }
      }
      if (utf8Length(base) > maxBaseBytes) {
        base = truncateUtf8(base, maxBaseBytes).replace(/[_\-\s.]+$/g, "");
      }
    }
    base = base.replace(ILLEGAL_FILENAME, " ").trim().replace(/[. ]+$/g, "");
    if (!base) base = "E听说音频";
    if (RESERVED_NAME.test(base)) base = "_" + base;
    return base + suffix;
  }

  function downloadPathFor(item, options) {
    var opts = options || {};
    var filename = filenameFor(item, opts);
    if (!opts.archiveByPaper) return filename;
    var folder = safeSegment(
      stripKnownAudioExtension(opts.paperTitle || item.paperTitle || "未命名试卷"),
      60
    );
    return "E听说原文/" + (folder || "未命名试卷") + "/" + filename;
  }

  function folderHintFor(options) {
    var opts = options || {};
    if (!opts.archiveByPaper) return "下载";
    var folder = safeSegment(
      stripKnownAudioExtension(opts.paperTitle || "未命名试卷"),
      60
    );
    return "下载/E听说原文/" + (folder || "未命名试卷");
  }

  function candidateKey(url) {
    return normalizeKey(url);
  }

  function mergeCandidate(existing, incoming) {
    if (!existing) return incoming;
    if (!incoming) return existing;

    var incomingWins = kindRank(incoming.kind) > kindRank(existing.kind);
    var preferred = incomingWins ? incoming : existing;
    var fallback = incomingWins ? existing : incoming;
    var merged = Object.assign({}, fallback, preferred);

    [
      "paperTitle",
      "section",
      "questionNumber",
      "subNumber",
      "sentenceNo",
      "typeLabel",
      "context",
      "pageType"
    ].forEach(function (field) {
      if (!clean(merged[field]) && clean(fallback[field])) merged[field] = fallback[field];
    });

    merged.key = existing.key || incoming.key || candidateKey(existing.url || incoming.url);
    merged.url = clean(preferred.url) || clean(fallback.url);
    merged.clicked = Boolean(existing.clicked || incoming.clicked);
    merged.sequence = Math.min(
      Number.isFinite(existing.sequence) ? existing.sequence : Number.MAX_SAFE_INTEGER,
      Number.isFinite(incoming.sequence) ? incoming.sequence : Number.MAX_SAFE_INTEGER
    );
    if (merged.sequence === Number.MAX_SAFE_INTEGER) merged.sequence = 0;
    merged.firstSeen = Math.min(
      Number(existing.firstSeen) || Date.now(),
      Number(incoming.firstSeen) || Date.now()
    );
    if (existing.sentenceNo && incoming.sentenceNo && existing.sentenceNo !== incoming.sentenceNo) {
      // 同一 URL 被多句复用时，下载到的其实是完整文件，不按单句命名。
      merged.sentenceNo = "";
    } else if (!existing.sentenceNo || !incoming.sentenceNo) {
      merged.sentenceNo = "";
    }
    return merged;
  }

  function presetList() {
    return Object.keys(PRESETS).map(function (id) {
      return {
        id: id,
        label: PRESETS[id].label,
        description: PRESETS[id].description
      };
    });
  }

  return {
    PRESETS: PRESETS,
    KIND_INFO: KIND_INFO,
    clean: clean,
    utf8Length: utf8Length,
    truncateUtf8: truncateUtf8,
    safeSegment: safeSegment,
    normalizeNumber: normalizeNumber,
    extensionOf: extensionOf,
    normalizeKey: normalizeKey,
    candidateKey: candidateKey,
    kindLabel: kindLabel,
    kindRank: kindRank,
    filenameFor: filenameFor,
    downloadPathFor: downloadPathFor,
    folderHintFor: folderHintFor,
    mergeCandidate: mergeCandidate,
    presetList: presetList
  };
});
