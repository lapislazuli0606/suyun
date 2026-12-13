/* ============================================================
   春水 · 轻量 Markdown 排印
   支持：标题、段落、粗体、斜体、删除线、链接、图片、
        引用、有序/无序列表、代码块、行内代码、分隔线。
   所有 HTML 一律转义，避免正文里混入脚本。
   ============================================================ */
(function () {
  "use strict";

  var CJK =
    /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f\u3040-\u30ff]/;

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  /* 文本已被 esc() 处理过，这里只需处理引号 */
  function attr(value) {
    return String(value || "")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    var u = String(url || "").trim();
    if (!u) return "#";
    if (/^(https?:\/\/|\/\/|mailto:)/i.test(u)) return u;
    if (/^(\/|\.\/|\.\.\/|#)/.test(u)) return u;
    if (/^[a-z0-9_\-./%]+\.(png|jpe?g|webp|gif|svg|avif|mp4)$/i.test(u)) return u;
    if (/^assets\//i.test(u)) return u;
    return "#";
  }

  function isExternal(url) {
    return /^(https?:\/\/|\/\/)/i.test(url);
  }

  /* ---------- 行内 ---------- */

  function formatText(text) {
    var t = text;

    t = t.replace(/!\[([^\]]*)\]\(\s*([^)\s]+)\s*\)/g, function (m, alt, src) {
      var url = safeUrl(src);
      if (url === "#") return m;
      return (
        '<img src="' +
        attr(url) +
        '" alt="' +
        attr(alt) +
        '" loading="lazy" decoding="async">'
      );
    });

    t = t.replace(/\[([^\]]+)\]\(\s*([^)\s]+)\s*\)/g, function (m, label, href) {
      var url = safeUrl(href);
      if (url === "#") return m;
      var extra = isExternal(url)
        ? ' target="_blank" rel="noopener noreferrer"'
        : "";
      return '<a href="' + attr(url) + '"' + extra + ">" + label + "</a>";
    });

    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    t = t.replace(/~~([^~]+)~~/g, "<del>$1</del>");

    return t;
  }

  function renderInline(text) {
    var parts = String(text).split(/(`[^`\n]+`)/g);
    var out = "";
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.length > 1 && p.charAt(0) === "`" && p.charAt(p.length - 1) === "`") {
        out += "<code>" + esc(p.slice(1, -1)) + "</code>";
      } else {
        out += formatText(esc(p));
      }
    }
    return out.replace(/\n/g, "<br>");
  }

  function joinLines(lines) {
    var out = "";
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (i === 0) {
        out = line;
        continue;
      }
      var prev = out.slice(-1);
      var next = line.charAt(0);
      out += CJK.test(prev) || CJK.test(next) ? "" : " ";
      out += line;
    }
    return out;
  }

  /* ---------- 块 ---------- */

  var FENCE = /^\s{0,3}(```|~~~)\s*([\w+#-]*)\s*$/;
  var HEADING = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/;
  var HR = /^\s{0,3}((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/;
  var QUOTE = /^\s{0,3}>\s?/;
  var UL = /^\s{0,3}[-*+]\s+/;
  var OL = /^\s{0,3}\d{1,3}[.)]\s+/;

  function isBlockStart(line) {
    return (
      FENCE.test(line) ||
      HEADING.test(line) ||
      HR.test(line) ||
      QUOTE.test(line) ||
      UL.test(line) ||
      OL.test(line)
    );
  }

  function renderBlocks(lines) {
    var out = [];
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];

      if (!line.trim()) {
        i++;
        continue;
      }

      var fence = line.match(FENCE);
      if (fence) {
        var code = [];
        var lang = fence[2] || "";
        i++;
        while (i < lines.length && !FENCE.test(lines[i])) {
          code.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++; // 跳过收尾的 ```
        out.push(
          '<pre class="code-block"' +
            (lang ? ' data-lang="' + attr(lang) + '"' : "") +
            "><code>" +
            esc(code.join("\n")) +
            "</code></pre>"
        );
        continue;
      }

      var heading = line.match(HEADING);
      if (heading) {
        var level = heading[1].length;
        out.push(
          "<h" +
            level +
            ">" +
            renderInline(heading[2]) +
            "</h" +
            level +
            ">"
        );
        i++;
        continue;
      }

      if (HR.test(line)) {
        out.push("<hr>");
        i++;
        continue;
      }

      if (QUOTE.test(line)) {
        var quoted = [];
        while (i < lines.length && QUOTE.test(lines[i])) {
          quoted.push(lines[i].replace(QUOTE, ""));
          i++;
        }
        out.push("<blockquote>" + renderBlocks(quoted).join("") + "</blockquote>");
        continue;
      }

      if (UL.test(line) || OL.test(line)) {
        var ordered = OL.test(line);
        var items = [];
        while (i < lines.length && (UL.test(lines[i]) || OL.test(lines[i]))) {
          var item = lines[i].replace(ordered ? OL : UL, "");
          i++;
          /* 续行：直到空行或下一个块 */
          while (
            i < lines.length &&
            lines[i].trim() &&
            !isBlockStart(lines[i]) &&
            !UL.test(lines[i]) &&
            !OL.test(lines[i])
          ) {
            item += "\n" + lines[i].trim();
            i++;
          }
          items.push(item);
        }
        var tag = ordered ? "ol" : "ul";
        out.push(
          "<" +
            tag +
            ' class="md-list">' +
            items
              .map(function (text) {
                return "<li>" + renderInline(text) + "</li>";
              })
              .join("") +
            "</" +
            tag +
            ">"
        );
        continue;
      }

      var para = [];
      var hardBreak = false;
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
        if (/ {2}$/.test(lines[i])) hardBreak = true;
        para.push(lines[i].replace(/\s+$/, ""));
        i++;
      }
      if (hardBreak) {
        out.push(
          "<p>" +
            para
              .map(function (line) {
                return renderInline(line.trim());
              })
              .join("<br>") +
            "</p>"
        );
      } else {
        out.push(
          "<p>" +
            renderInline(
              joinLines(
                para.map(function (line) {
                  return line.trim();
                })
              )
            ) +
            "</p>"
        );
      }
    }

    return out;
  }

  function render(source) {
    var text = String(source == null ? "" : source)
      .replace(/^\uFEFF/, "")
      .replace(/\r\n?/g, "\n")
      .replace(/\t/g, "  ");
    return renderBlocks(text.split("\n")).join("\n");
  }

  window.SuyunMarkdown = { render: render, escape: esc };
})();
