/* ============================================================
   春水集 · 卷首
   按朝代分区排目录；朝代可在提笔台随时增删改
   ============================================================ */
(function () {
  "use strict";

  var Suyun = window.Suyun;
  var state = { posts: [], dynasties: [], current: "" };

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
    if (post.dynasties && post.dynasties.length > 1) {
      parts.push('<span class="post-cross">跨朝代</span>');
    }
    return parts.join('<span class="sep">·</span>');
  }

  function itemHtml(post, index) {
    return (
      '<a class="post-item" href="' +
      Suyun.escapeAttr(Suyun.postUrl(post.slug)) +
      '" style="--i:' +
      Math.min(index, 10) +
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

  function validDynasty(id) {
    if (!id) return "";
    for (var i = 0; i < state.dynasties.length; i++) {
      if (state.dynasties[i].id === id) return id;
    }
    return "";
  }

  function postDynasties(post) {
    var source = Array.isArray(post.dynasties) && post.dynasties.length
      ? post.dynasties
      : post.dynasty
        ? [post.dynasty]
        : [];
    var out = [];
    source.forEach(function (id) {
      if (validDynasty(id) && out.indexOf(id) < 0) out.push(id);
    });
    return out;
  }

  function countsByDynasty() {
    var counts = { __all: state.posts.length, __none: 0 };
    state.dynasties.forEach(function (item) {
      counts[item.id] = 0;
    });
    state.posts.forEach(function (post) {
      var ids = postDynasties(post);
      if (!ids.length) counts.__none += 1;
      else {
        ids.forEach(function (id) {
          counts[id] += 1;
        });
      }
    });
    return counts;
  }

  function renderIndex() {
    var box = el("dynastyIndex");
    var wrap = box.parentElement;
    if (!state.posts.length) {
      wrap.hidden = true;
      box.innerHTML = "";
      return;
    }
    wrap.hidden = false;

    var counts = countsByDynasty();
    var countHtml = function (n) {
      return n > 0 ? '<span class="dynasty-count">' + n + "</span>" : "";
    };
    var chips = [
      '<button type="button" class="dynasty-chip" data-dynasty="" aria-pressed="' +
        (state.current === "" ? "true" : "false") +
        '">全部' +
        countHtml(counts.__all) +
        "</button>",
    ];

    state.dynasties.forEach(function (item) {
      chips.push(
        '<button type="button" class="dynasty-chip" data-dynasty="' +
          Suyun.escapeAttr(item.id) +
          '" aria-pressed="' +
          (state.current === item.id ? "true" : "false") +
          '">' +
          Suyun.escapeHtml(item.name) +
          countHtml(counts[item.id]) +
          "</button>"
      );
    });

    if (counts.__none > 0 || state.current === "__none") {
      chips.push(
        '<button type="button" class="dynasty-chip" data-dynasty="__none" aria-pressed="' +
          (state.current === "__none" ? "true" : "false") +
          '">未分卷<span class="dynasty-count">' +
          counts.__none +
          "</span></button>"
      );
    }

    box.innerHTML = chips.join("");
  }

  function groups() {
    var map = {};
    var out = state.dynasties.map(function (item) {
      var group = { id: item.id, name: item.name, posts: [] };
      map[item.id] = group;
      return group;
    });
    var none = { id: "__none", name: "未分卷", posts: [] };
    state.posts.forEach(function (post) {
      var ids = postDynasties(post);
      if (!ids.length) {
        none.posts.push(post);
      } else {
        ids.forEach(function (id) {
          map[id].posts.push(post);
        });
      }
    });
    if (none.posts.length) out.push(none);
    return out;
  }

  function groupHtml(group) {
    var anchor = group.id === "__none" ? "dynasty-uncategorized" : "dynasty-" + group.id;
    var items = group.posts
      .map(function (post, index) {
        return itemHtml(post, index);
      })
      .join("");
    return (
      '<section class="dynasty-group" id="' +
      Suyun.escapeAttr(anchor) +
      '">' +
      '<header class="dynasty-group-head">' +
      '<h2 class="dynasty-group-title">' +
      Suyun.escapeHtml(group.name) +
      "</h2>" +
      '<span class="dynasty-group-count">' +
      group.posts.length +
      " 篇</span>" +
      "</header>" +
      '<div class="post-list">' +
      items +
      "</div></section>"
    );
  }

  function renderSections() {
    var box = el("postSections");
    var empty = el("emptyState");

    if (!state.posts.length) {
      box.innerHTML = "";
      box.hidden = true;
      empty.hidden = false;
      return;
    }

    empty.hidden = true;
    box.hidden = false;

    var all = groups();
    var selected =
      state.current === ""
        ? all.filter(function (group) {
            return group.posts.length > 0;
          })
        : all.filter(function (group) {
            return group.id === state.current;
          });

    if (!selected.length || !selected[0].posts.length) {
      box.innerHTML =
        '<p class="list-note">此朝尚无文章。<button type="button" class="link-button" data-clear-dynasty>看全部</button></p>';
      return;
    }

    if (state.current === "") {
      box.innerHTML = selected.map(groupHtml).join("");
    } else {
      box.innerHTML = groupHtml(selected[0]);
    }
  }

  function syncUrl() {
    var url = new URL(window.location.href);
    if (state.current) url.searchParams.set("d", state.current);
    else url.searchParams.delete("d");
    window.history.replaceState(
      null,
      "",
      url.pathname + (url.search || "") + url.hash
    );
  }

  function setFilter(value, shouldScroll) {
    state.current = value;
    syncUrl();
    renderIndex();
    renderSections();
    if (shouldScroll) {
      var top = el("dynastyIndex").parentElement.offsetTop - 18;
      if (window.scrollY > top) {
        window.scrollTo({ top: top, behavior: "smooth" });
      }
    }
  }

  function init() {
    var initial = "";
    try {
      initial = new URLSearchParams(window.location.search).get("d") || "";
    } catch (e) {
      initial = "";
    }

    document.addEventListener("click", function (event) {
      var chip = event.target.closest("[data-dynasty]");
      if (chip) {
        setFilter(chip.getAttribute("data-dynasty") || "", true);
        return;
      }
      if (event.target.closest("[data-clear-dynasty]")) {
        setFilter("", true);
      }
    });

    Promise.all([Suyun.getPosts(), Suyun.getDynasties()]).then(function (data) {
      state.posts = data[0];
      state.dynasties = data[1];
      if (initial === "__none") state.current = "__none";
      else if (initial && validDynasty(initial)) state.current = initial;
      else state.current = "";
      renderIndex();
      renderSections();
      syncUrl();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
