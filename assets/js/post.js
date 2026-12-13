/* ============================================================
   春水 · 文章页
   按 ?p=slug 读取目录与正文，排印成篇
   ============================================================ */
(function () {
  "use strict";

  var Suyun = window.Suyun;
  var state = { posts: [], meta: null, index: -1 };

  function el(id) {
    return document.getElementById(id);
  }

  function showMissing(title, note, canRetry) {
    var loading = el("articleLoading");
    var view = el("articleView");
    if (loading) loading.hidden = true;
    if (view) view.hidden = true;
    el("missingTitle").textContent = title;
    el("missingNote").textContent = note;
    el("retryBtn").hidden = !canRetry;
    el("articleMissing").hidden = false;
    var progress = el("progress");
    if (progress) progress.hidden = true;
  }

  function metaHtml(meta, minutes) {
    var parts = [];
    if (meta.date) {
      parts.push({
        html:
          '<time datetime="' +
          Suyun.escapeAttr(meta.date) +
          '">' +
          Suyun.escapeHtml(Suyun.formatDateCN(meta.date)) +
          "</time>",
      });
    }
    if (meta.tags.length) {
      parts.push({
        html:
          '<span class="meta-tags">' +
          meta.tags
            .map(function (tag) {
              return "#" + Suyun.escapeHtml(tag);
            })
            .join(" · ") +
          "</span>",
      });
    }
    parts.push({ html: "<span>约 " + minutes + " 分钟</span>" });
    if (meta.chars) {
      parts.push({
        html: '<span class="meta-chars">' + meta.chars + " 字</span>",
        cls: "chars",
      });
    }

    var out = [];
    parts.forEach(function (part, index) {
      if (index) {
        out.push(
          '<span class="sep' + (part.cls ? " sep-" + part.cls : "") + '">·</span>'
        );
      }
      out.push(part.html);
    });
    return out.join("");
  }

  function navCell(post, label, isNext) {
    if (!post) {
      return (
        '<div class="nav-cell' +
        (isNext ? " is-next" : "") +
        '"><span class="nav-label">' +
        label +
        '</span><span class="nav-empty">已无文章</span></div>'
      );
    }
    return (
      '<div class="nav-cell' +
      (isNext ? " is-next" : "") +
      '">' +
      '<span class="nav-label">' +
      label +
      "</span>" +
      '<a href="' +
      Suyun.escapeAttr(Suyun.postUrl(post.slug)) +
      '"><span class="nav-title">' +
      Suyun.escapeHtml(post.title) +
      "</span></a></div>"
    );
  }

  function renderNav() {
    var index = state.index;
    var newer = index > 0 ? state.posts[index - 1] : null;
    var older =
      index >= 0 && index < state.posts.length - 1
        ? state.posts[index + 1]
        : null;
    el("postNav").innerHTML =
      navCell(newer, "较新一篇", false) + navCell(older, "较早一篇", true);
  }

  function initProgress() {
    var bar = el("progress");
    if (!bar) return;
    bar.hidden = false;
    var ticking = false;

    function update() {
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var ratio = max > 0 ? window.scrollY / max : 0;
      ratio = Math.min(1, Math.max(0, ratio));
      bar.style.width = (ratio * 100).toFixed(2) + "%";
      ticking = false;
    }

    window.addEventListener(
      "scroll",
      function () {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(update);
      },
      { passive: true }
    );
    window.addEventListener("resize", update);
    window.addEventListener("load", update);
    update();
  }

  function renderHead(meta, minutes, dynasties) {
    var ids =
      Array.isArray(meta.dynasties) && meta.dynasties.length
        ? meta.dynasties
        : meta.dynasty
          ? [meta.dynasty]
          : [];
    var links = [];
    ids.forEach(function (id) {
      var name = Suyun.dynastyName(id, dynasties);
      if (!name) return;
      links.push(
        '<a href="index.html?d=' +
          encodeURIComponent(id) +
          '">' +
          Suyun.escapeHtml(name) +
          "</a>"
      );
    });
    if (links.length) {
      el("postKicker").innerHTML = links.join(
        '<span class="kicker-sep"> · </span>'
      );
    } else {
      el("postKicker").textContent = meta.tags[0] || "文章";
    }
    el("postTitle").textContent = meta.title;
    el("postMeta").innerHTML = metaHtml(meta, minutes);

    var desc = document.querySelector('meta[name="description"]');
    if (desc && meta.summary) desc.setAttribute("content", meta.summary);
    Suyun.setPageTitle(meta.title);
  }

  function loadBody(meta) {
    var url = Suyun.rawPostUrl(meta.slug, meta.updated || meta.date);
    return fetch(url, { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.text();
    });
  }

  function boot() {
    Suyun.setPageTitle("文章");
    var slug = "";
    try {
      slug = new URLSearchParams(window.location.search).get("p") || "";
    } catch (e) {
      slug = "";
    }
    if (!slug) {
      showMissing("未指定文章", "地址里缺少文章编号，请从卷首进入。", false);
      return;
    }

    Promise.all([Suyun.getPosts(), Suyun.getDynasties()]).then(function (data) {
      var posts = data[0];
      var dynasties = data[1];
      state.posts = posts;
      var meta = null;
      for (var i = 0; i < posts.length; i++) {
        if (posts[i].slug === slug) {
          meta = posts[i];
          state.index = i;
          break;
        }
      }

      if (!meta) {
        showMissing(
          "文章不见踪影",
          "它可能已被移走或改名；若是刚刚发布，请稍候一分钟再试。",
          true
        );
        return;
      }
      state.meta = meta;

      var minutes = meta.minutes || 1;
      renderHead(meta, minutes, dynasties);

      loadBody(meta)
        .then(function (markdown) {
          if (!markdown.trim()) {
            el("postBody").innerHTML =
              '<p class="missing-note">此篇暂无正文。</p>';
          } else {
            el("postBody").innerHTML = window.SuyunMarkdown.render(markdown);
          }
          el("articleLoading").hidden = true;
          el("articleView").hidden = false;
          renderNav();
          initProgress();
          document.dispatchEvent(
            new CustomEvent("suyun:article-ready", {
              detail: { slug: meta.slug, title: meta.title },
            })
          );
        })
        .catch(function (err) {
          console.warn("正文读取失败：", err);
          showMissing(
            "正文尚未就绪",
            "GitHub Pages 生成页面约需一分钟；若刚发布，请稍后再来。",
            true
          );
        });
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var retry = el("retryBtn");
    if (retry) {
      retry.addEventListener("click", function () {
        window.location.reload();
      });
    }
    boot();
  });
})();
