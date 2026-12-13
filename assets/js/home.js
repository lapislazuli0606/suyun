/* ============================================================
   春水 · 卷首
   读取 data/posts.json，排出文集目录
   ============================================================ */
(function () {
  "use strict";

  var Suyun = window.Suyun;
  var state = { posts: [], tag: "" };

  function el(id) {
    return document.getElementById(id);
  }

  function metaParts(post) {
    var parts = [];
    if (post.date) {
      parts.push(
        '<time datetime="' +
          Suyun.escapeAttr(post.date) +
          '">' +
          Suyun.escapeHtml(Suyun.formatDateCN(post.date)) +
          "</time>"
      );
    }
    if (post.minutes) {
      parts.push("<span>约 " + post.minutes + " 分钟</span>");
    } else if (post.chars) {
      parts.push("<span>" + post.chars + " 字</span>");
    }
    if (post.tags.length) {
      parts.push(
        '<span class="post-tags">' +
          post.tags
            .map(function (tag) {
              return "#" + Suyun.escapeHtml(tag);
            })
            .join(" · ") +
          "</span>"
      );
    }
    return parts.join('<span class="sep">·</span>');
  }

  function itemHtml(post, index) {
    var href = Suyun.postUrl(post.slug);
    var style = "--i:" + Math.min(index, 10);
    return (
      '<a class="post-item" href="' +
      Suyun.escapeAttr(href) +
      '" style="' +
      style +
      '">' +
      '<span class="post-no" aria-hidden="true">' +
      Suyun.escapeHtml(Suyun.cnOrdinal(index + 1)) +
      "</span>" +
      '<span class="post-main">' +
      '<h2 class="post-title">' +
      Suyun.escapeHtml(post.title) +
      "</h2>" +
      (post.summary
        ? '<span class="post-summary">' +
          Suyun.escapeHtml(post.summary) +
          "</span>"
        : "") +
      '<span class="post-meta">' +
      metaParts(post) +
      "</span>" +
      "</span>" +
      "</a>"
    );
  }

  function visiblePosts() {
    if (!state.tag) return state.posts;
    return state.posts.filter(function (post) {
      return post.tags.indexOf(state.tag) >= 0;
    });
  }

  function renderList() {
    var list = el("postList");
    var empty = el("emptyState");
    var posts = visiblePosts();

    if (!state.posts.length) {
      list.innerHTML = "";
      list.hidden = true;
      empty.hidden = false;
      return;
    }

    empty.hidden = true;
    list.hidden = false;

    if (!posts.length) {
      list.innerHTML =
        '<p class="list-note">此标签下尚无文章。<button type="button" class="link-button" data-clear-tag>看全部</button></p>';
      return;
    }

    list.innerHTML = posts
      .map(function (post, index) {
        return itemHtml(post, index);
      })
      .join("");
  }

  function renderTags() {
    var bar = el("tagbar");
    var tags = [];
    state.posts.forEach(function (post) {
      post.tags.forEach(function (tag) {
        if (tags.indexOf(tag) < 0) tags.push(tag);
      });
    });

    if (!tags.length) {
      bar.hidden = true;
      bar.innerHTML = "";
      return;
    }

    bar.hidden = false;
    bar.innerHTML =
      '<button type="button" class="tag-filter" data-tag="" aria-pressed="' +
      (state.tag === "" ? "true" : "false") +
      '">全部</button>' +
      tags
        .map(function (tag) {
          return (
            '<button type="button" class="tag-filter" data-tag="' +
            Suyun.escapeAttr(tag) +
            '" aria-pressed="' +
            (state.tag === tag ? "true" : "false") +
            '">' +
            Suyun.escapeHtml(tag) +
            "</button>"
          );
        })
        .join("");
  }

  function setTag(tag) {
    state.tag = tag;
    var buttons = document.querySelectorAll(".tag-filter");
    Array.prototype.forEach.call(buttons, function (button) {
      var value = button.getAttribute("data-tag") || "";
      button.setAttribute("aria-pressed", value === tag ? "true" : "false");
    });
    renderList();
    var top = el("tagbar");
    if (top && window.scrollY > top.offsetTop) {
      window.scrollTo({ top: top.offsetTop - 16, behavior: "smooth" });
    }
  }

  function init() {
    document.addEventListener("click", function (event) {
      var tagBtn = event.target.closest("[data-tag]");
      if (tagBtn) {
        setTag(tagBtn.getAttribute("data-tag") || "");
        return;
      }
      if (event.target.closest("[data-clear-tag]")) {
        setTag("");
      }
    });

    Suyun.getPosts().then(function (posts) {
      state.posts = posts;
      renderTags();
      renderList();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
