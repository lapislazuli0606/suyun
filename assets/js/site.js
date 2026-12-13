/* ============================================================
   春水 · 公共脚本
   主题、站点信息、日期、文章目录读取、提示与回到顶部
   ============================================================ */
(function () {
  "use strict";

  var DEFAULTS = {
    siteName: "春水集",
    tagline: "只有相思无尽处",
    author: "临溪主人",
    intro: "",
    motto: "情知木石无云补",
    dataPath: "data/posts.json",
    postsPath: "posts/",
    dynastiesPath: "data/dynasties.json",
    commentsApi: "",
    dynasties: [],
    repo: { owner: "", name: "", branch: "main", dir: "" },
  };

  var raw = window.SITE_CONFIG || {};
  var cfg = {};
  Object.keys(DEFAULTS).forEach(function (key) {
    if (key === "repo") return;
    cfg[key] = raw[key] != null && raw[key] !== "" ? raw[key] : DEFAULTS[key];
  });
  cfg.repo = Object.assign({}, DEFAULTS.repo, raw.repo || {});
  window.Suyun = window.Suyun || {};
  window.Suyun.cfg = cfg;

  var THEME_KEY = "suyun.theme";
  var CN_DIGITS = "〇一二三四五六七八九";
  var FIN_DIGITS = "〇壹貳叁肆伍陸柒捌玖";
  var CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;

  /* ---------- 小工具 ---------- */

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function cnNum(n) {
    n = Math.floor(Number(n));
    if (!isFinite(n) || n <= 0) return String(n || 0);
    if (n < 10) return CN_DIGITS.charAt(n);
    if (n < 20) return "十" + (n % 10 ? CN_DIGITS.charAt(n % 10) : "");
    if (n < 100) {
      return (
        CN_DIGITS.charAt(Math.floor(n / 10)) +
        "十" +
        (n % 10 ? CN_DIGITS.charAt(n % 10) : "")
      );
    }
    return String(n);
  }

  function cnOrdinal(n) {
    n = Math.floor(Number(n));
    if (!isFinite(n) || n <= 0) return String(n || 0);
    if (n < 10) return FIN_DIGITS.charAt(n);
    if (n < 20) return "拾" + (n % 10 ? FIN_DIGITS.charAt(n % 10) : "");
    if (n < 100) {
      return (
        FIN_DIGITS.charAt(Math.floor(n / 10)) +
        "拾" +
        (n % 10 ? FIN_DIGITS.charAt(n % 10) : "")
      );
    }
    return String(n);
  }

  function formatDateCN(value) {
    if (!value) return "";
    var m = String(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return String(value);
    var year = m[1]
      .split("")
      .map(function (d) {
        return CN_DIGITS.charAt(Number(d));
      })
      .join("");
    return year + "年" + cnNum(Number(m[2])) + "月" + cnNum(Number(m[3])) + "日";
  }

  function formatDateShort(value) {
    if (!value) return "";
    var m = String(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return String(value);
    return m[1] + "-" + pad2(m[2]) + "-" + pad2(m[3]);
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function todayISO() {
    var d = new Date();
    return (
      d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate())
    );
  }

  function readingMinutes(text) {
    var plain = String(text || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[#>*_`~\-|]/g, " ")
      .replace(/\s+/g, "");
    var count = plain.length;
    return Math.max(1, Math.round(count / 400));
  }

  function storeGet(key, fallback) {
    try {
      var v = window.localStorage.getItem(key);
      return v == null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }

  function storeSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function storeRemove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (e) {
      /* 忽略 */
    }
  }

  function storeJson(key, fallback) {
    var rawValue = storeGet(key, null);
    if (!rawValue) return fallback;
    try {
      return JSON.parse(rawValue);
    } catch (e) {
      return fallback;
    }
  }

  /* ---------- 主题 ---------- */

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "dark"
      ? "dark"
      : "light";
  }

  function applyTheme(theme, persist) {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.colorScheme = theme;
    var btn = $(".theme-toggle");
    if (btn) {
      btn.textContent = theme === "dark" ? "昼" : "夜";
      btn.setAttribute(
        "aria-label",
        theme === "dark" ? "切换为日间阅读" : "切换为夜间阅读"
      );
      btn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#111a14" : "#e9efdc");
    if (persist) storeSet(THEME_KEY, theme);
  }

  /* ---------- 站点信息 ---------- */

  function applySiteInfo() {
    $$("[data-site-name]").forEach(function (el) {
      el.textContent = cfg.siteName;
    });
    $$("[data-site-tagline]").forEach(function (el) {
      el.textContent = cfg.tagline;
    });
    $$("[data-site-seal]").forEach(function (el) {
      el.textContent = String(cfg.siteName).replace(/\s/g, "").slice(0, 2) || "笺";
    });
    $$("[data-site-note]").forEach(function (el) {
      el.textContent = cfg.intro;
    });
    $$("[data-site-motto]").forEach(function (el) {
      el.textContent = cfg.motto;
    });
    $$("[data-author]").forEach(function (el) {
      el.textContent = cfg.author;
    });
    $$("[data-year]").forEach(function (el) {
      el.textContent = String(new Date().getFullYear());
    });
  }

  function setPageTitle(title) {
    document.title = title ? title + " · " + cfg.siteName : cfg.siteName + " · " + cfg.tagline;
  }

  /* ---------- 文章目录 ---------- */

  function normalizePost(post) {
    if (!post || !post.slug || !post.title) return null;
    var primary = post.dynasty ? String(post.dynasty).trim() : "";
    var dynasties = Array.isArray(post.dynasties)
      ? post.dynasties
          .map(function (item) {
            return String(item || "").trim();
          })
          .filter(Boolean)
      : [];
    if (primary && dynasties.indexOf(primary) < 0) dynasties.unshift(primary);
    if (!primary && dynasties.length) primary = dynasties[0];
    dynasties = dynasties.filter(function (item, index) {
      return dynasties.indexOf(item) === index;
    });
    return {
      slug: String(post.slug),
      title: String(post.title),
      summary: post.summary ? String(post.summary) : "",
      date: post.date ? String(post.date) : "",
      updated: post.updated ? String(post.updated) : "",
      tags: Array.isArray(post.tags)
        ? post.tags.filter(Boolean).map(String)
        : [],
      dynasty: primary,
      dynasties: dynasties,
      minutes: Number(post.minutes) > 0 ? Number(post.minutes) : 0,
      chars: Number(post.chars) > 0 ? Number(post.chars) : 0,
    };
  }

  function sortPosts(list) {
    return list.slice().sort(function (a, b) {
      return (
        String(b.date || "").localeCompare(String(a.date || "")) ||
        String(b.updated || "").localeCompare(String(a.updated || ""))
      );
    });
  }

  function getPosts() {
    var url =
      cfg.dataPath +
      (cfg.dataPath.indexOf("?") >= 0 ? "&" : "?") +
      "t=" +
      Date.now();
    return fetch(url, { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        var list = Array.isArray(data) ? data : data && data.posts ? data.posts : [];
        return sortPosts(list.map(normalizePost).filter(Boolean));
      })
      .catch(function (err) {
        console.warn("文章目录读取失败：", err);
        return [];
      });
  }

  function normalizeDynasties(list) {
    if (!Array.isArray(list)) return [];
    var seen = {};
    var out = [];
    list.forEach(function (item) {
      if (!item) return;
      var id = item.id ? String(item.id).trim() : "";
      var name = item.name ? String(item.name).trim() : "";
      if (!id || !name || seen[id]) return;
      seen[id] = true;
      out.push({ id: id, name: name });
    });
    return out;
  }

  function getDynasties() {
    var url =
      cfg.dynastiesPath +
      (cfg.dynastiesPath.indexOf("?") >= 0 ? "&" : "?") +
      "t=" +
      Date.now();
    return fetch(url, { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        var list = data && Array.isArray(data.dynasties) ? data.dynasties : null;
        if (list === null) return normalizeDynasties(cfg.dynasties);
        return normalizeDynasties(list);
      })
      .catch(function (err) {
        console.warn("朝代目录读取失败：", err);
        return normalizeDynasties(cfg.dynasties);
      });
  }

  function dynastyName(id, dynasties) {
    if (!id) return "";
    for (var i = 0; i < dynasties.length; i++) {
      if (dynasties[i].id === id) return dynasties[i].name;
    }
    return "";
  }

  function postUrl(slug) {
    return "post.html?p=" + encodeURIComponent(slug);
  }

  function rawPostUrl(slug, version) {
    var url = cfg.postsPath + encodeURIComponent(slug) + ".md";
    if (version) url += "?v=" + encodeURIComponent(version);
    return url;
  }

  /* ---------- 提示 ---------- */

  function toast(message, duration) {
    var stack = $(".toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.className = "toast-stack";
      stack.setAttribute("role", "status");
      stack.setAttribute("aria-live", "polite");
      document.body.appendChild(stack);
    }
    var el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    stack.appendChild(el);
    var life = duration || 3000;
    window.setTimeout(function () {
      el.classList.add("is-leaving");
      window.setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 320);
    }, life);
  }

  /* ---------- 回到顶部 ---------- */

  function initToTop() {
    if (document.body.getAttribute("data-page") === "admin") return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "to-top";
    btn.textContent = "上";
    btn.setAttribute("aria-label", "回到顶部");
    btn.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    document.body.appendChild(btn);

    var ticking = false;
    function update() {
      btn.classList.toggle("is-visible", window.scrollY > 480);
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
    update();
  }

  /* ---------- 初始化 ---------- */

  function init() {
    applyTheme(currentTheme(), false);
    applySiteInfo();

    if (document.body.getAttribute("data-page") === "home") {
      setPageTitle("");
    }

    var toggle = $(".theme-toggle");
    if (toggle) {
      toggle.addEventListener("click", function () {
        applyTheme(currentTheme() === "dark" ? "light" : "dark", true);
      });
    }

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", currentTheme() === "dark" ? "#111a14" : "#e9efdc");

    initToTop();
  }

  window.Suyun.$ = $;
  window.Suyun.$$ = $$;
  window.Suyun.escapeHtml = escapeHtml;
  window.Suyun.escapeAttr = escapeAttr;
  window.Suyun.cnNum = cnNum;
  window.Suyun.cnOrdinal = cnOrdinal;
  window.Suyun.formatDateCN = formatDateCN;
  window.Suyun.formatDateShort = formatDateShort;
  window.Suyun.todayISO = todayISO;
  window.Suyun.readingMinutes = readingMinutes;
  window.Suyun.store = {
    get: storeGet,
    set: storeSet,
    remove: storeRemove,
    json: storeJson,
  };
  window.Suyun.getPosts = getPosts;
  window.Suyun.getDynasties = getDynasties;
  window.Suyun.normalizeDynasties = normalizeDynasties;
  window.Suyun.dynastyName = dynastyName;
  window.Suyun.sortPosts = sortPosts;
  window.Suyun.normalizePost = normalizePost;
  window.Suyun.postUrl = postUrl;
  window.Suyun.rawPostUrl = rawPostUrl;
  window.Suyun.toast = toast;
  window.Suyun.applyTheme = applyTheme;
  window.Suyun.setPageTitle = setPageTitle;
  window.Suyun.init = init;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
