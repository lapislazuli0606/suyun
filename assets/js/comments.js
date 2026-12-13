/* ============================================================
   春水集 · 文章留言与喜欢
   数据存在 Cloudflare Worker + D1；本文件只负责界面。
   ============================================================ */
(function () {
  "use strict";

  var Suyun = window.Suyun;
  var cfg = Suyun.cfg;
  var API = String(cfg.commentsApi || "").replace(/\/+$/, "");
  var ADMIN_KEY = "suyun.commentsKey";
  var NAME_KEY = "suyun.commentName";

  if (!API) return;

  var section = document.getElementById("commentsSection");
  if (!section) return;

  var likeBtn = document.getElementById("likeBtn");
  var likeHeart = document.getElementById("likeHeart");
  var likeLabel = document.getElementById("likeLabel");
  var likeCount = document.getElementById("likeCount");
  var form = document.getElementById("commentForm");
  var nameInput = document.getElementById("commentName");
  var bodyInput = document.getElementById("commentBody");
  var websiteInput = document.getElementById("commentWebsite");
  var submitBtn = document.getElementById("commentSubmit");
  var msgEl = document.getElementById("commentMsg");
  var listEl = document.getElementById("commentList");
  var statusEl = document.getElementById("commentsStatus");

  var slug = "";
  var comments = [];
  var liked = false;
  var likes = 0;
  var busy = false;

  function adminKey() {
    return Suyun.store.get(ADMIN_KEY, "") || "";
  }

  function setMsg(text, isError) {
    msgEl.textContent = text || "";
    msgEl.classList.toggle("is-error", Boolean(isError));
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function formatTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso || "");
    return (
      Suyun.formatDateCN(
        d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate())
      ) +
      " " +
      pad2(d.getHours()) +
      ":" +
      pad2(d.getMinutes())
    );
  }

  async function request(path, options) {
    options = options || {};
    var headers = { Accept: "application/json" };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (options.admin) headers.Authorization = "Bearer " + options.admin;

    var res = await fetch(API + path, {
      method: options.method || "GET",
      headers: headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    var data = null;
    try {
      data = await res.json();
    } catch (e) {}
    if (!res.ok) {
      var err = new Error((data && data.error) || "请求失败");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function renderLike() {
    likeBtn.disabled = busy;
    likeBtn.classList.toggle("is-liked", liked);
    likeBtn.setAttribute("aria-pressed", liked ? "true" : "false");
    likeHeart.textContent = liked ? "♥" : "♡";
    likeLabel.textContent = liked ? "已喜欢" : "喜欢";
    likeCount.textContent = String(likes || 0);
  }

  function renderComments() {
    listEl.innerHTML = "";
    if (!comments.length) {
      statusEl.hidden = false;
      statusEl.textContent = "还没有留言，来做第一个吧。";
      return;
    }
    statusEl.hidden = true;
    statusEl.textContent = "";

    comments.forEach(function (item) {
      var li = document.createElement("li");
      li.className = "comment";

      var head = document.createElement("div");
      head.className = "comment-head";

      var name = document.createElement("span");
      name.className = "comment-name";
      name.textContent = item.name;

      var time = document.createElement("time");
      time.className = "comment-time";
      time.textContent = formatTime(item.createdAt);
      if (item.createdAt) time.setAttribute("datetime", item.createdAt);

      head.appendChild(name);
      head.appendChild(time);

      if (adminKey()) {
        var del = document.createElement("button");
        del.type = "button";
        del.className = "comment-delete";
        del.textContent = "删";
        del.setAttribute("aria-label", "删除这条留言");
        del.addEventListener("click", function () {
          removeComment(item);
        });
        head.appendChild(del);
      }

      var text = document.createElement("p");
      text.className = "comment-text";
      text.textContent = item.body;

      li.appendChild(head);
      li.appendChild(text);
      listEl.appendChild(li);
    });
  }

  async function loadArticle() {
    statusEl.hidden = false;
    statusEl.textContent = "展卷中…";
    try {
      var data = await request(
        "/api/article?slug=" + encodeURIComponent(slug)
      );
      comments = Array.isArray(data.comments) ? data.comments : [];
      liked = Boolean(data.liked);
      likes = Number(data.likes) || 0;
      renderLike();
      renderComments();
    } catch (err) {
      statusEl.hidden = false;
      statusEl.textContent =
        err.message === "喜欢/留言服务暂时不可用"
          ? err.message
          : "留言暂时无法加载，请稍后再来。";
      likeBtn.disabled = true;
    }
  }

  async function toggleLike() {
    if (busy) return;
    if (liked) {
      Suyun.toast("已经喜欢过这篇了");
      return;
    }
    busy = true;
    renderLike();
    try {
      var data = await request("/api/like", {
        method: "POST",
        body: { slug: slug },
      });
      liked = true;
      likes = Number(data.likes) || likes + 1;
      Suyun.toast("已记下你的喜欢");
    } catch (err) {
      Suyun.toast(err.message || "喜欢失败，请稍后再试");
    } finally {
      busy = false;
      renderLike();
    }
  }

  async function submitComment(event) {
    event.preventDefault();
    if (busy) return;
    var name = nameInput.value.trim();
    var body = bodyInput.value.trim();
    if (!name) {
      setMsg("请先写一个昵称。", true);
      nameInput.focus();
      return;
    }
    if (body.length < 2) {
      setMsg("留言太短了。", true);
      bodyInput.focus();
      return;
    }

    busy = true;
    submitBtn.disabled = true;
    setMsg("正在写下…");
    try {
      var data = await request("/api/comments", {
        method: "POST",
        body: {
          slug: slug,
          name: name,
          body: body,
          website: websiteInput.value,
        },
      });
      if (data.comment) comments.unshift(data.comment);
      bodyInput.value = "";
      Suyun.store.set(NAME_KEY, name);
      setMsg("留言已写下。");
      renderComments();
      if (statusEl.hidden) {
        statusEl.hidden = true;
      }
      Suyun.toast("留言已写下");
    } catch (err) {
      setMsg(err.message || "留言失败，请稍后再试", true);
    } finally {
      busy = false;
      submitBtn.disabled = false;
    }
  }

  async function removeComment(item) {
    var key = adminKey();
    if (!key) return;
    if (!window.confirm("删除这条留言？删除后无法恢复。")) return;

    try {
      await request("/api/comments/" + encodeURIComponent(item.id), {
        method: "DELETE",
        admin: key,
      });
      comments = comments.filter(function (comment) {
        return comment.id !== item.id;
      });
      renderComments();
      Suyun.toast("留言已删除");
    } catch (err) {
      Suyun.toast(
        err.status === 401
          ? "管理密钥不对，请在提笔台重新保存"
          : err.message || "删除失败"
      );
    }
  }

  function boot(detail) {
    slug = detail && detail.slug ? String(detail.slug) : "";
    if (!slug) return;
    section.hidden = false;
    nameInput.value = Suyun.store.get(NAME_KEY, "") || "";
    likeBtn.addEventListener("click", toggleLike);
    form.addEventListener("submit", submitComment);
    loadArticle();
  }

  document.addEventListener("suyun:article-ready", function (event) {
    boot(event.detail || {});
  });
})();
