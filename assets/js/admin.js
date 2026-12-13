/* ============================================================
   春水 · 提笔台
   在网页里写作，用 GitHub Contents API 直接提交文章。
   没有注册与后端：只有持有仓库令牌的人能发布。
   ============================================================ */
(function () {
  "use strict";

  var Suyun = window.Suyun;
  var GitHub = window.SuyunGitHub;

  var STORE_KEY = "suyun.gh";
  var DRAFT_KEY = "suyun.draft";
  var COMMENTS_KEY = "suyun.commentsKey";
  var MAX_IMAGE = 10 * 1024 * 1024;

  var api = null;
  var conn = null;
  var posts = [];
  var dynasties = [];
  var dynastyOriginal = [];
  var dynastyDraft = [];
  var dynastySha = null;
  var dynastyDirty = false;
  var editingSlug = null;
  var busy = false;
  var dirty = false;
  var previewOn = false;
  var draftTimer = null;
  var previewTimer = null;
  var confirmResolver = null;
  var lastFocus = null;

  function el(id) {
    return document.getElementById(id);
  }

  function str(value) {
    return value == null ? "" : String(value).trim();
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function msg(text, isError) {
    var node = el("editorMsg");
    node.textContent = text || "";
    node.classList.toggle("is-error", Boolean(isError));
  }

  function msgHtml(html) {
    var node = el("editorMsg");
    node.innerHTML = html || "";
    node.classList.remove("is-error");
  }

  /* ---------- 连接信息 ---------- */

  function loadConn() {
    var saved = Suyun.store.json(STORE_KEY, null);
    if (!saved || !saved.owner || !saved.repo || !saved.token) return null;
    return {
      owner: String(saved.owner),
      repo: String(saved.repo),
      branch: String(saved.branch || "main"),
      dir: String(saved.dir || "").replace(/^\/+|\/+$/g, ""),
      token: String(saved.token),
    };
  }

  function saveConn(value) {
    conn = value;
    Suyun.store.set(STORE_KEY, JSON.stringify(value));
  }

  function fillConnectForm() {
    var form = el("connectForm");
    if (!form) return;
    var source = conn || Suyun.cfg.repo || {};
    form.elements.owner.value = source.owner || "";
    form.elements.repo.value = source.name || source.repo || "";
    form.elements.branch.value = source.branch || "main";
    form.elements.dir.value = source.dir || "";
    form.elements.token.value = "";
  }

  function fillSettings() {
    if (!conn) return;
    el("setOwner").value = conn.owner;
    el("setRepo").value = conn.repo;
    el("setBranch").value = conn.branch;
    el("setDir").value = conn.dir;
    el("setToken").value = "";
  }

  function setStatus(state, text) {
    var dot = el("connDot");
    if (dot) dot.setAttribute("data-state", state);
    if (el("connLabel")) el("connLabel").textContent = text;
  }

  function showLock(message) {
    var wasHidden = el("lockPanel").hidden;
    el("desk").hidden = true;
    el("lockPanel").hidden = false;
    if (wasHidden) fillConnectForm();
    el("connectMsg").textContent = message || "";
  }

  function showDesk() {
    el("lockPanel").hidden = true;
    el("desk").hidden = false;
    fillSettings();
    checkDraft();
  }

  function friendlyError(err) {
    if (!err) return "未知错误";
    if (err.name === "GitHubError") {
      if (err.status === 401) return "令牌无效或已过期，请重新生成后再填写。";
      if (err.status === 403)
        return "没有写入权限，或触发了 GitHub 的频率限制。请确认令牌拥有本仓库的 Contents 读写权限。";
      if (err.status === 404)
        return "找不到仓库或分支（也可能是令牌无权访问），请核对用户名、仓库名与分支。";
      if (err.status === 409)
        return "仓库内容刚在别处被修改，请点「刷新」后再试一次。";
      if (err.status === 422)
        return "提交被拒绝：可能是分支不存在，或文件过大。";
      return err.message || "请求失败（HTTP " + err.status + "）";
    }
    if (err instanceof TypeError) {
      return "网络连不上 GitHub，请检查网络或代理后重试。";
    }
    return err.message || String(err);
  }

  /* ---------- 确认框 ---------- */

  function confirmDialog(options) {
    options = options || {};
    el("confirmTitle").textContent = options.title || "确认";
    el("confirmText").textContent = options.text || "";
    var ok = el("confirmOk");
    ok.textContent = options.okText || "确定";
    ok.className = "btn " + (options.danger ? "btn-danger" : "btn-primary");
    lastFocus = document.activeElement;
    el("confirmModal").hidden = false;
    ok.focus();
    return new Promise(function (resolve) {
      if (confirmResolver) confirmResolver(false);
      confirmResolver = resolve;
    });
  }

  function closeConfirm(result) {
    el("confirmModal").hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    lastFocus = null;
    if (confirmResolver) {
      var resolve = confirmResolver;
      confirmResolver = null;
      resolve(result);
    }
  }

  /* ---------- 目录 ---------- */

  function normalizeList(data) {
    var arr = Array.isArray(data)
      ? data
      : data && Array.isArray(data.posts)
      ? data.posts
      : [];
    return Suyun.sortPosts(
      arr
        .map(function (post) {
          return Suyun.normalizePost(post);
        })
        .filter(Boolean)
    );
  }

  function updatePostCount() {
    el("postCount").textContent = posts.length
      ? posts.length + " 篇"
      : "尚无文章";
  }

  function dynastyNameById(id) {
    if (!id) return "";
    for (var i = 0; i < dynasties.length; i++) {
      if (dynasties[i].id === id) return dynasties[i].name;
    }
    return "";
  }

  function renderAdminList() {
    var list = el("adminList");
    if (!posts.length) {
      list.innerHTML =
        '<li class="admin-empty">卷中还空着。写下第一篇，或稍后点「刷新」。</li>';
      updatePostCount();
      return;
    }
    list.innerHTML = posts
      .map(function (post) {
        var meta = [];
        var dynastyNames = (post.dynasties || (post.dynasty ? [post.dynasty] : []))
          .map(dynastyNameById)
          .filter(Boolean);
        if (dynastyNames.length) meta.push(dynastyNames.join(" / "));
        if (post.date) meta.push(Suyun.formatDateShort(post.date));
        if (post.tags.length) meta.push(post.tags.join(" / "));
        if (post.minutes) meta.push("约 " + post.minutes + " 分钟");
        return (
          '<li class="admin-item">' +
          '<div class="admin-item-main">' +
          '<p class="admin-item-title">' +
          Suyun.escapeHtml(post.title) +
          "</p>" +
          '<p class="admin-item-meta">' +
          Suyun.escapeHtml(meta.join(" · ")) +
          "</p>" +
          "</div>" +
          '<div class="admin-item-actions">' +
          '<a class="btn btn-small btn-ghost" href="' +
          Suyun.escapeAttr(Suyun.postUrl(post.slug)) +
          '" target="_blank" rel="noopener">看</a>' +
          '<button class="btn btn-small" type="button" data-edit="' +
          Suyun.escapeAttr(post.slug) +
          '">改</button>' +
          '<button class="btn btn-small btn-danger" type="button" data-delete="' +
          Suyun.escapeAttr(post.slug) +
          '">删</button>' +
          "</div></li>"
        );
      })
      .join("");
    updatePostCount();
  }

  async function refreshPosts() {
    if (!api) return posts;
    try {
      var result = await api.getJson(Suyun.cfg.dataPath);
      posts = normalizeList(result.data);
      renderAdminList();
      renderDynastyAdmin();
      renderStats();
      return posts;
    } catch (err) {
      var message = friendlyError(err);
      Suyun.toast("目录读取失败：" + message);
      msg(message, true);
      return null;
    }
  }

  /* ---------- 写作统计 ---------- */

  function statNumber(value) {
    return Number(value || 0).toLocaleString("zh-CN");
  }

  function statDuration(minutes) {
    var total = Math.max(0, Math.round(Number(minutes) || 0));
    var hours = Math.floor(total / 60);
    var mins = total % 60;
    if (hours && mins) return hours + " 小时 " + mins + " 分钟";
    if (hours) return hours + " 小时";
    return mins + " 分钟";
  }

  function statCard(label, value, sub) {
    return (
      '<div class="stat-card">' +
      '<span class="stat-label">' +
      Suyun.escapeHtml(label) +
      "</span>" +
      '<strong class="stat-value">' +
      value +
      "</strong>" +
      (sub ? '<span class="stat-sub">' + Suyun.escapeHtml(sub) + "</span>" : "") +
      "</div>"
    );
  }

  function statsBar(name, count, chars, maxChars, unit) {
    var width = maxChars > 0 ? Math.max(4, Math.round((chars / maxChars) * 100)) : 0;
    return (
      '<div class="stats-bar-row">' +
      '<span class="stats-bar-name" title="' +
      Suyun.escapeAttr(name) +
      '">' +
      Suyun.escapeHtml(name) +
      "</span>" +
      '<span class="stats-bar-track"><span class="stats-bar-fill" style="width:' +
      width +
      '%"></span></span>' +
      '<span class="stats-bar-value">' +
      statNumber(count) +
      " " +
      unit +
      " · " +
      statNumber(chars) +
      " 字</span>" +
      "</div>"
    );
  }

  function renderStats() {
    var cards = el("statsCards");
    var meta = el("statsMeta");
    var dynBox = el("statsDynasties");
    var yearBox = el("statsYears");
    if (!cards || !meta || !dynBox || !yearBox) return;

    if (!posts.length) {
      cards.innerHTML = "";
      dynBox.innerHTML =
        '<p class="stats-empty">还没有文章数据。连接并发布后，这里会显示统计。</p>';
      yearBox.innerHTML = "";
      meta.textContent = "尚无数据";
      return;
    }

    var totalChars = 0;
    var totalMinutes = 0;
    var byDynasty = {};
    var byYear = {};

    posts.forEach(function (post) {
      var chars = Number(post.chars) || 0;
      var minutes = Number(post.minutes) || Math.max(1, Math.round(chars / 400));
      totalChars += chars;
      totalMinutes += minutes;

      var ids =
        Array.isArray(post.dynasties) && post.dynasties.length
          ? post.dynasties
          : post.dynasty
            ? [post.dynasty]
            : [];
      ids = ids.filter(function (id, index) {
        return id && ids.indexOf(id) === index;
      });
      if (!ids.length) {
        if (!byDynasty.__none) byDynasty.__none = { count: 0, chars: 0 };
        byDynasty.__none.count += 1;
        byDynasty.__none.chars += chars;
      } else {
        ids.forEach(function (id) {
          if (!byDynasty[id]) byDynasty[id] = { count: 0, chars: 0 };
          byDynasty[id].count += 1;
          byDynasty[id].chars += chars;
        });
      }

      var year = String(post.date || post.updated || "").slice(0, 4);
      if (!/^\d{4}$/.test(year)) year = "未记年";
      if (!byYear[year]) byYear[year] = { count: 0, chars: 0 };
      byYear[year].count += 1;
      byYear[year].chars += chars;
    });

    cards.innerHTML =
      statCard("总篇数", statNumber(posts.length), "篇") +
      statCard("总字数", statNumber(totalChars), "字") +
      statCard("总阅读时长", statDuration(totalMinutes), "按每 400 字约 1 分钟") +
      statCard(
        "平均每篇",
        statNumber(Math.round(totalChars / posts.length)),
        "字"
      );

    meta.textContent =
      "共 " +
      statNumber(posts.length) +
      " 篇 · " +
      statNumber(totalChars) +
      " 字";

    var dynastyRows = [];
    dynasties.forEach(function (item) {
      var entry = byDynasty[item.id];
      if (!entry) return;
      dynastyRows.push({
        name: item.name,
        count: entry.count,
        chars: entry.chars,
      });
    });
    if (byDynasty.__none) {
      dynastyRows.push({
        name: "未分卷",
        count: byDynasty.__none.count,
        chars: byDynasty.__none.chars,
      });
    }

    if (!dynastyRows.length) {
      dynBox.innerHTML = '<p class="stats-empty">还没有分区数据。</p>';
    } else {
      var maxDynastyChars = Math.max.apply(
        null,
        dynastyRows.map(function (row) {
          return row.chars;
        })
      );
      dynBox.innerHTML = dynastyRows
        .map(function (row) {
          return statsBar(row.name, row.count, row.chars, maxDynastyChars, "篇");
        })
        .join("");
    }

    var yearRows = Object.keys(byYear)
      .sort()
      .reverse()
      .map(function (year) {
        return {
          name: year,
          count: byYear[year].count,
          chars: byYear[year].chars,
        };
      });
    if (!yearRows.length) {
      yearBox.innerHTML = '<p class="stats-empty">还没有年份数据。</p>';
    } else {
      var maxYearChars = Math.max.apply(
        null,
        yearRows.map(function (row) {
          return row.chars;
        })
      );
      yearBox.innerHTML = yearRows
        .map(function (row) {
          return statsBar(row.name, row.count, row.chars, maxYearChars, "篇");
        })
        .join("");
    }

  }

  /* ---------- 朝代分区 ---------- */

  function defaultDynasties() {
    return Suyun.normalizeDynasties(Suyun.cfg.dynasties || []);
  }

  function cloneDynasties(list) {
    return list.map(function (item) {
      return { id: item.id, name: item.name };
    });
  }

  function countPostsForDynasty(id) {
    var count = 0;
    posts.forEach(function (post) {
      var ids = post.dynasties || (post.dynasty ? [post.dynasty] : []);
      if (ids.indexOf(id) >= 0) count += 1;
    });
    return count;
  }

  function updateDynastyStatus() {
    var status = el("dynastyStatus");
    if (status) {
      status.textContent =
        dynastyDraft.length + " 个分区" + (dynastyDirty ? " · 未保存" : "");
    }
    var save = el("saveDynastyBtn");
    if (save) save.disabled = !dynastyDirty;
  }

  function selectedDynasties() {
    var picker = el("dynastyPicker");
    if (!picker) return [];
    return Array.prototype.slice
      .call(picker.querySelectorAll('input[type="checkbox"]:checked'))
      .map(function (input) {
        return input.value;
      });
  }

  function populateDynastyPicker(selected) {
    var picker = el("dynastyPicker");
    if (!picker) return;
    var values;
    if (selected === undefined) values = selectedDynasties();
    else if (Array.isArray(selected)) values = selected.slice();
    else values = selected ? [String(selected)] : [];
    values = values.filter(Boolean);

    if (!dynastyDraft.length) {
      picker.innerHTML =
        '<span class="dynasty-picker-empty">还没有朝代分区</span>';
      return;
    }

    picker.innerHTML = dynastyDraft
      .map(function (item) {
        var checked = values.indexOf(item.id) >= 0;
        return (
          '<label class="dynasty-check">' +
          '<input type="checkbox" value="' +
          Suyun.escapeAttr(item.id) +
          '"' +
          (checked ? " checked" : "") +
          " />" +
          "<span>" +
          Suyun.escapeHtml(item.name || "未命名") +
          "</span></label>"
        );
      })
      .join("");
  }

  function renderDynastyAdmin() {
    var list = el("dynastyAdminList");
    if (!list) return;
    if (!dynastyDraft.length) {
      list.innerHTML =
        '<li class="admin-empty">还没有朝代分区。添加一个后，文章就能按朝代归档。</li>';
      updateDynastyStatus();
      return;
    }
    list.innerHTML = dynastyDraft
      .map(function (item, index) {
        var count = countPostsForDynasty(item.id);
        return (
          '<li class="dynasty-admin-row">' +
          '<input data-dynasty-name="' +
          index +
          '" value="' +
          Suyun.escapeAttr(item.name) +
          '" maxlength="12" aria-label="朝代名称" />' +
          '<span class="dynasty-admin-count">' +
          count +
          " 篇</span>" +
          '<button class="dynasty-icon-btn" type="button" data-dynasty-up="' +
          index +
          '" aria-label="上移" ' +
          (index === 0 ? "disabled" : "") +
          ">↑</button>" +
          '<button class="dynasty-icon-btn" type="button" data-dynasty-down="' +
          index +
          '" aria-label="下移" ' +
          (index === dynastyDraft.length - 1 ? "disabled" : "") +
          ">↓</button>" +
          '<button class="dynasty-icon-btn is-danger" type="button" data-dynasty-delete="' +
          index +
          '" aria-label="删除 ' +
          Suyun.escapeAttr(item.name) +
          '">删</button>' +
          "</li>"
        );
      })
      .join("");
    updateDynastyStatus();
  }

  async function refreshDynasties() {
    if (!api) return;
    try {
      var result = await api.getJson(Suyun.cfg.dynastiesPath);
      var list =
        result.data && Array.isArray(result.data.dynasties)
          ? result.data.dynasties
          : null;
      dynasties =
        list === null
          ? defaultDynasties()
          : Suyun.normalizeDynasties(list);
      dynastyOriginal = cloneDynasties(dynasties);
      dynastyDraft = cloneDynasties(dynasties);
      dynastySha = result.sha;
      dynastyDirty = false;
      renderDynastyAdmin();
      populateDynastyPicker();
      renderAdminList();
      renderStats();
    } catch (err) {
      var message = friendlyError(err);
      el("dynastyMsg").textContent = "朝代分区读取失败：" + message;
    }
  }

  function markDynastyDirty() {
    dynastyDirty = true;
    updateDynastyStatus();
    el("dynastyMsg").textContent = "";
  }

  function addDynasty() {
    if (busy) return;
    var input = el("newDynastyInput");
    var name = str(input.value);
    if (!name) {
      el("dynastyMsg").textContent = "请先写一个朝代名。";
      input.focus();
      return;
    }
    var duplicate = dynastyDraft.some(function (item) {
      return item.name === name;
    });
    if (duplicate) {
      el("dynastyMsg").textContent = "「" + name + "」已经存在了。";
      return;
    }
    dynastyDraft.push({
      id: "d-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 5),
      name: name,
    });
    input.value = "";
    markDynastyDirty();
    renderDynastyAdmin();
    populateDynastyPicker();
    var rows = el("dynastyAdminList").querySelectorAll("[data-dynasty-name]");
    if (rows.length) rows[rows.length - 1].focus();
  }

  function moveDynasty(index, delta) {
    if (busy) return;
    var target = index + delta;
    if (target < 0 || target >= dynastyDraft.length) return;
    var item = dynastyDraft[index];
    dynastyDraft[index] = dynastyDraft[target];
    dynastyDraft[target] = item;
    markDynastyDirty();
    renderDynastyAdmin();
    populateDynastyPicker();
  }

  async function deleteDynasty(index) {
    if (busy) return;
    var item = dynastyDraft[index];
    if (!item) return;
    var used = countPostsForDynasty(item.id);
    var ok = await confirmDialog({
      title: "删除这个朝代分区？",
      text: used
        ? "「" +
          item.name +
          "」下还有 " +
          used +
          " 篇文章会从该分区移出；若文章没有其他分区，会归入「未分卷」。文章本身不会删除。"
        : "删除「" + item.name + "」这个分区？文章不受影响。",
      okText: "删除",
      danger: true,
    });
    if (!ok) return;
    dynastyDraft.splice(index, 1);
    markDynastyDirty();
    renderDynastyAdmin();
    populateDynastyPicker();
  }

  async function saveDynasties() {
    if (busy) return;
    var names = {};
    for (var i = 0; i < dynastyDraft.length; i++) {
      var name = str(dynastyDraft[i].name);
      if (!name) {
        el("dynastyMsg").textContent = "第 " + (i + 1) + " 个分区还没有名字。";
        return;
      }
      if (names[name]) {
        el("dynastyMsg").textContent = "「" + name + "」重复了，请改一个名字。";
        return;
      }
      names[name] = true;
      dynastyDraft[i].name = name;
    }

    var draftIds = {};
    dynastyDraft.forEach(function (item) {
      draftIds[item.id] = true;
    });
    var removed = dynastyOriginal.filter(function (item) {
      return !draftIds[item.id];
    });
    var removedCount = posts.filter(function (post) {
      return removed.some(function (item) {
        var ids = post.dynasties || (post.dynasty ? [post.dynasty] : []);
        return ids.indexOf(item.id) >= 0;
      });
    }).length;
    if (removedCount > 0) {
      var ok = await confirmDialog({
        title: "有文章会移出分区",
        text:
          "被删除的分区下还有 " +
          removedCount +
          " 篇文章会移出分区；若没有其他分区，会显示在「未分卷」里。文章不会丢失。",
        okText: "继续保存",
      });
      if (!ok) return;
    }

    setBusy(true, "正在保存朝代分区…");
    el("dynastyMsg").textContent = "";
    try {
      var fresh = await api.getJson(Suyun.cfg.dynastiesPath);
      var payload =
        JSON.stringify(
          { updatedAt: new Date().toISOString(), dynasties: dynastyDraft },
          null,
          2
        ) + "\n";
      await api.putFile(Suyun.cfg.dynastiesPath, payload, {
        sha: fresh.sha,
        message: "调整朝代分区",
      });
      dynasties = cloneDynasties(dynastyDraft);
      dynastyOriginal = cloneDynasties(dynastyDraft);
      dynastyDirty = false;
      renderDynastyAdmin();
      populateDynastyPicker();
      renderAdminList();
      renderStats();
      Suyun.toast("朝代分区已保存");
      el("dynastyMsg").textContent = "已保存。";
    } catch (err) {
      var message = friendlyError(err);
      el("dynastyMsg").textContent = "保存失败：" + message;
      Suyun.toast("保存分区失败：" + message);
    } finally {
      setBusy(false);
      updateDynastyStatus();
    }
  }

  /* ---------- 写作台状态 ---------- */

  function setBusy(flag, message) {
    busy = flag;
    [
      "publishBtn",
      "draftBtn",
      "resetBtn",
      "imageBtn",
      "refreshBtn",
      "titleInput",
      "summaryInput",
      "tagsInput",
      "contentInput",
      "previewToggle",
      "newDynastyInput",
      "addDynastyBtn",
    ].forEach(function (id) {
      var node = el(id);
      if (node) node.disabled = flag;
    });
    if (message) msg(message);
  }

  function setPublishMode(mode, meta) {
    if (mode === "edit") {
      el("editorTitle").textContent = "改稿";
      el("editorMode").textContent = meta
        ? "修改中 · 原稿 " + Suyun.formatDateShort(meta.date)
        : "修改中";
      el("publishBtn").textContent = "更新";
    } else {
      el("editorTitle").textContent = "落笔";
      el("editorMode").textContent = "新文章";
      el("publishBtn").textContent = "发布";
    }
  }

  function updateCounts() {
    var count = plainText(el("contentInput").value).length;
    el("charCount").textContent = count + " 字";
  }

  function plainText(markdown) {
    return String(markdown || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[#>*_`~\-]/g, "")
      .replace(/\s+/g, "");
  }

  function autoSummary(markdown) {
    var text = plainText(markdown);
    if (text.length <= 80) return text;
    return text.slice(0, 80) + "……";
  }

  function parseTags(value) {
    var seen = {};
    return String(value || "")
      .split(/[,，、;；]+/)
      .map(function (tag) {
        return tag.trim().replace(/^#/, "");
      })
      .filter(function (tag) {
        if (!tag || seen[tag]) return false;
        seen[tag] = true;
        return true;
      })
      .slice(0, 6);
  }

  function slugify(title) {
    var base = String(title || "")
      .trim()
      .toLowerCase()
      .replace(/[‘’“”"'「」『』]/g, "")
      .replace(/[^\p{Script=Han}a-z0-9]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48)
      .replace(/-+$/g, "");
    if (!base) base = "post-" + Date.now().toString(36);
    return base;
  }

  function uniqueSlug(base, list) {
    var taken = {};
    list.forEach(function (post) {
      taken[post.slug] = true;
    });
    if (!taken[base]) return base;
    var n = 2;
    while (taken[base + "-" + n]) n++;
    return base + "-" + n;
  }

  function resetEditor() {
    editingSlug = null;
    el("titleInput").value = "";
    el("summaryInput").value = "";
    el("tagsInput").value = "";
    populateDynastyPicker([]);
    el("contentInput").value = "";
    el("previewPane").innerHTML = "";
    updateCounts();
    setPublishMode("new");
    dirty = false;
    clearDraftTimer();
    clearDraftStorage();
    el("draftBanner").hidden = true;
    if (previewOn) togglePreview(false);
    msg("");
  }

  function scrollToEditor() {
    var panel = el("editorForm");
    if (panel) {
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function guardUnsaved() {
    var hasText =
      el("contentInput").value.trim() || el("titleInput").value.trim();
    if (!dirty || !hasText) return Promise.resolve(true);
    return confirmDialog({
      title: "舍弃当前草稿？",
      text: "这段文字还没有发布，继续操作会把它覆盖。也可以先「存草稿」。",
      okText: "继续",
      danger: true,
    });
  }

  /* ---------- 草稿 ---------- */

  function clearDraftTimer() {
    if (draftTimer) {
      window.clearTimeout(draftTimer);
      draftTimer = null;
    }
  }

  function clearDraftStorage() {
    Suyun.store.remove(DRAFT_KEY);
  }

  function scheduleDraftSave() {
    clearDraftTimer();
    draftTimer = window.setTimeout(function () {
      saveDraft(true);
    }, 900);
  }

  function saveDraft(silent) {
    clearDraftTimer();
    var title = el("titleInput").value;
    var content = el("contentInput").value;
    if (!title.trim() && !content.trim()) return;
    var draft = {
      title: title,
      summary: el("summaryInput").value,
      tags: el("tagsInput").value,
      dynasties: selectedDynasties(),
      content: content,
      slug: editingSlug,
      savedAt: new Date().toISOString(),
    };
    Suyun.store.set(DRAFT_KEY, JSON.stringify(draft));
    dirty = true;
    if (!silent && !busy) {
      var when = new Date();
      msg(
        "草稿已存于本机 · " + pad2(when.getHours()) + ":" + pad2(when.getMinutes())
      );
    }
  }

  function checkDraft() {
    var draft = Suyun.store.json(DRAFT_KEY, null);
    if (!draft || (!str(draft.title) && !str(draft.content))) {
      el("draftBanner").hidden = true;
      return;
    }
    var when = draft.savedAt ? new Date(draft.savedAt) : null;
    var time =
      when && !isNaN(when.getTime())
        ? pad2(when.getHours()) + ":" + pad2(when.getMinutes())
        : "";
    el("draftText").textContent =
      "发现本机草稿：" + (str(draft.title) || "无题") + (time ? " · " + time : "");
    el("draftBanner").hidden = false;
  }

  function restoreDraft() {
    var draft = Suyun.store.json(DRAFT_KEY, null);
    if (!draft) return;
    el("titleInput").value = draft.title || "";
    el("summaryInput").value = draft.summary || "";
    el("tagsInput").value = draft.tags || "";
    populateDynastyPicker(
      draft.dynasties || (draft.dynasty ? [draft.dynasty] : [])
    );
    el("contentInput").value = draft.content || "";
    editingSlug = draft.slug || null;
    if (editingSlug) {
      var meta = posts.filter(function (post) {
        return post.slug === editingSlug;
      })[0];
      setPublishMode("edit", meta);
    } else {
      setPublishMode("new");
    }
    dirty = true;
    el("draftBanner").hidden = true;
    updateCounts();
    if (previewOn) renderPreview();
    scrollToEditor();
    Suyun.toast("草稿已恢复到案上");
  }

  /* ---------- 预览 ---------- */

  function renderPreview() {
    var pane = el("previewPane");
    var text = el("contentInput").value.trim();
    pane.innerHTML = text ? window.SuyunMarkdown.render(text) : "";
  }

  function togglePreview(force) {
    previewOn = typeof force === "boolean" ? force : !previewOn;
    el("previewPane").hidden = !previewOn;
    el("contentInput").hidden = previewOn;
    el("previewToggle").setAttribute(
      "aria-pressed",
      previewOn ? "true" : "false"
    );
    el("previewToggle").textContent = previewOn ? "继续写" : "预览";
    if (previewOn) renderPreview();
  }

  /* ---------- 插图 ---------- */

  function imageStamp() {
    var d = new Date();
    return (
      d.getFullYear() +
      pad2(d.getMonth() + 1) +
      pad2(d.getDate()) +
      "-" +
      pad2(d.getHours()) +
      pad2(d.getMinutes()) +
      pad2(d.getSeconds())
    );
  }

  function insertAtCursor(textarea, text) {
    var start = textarea.selectionStart || 0;
    var end = textarea.selectionEnd || 0;
    var value = textarea.value;
    textarea.value = value.slice(0, start) + text + value.slice(end);
    var pos = start + text.length;
    textarea.focus();
    textarea.setSelectionRange(pos, pos);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }

  async function handleImage(file) {
    if (!api) {
      msg("请先连接仓库再插图。", true);
      return;
    }
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
      msg("只支持 JPG、PNG、WebP、GIF 图片。", true);
      return;
    }
    if (file.size > MAX_IMAGE) {
      msg("图片超过 10MB，请压缩后再传。", true);
      return;
    }

    var ext =
      file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
        ? "webp"
        : file.type === "image/gif"
        ? "gif"
        : "jpg";

    setBusy(true, "正在上传插图…");
    try {
      var buffer = new Uint8Array(await file.arrayBuffer());
      var base64 = GitHub.bytesToBase64(buffer);
      var path =
        "assets/uploads/" +
        imageStamp() +
        "-" +
        Math.random().toString(36).slice(2, 7) +
        "." +
        ext;
      await api.putBase64(path, base64, {
        message: "插图 " + file.name,
      });

      if (previewOn) togglePreview(false);
      var alt = String(file.name || "插图")
        .replace(/\.[^.]+$/, "")
        .replace(/[[\]]/g, "")
        .slice(0, 60);
      setBusy(false);
      insertAtCursor(el("contentInput"), "\n![" + alt + "](" + path + ")\n");
      Suyun.toast("插图已上传，保存文章后即生效");
      msg("插图已插入正文。");
    } catch (err) {
      var message = friendlyError(err);
      msg("插图失败：" + message, true);
      Suyun.toast("插图失败：" + message);
    } finally {
      setBusy(false);
    }
  }

  /* ---------- 发布 ---------- */

  async function publish(event) {
    event.preventDefault();
    if (busy) return;
    if (!api) {
      msg("请先连接仓库。", true);
      return;
    }

    var title = str(el("titleInput").value);
    var content = el("contentInput").value.trim();
    var summary = str(el("summaryInput").value);
    var tags = parseTags(el("tagsInput").value);
    var dynastyList = selectedDynasties();
    var dynasty = dynastyList[0] || "";

    if (!title) {
      msg("请先写下题名。", true);
      el("titleInput").focus();
      return;
    }
    if (!content) {
      msg("正文还空着，写点什么再发布。", true);
      el("contentInput").focus();
      return;
    }
    if (
      dynastyList.some(function (id) {
        return !dynastyNameById(id);
      })
    ) {
      msg("有朝代还没有保存，请先在「朝代分区」里点「保存分区」。", true);
      return;
    }

    setBusy(true, "正在写入仓库…");

    try {
      var fresh = await api.getJson(Suyun.cfg.dataPath);
      var list = normalizeList(fresh.data);
      var slug = editingSlug || uniqueSlug(slugify(title), list);
      var current = list.filter(function (post) {
        return post.slug === slug;
      })[0];
      var plain = plainText(content);
      var entry = {
        slug: slug,
        title: title,
        summary: summary || autoSummary(content),
        date: current && current.date ? current.date : Suyun.todayISO(),
        updated: new Date().toISOString(),
        tags: tags,
        dynasty: dynasty,
        dynasties: dynastyList,
        chars: plain.length,
        minutes: Math.max(1, Math.round(plain.length / 400)),
      };

      var nextList = [entry].concat(
        list.filter(function (post) {
          return post.slug !== slug;
        })
      );
      nextList = Suyun.sortPosts(nextList);

      var mdPath = Suyun.cfg.postsPath + slug + ".md";
      var existing = await api.getFile(mdPath);
      await api.putFile(mdPath, content + "\n", {
        sha: existing && existing.sha,
        message: (editingSlug ? "改稿" : "落笔") + "《" + title + "》",
      });

      var payload =
        JSON.stringify(
          { updatedAt: new Date().toISOString(), posts: nextList },
          null,
          2
        ) + "\n";
      await api.putFile(Suyun.cfg.dataPath, payload, {
        sha: fresh.sha,
        message: (editingSlug ? "更新目录" : "新增文章") + "《" + title + "》",
      });

      var action = editingSlug ? "更新" : "发布";
      var wasEditing = Boolean(editingSlug);

      resetEditor();
      Suyun.toast("已" + action + "《" + title + "》，约一分钟后可见");
      msgHtml(
        "已" +
          action +
          "《" +
          Suyun.escapeHtml(title) +
          '》。GitHub Pages 生成页面约需一分钟，<a href="' +
          Suyun.escapeAttr(Suyun.postUrl(slug)) +
          '" target="_blank" rel="noopener">先去看看</a>。'
      );

      await refreshPosts();

      if (!wasEditing) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      var message = friendlyError(err);
      msg("写入失败：" + message, true);
      Suyun.toast("写入失败：" + message);
    } finally {
      setBusy(false);
    }
  }

  /* ---------- 改稿 / 删除 ---------- */

  async function startEdit(slug) {
    if (busy) return;
    if (!api) {
      msg("请先连接仓库。", true);
      return;
    }
    var meta = posts.filter(function (post) {
      return post.slug === slug;
    })[0];
    if (!meta) return;

    var ok = await guardUnsaved();
    if (!ok) return;

    setBusy(true, "正在读取原文…");
    try {
      var text = await api.getText(Suyun.cfg.postsPath + slug + ".md");
      if (text == null) throw new Error("仓库里找不到这篇的正文文件");

      editingSlug = slug;
      el("titleInput").value = meta.title;
      el("summaryInput").value = meta.summary || "";
      el("tagsInput").value = meta.tags.join(", ");
      populateDynastyPicker(
        meta.dynasties || (meta.dynasty ? [meta.dynasty] : [])
      );
      el("contentInput").value = text.replace(/\n+$/, "");
      setPublishMode("edit", meta);
      dirty = false;
      updateCounts();
      if (previewOn) renderPreview();
      msg("");
      scrollToEditor();
      Suyun.toast("原文已取回，改好后点「更新」");
    } catch (err) {
      msg("读取失败：" + friendlyError(err), true);
    } finally {
      setBusy(false);
    }
  }

  async function removePost(slug) {
    if (busy) return;
    if (!api) {
      msg("请先连接仓库。", true);
      return;
    }
    var meta = posts.filter(function (post) {
      return post.slug === slug;
    })[0];
    if (!meta) return;

    var ok = await confirmDialog({
      title: "删除这篇文章？",
      text:
        "《" +
        meta.title +
        "》的正文与目录条目都会从仓库移除，此操作不可撤销。",
      okText: "删除",
      danger: true,
    });
    if (!ok) return;

    setBusy(true);
    msg("正在删除…");
    try {
      var fresh = await api.getJson(Suyun.cfg.dataPath);
      var list = normalizeList(fresh.data);

      var file = await api.getFile(Suyun.cfg.postsPath + slug + ".md");
      if (file) {
        await api.deleteFile(
          Suyun.cfg.postsPath + slug + ".md",
          file.sha,
          "删除《" + meta.title + "》"
        );
      }

      if (fresh.sha) {
        var nextList = list.filter(function (post) {
          return post.slug !== slug;
        });
        var payload =
          JSON.stringify(
            { updatedAt: new Date().toISOString(), posts: nextList },
            null,
            2
          ) + "\n";
        await api.putFile(Suyun.cfg.dataPath, payload, {
          sha: fresh.sha,
          message: "移除《" + meta.title + "》",
        });
      }

      if (editingSlug === slug) resetEditor();
      Suyun.toast("已删除《" + meta.title + "》");
      msg("");
      await refreshPosts();
    } catch (err) {
      var message = friendlyError(err);
      msg("删除失败：" + message, true);
      Suyun.toast("删除失败：" + message);
    } finally {
      setBusy(false);
    }
  }

  /* ---------- 连接 / 断开 ---------- */

  async function connectWith(options, preserveForm) {
    api = new GitHub.GitHubAPI(options);
    showDesk();
    setStatus("pending", "正在验证令牌…");
    el("connectMsg").textContent = "";

    try {
      var repo = await api.verify();
      var saved = {
        owner: options.owner,
        repo: options.repo,
        branch: options.branch || "main",
        dir: options.dir || "",
        token: options.token,
      };
      saveConn(saved);
      fillSettings();
      setStatus("ok", "已连接 · " + repo.full_name + " · " + saved.branch);
      checkDraft();
      await refreshDynasties();
      await refreshPosts();
      Suyun.toast("书房已开，可以落笔了");
      return true;
    } catch (err) {
      var message = friendlyError(err);
      var credentialError =
        err &&
        err.name === "GitHubError" &&
        (err.status === 401 || err.status === 403 || err.status === 404);
      if (preserveForm || credentialError) {
        api = null;
        showLock(message);
        if (preserveForm) {
          var form = el("connectForm");
          form.elements.owner.value = options.owner;
          form.elements.repo.value = options.repo;
          form.elements.branch.value = options.branch || "main";
          form.elements.dir.value = options.dir || "";
          form.elements.token.value = options.token;
        }
      } else {
        setStatus("error", message);
        msg(message, true);
      }
      return false;
    }
  }

  function readConnectForm(form) {
    var data = new FormData(form);
    return {
      owner: str(data.get("owner")),
      repo: str(data.get("repo")),
      branch: str(data.get("branch")) || "main",
      dir: str(data.get("dir")).replace(/^\/+|\/+$/g, ""),
      token: str(data.get("token")),
    };
  }

  async function onConnect(event) {
    event.preventDefault();
    var form = event.currentTarget;
    var options = readConnectForm(form);
    if (!options.owner || !options.repo) {
      el("connectMsg").textContent = "请填写用户名与仓库名。";
      return;
    }
    if (!options.token) {
      el("connectMsg").textContent = "请填写访问令牌。";
      return;
    }
    var button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    el("connectMsg").textContent = "正在验证…";
    var ok = await connectWith(options, true);
    button.disabled = false;
    if (ok) {
      el("connectMsg").textContent = "";
    } else if (el("connectMsg").textContent === "") {
      el("connectMsg").textContent = "连接失败，请检查令牌与仓库信息。";
    }
  }

  async function onSettings(event) {
    event.preventDefault();
    var token = str(el("setToken").value) || (conn && conn.token) || "";
    var options = {
      owner: str(el("setOwner").value),
      repo: str(el("setRepo").value),
      branch: str(el("setBranch").value) || "main",
      dir: str(el("setDir").value).replace(/^\/+|\/+$/g, ""),
      token: token,
    };
    if (!options.owner || !options.repo) {
      el("settingsMsg").textContent = "用户名与仓库名不能为空。";
      return;
    }
    if (!options.token) {
      el("settingsMsg").textContent = "请填写访问令牌。";
      return;
    }

    var button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    el("settingsMsg").textContent = "正在验证…";

    var test = new GitHub.GitHubAPI(options);
    try {
      var repo = await test.verify();
      api = test;
      saveConn(options);
      fillSettings();
      setStatus("ok", "已连接 · " + repo.full_name + " · " + options.branch);
      el("settingsMsg").textContent = "已保存并验证通过。";
      Suyun.toast("连接设置已保存");
      await refreshDynasties();
      await refreshPosts();
    } catch (err) {
      el("settingsMsg").textContent = friendlyError(err);
    } finally {
      button.disabled = false;
    }
  }

  async function disconnect() {
    if (busy) return;
    var ok = await confirmDialog({
      title: "断开书房？",
      text: "这会清除本机保存的令牌与仓库信息，下次需重新填写。本机草稿会保留。",
      okText: "断开",
      danger: true,
    });
    if (!ok) return;
    Suyun.store.remove(STORE_KEY);
    conn = null;
    api = null;
    posts = [];
    dynasties = [];
    dynastyOriginal = [];
    dynastyDraft = [];
    dynastyDirty = false;
    el("adminList").innerHTML = "";
    el("dynastyAdminList").innerHTML = "";
    renderStats();
    showLock("已断开连接。");
    Suyun.toast("已断开连接");
  }

  /* ---------- 留言管理密钥 ---------- */

  function commentsApiReady() {
    return Boolean(String(Suyun.cfg.commentsApi || "").trim());
  }

  function updateCommentsKeyStatus() {
    var status = el("commentsKeyStatus");
    if (!status) return;
    var hasKey = Boolean(Suyun.store.get(COMMENTS_KEY, ""));
    status.textContent =
      (hasKey ? "已设置" : "未设置") +
      (commentsApiReady() ? "" : " · 留言接口未配置");
  }

  function initCommentsKey() {
    updateCommentsKeyStatus();
    el("commentsKeyInput").value = "";
    el("commentsKeyMsg").textContent = "";
  }

  function onCommentsKey(event) {
    event.preventDefault();
    var value = str(el("commentsKeyInput").value);
    if (!value) {
      el("commentsKeyMsg").textContent = "请填写 Worker 的 ADMIN_SECRET。";
      return;
    }
    Suyun.store.set(COMMENTS_KEY, value);
    el("commentsKeyInput").value = "";
    el("commentsKeyMsg").textContent = "已保存在本机，打开文章页即可删除留言。";
    updateCommentsKeyStatus();
    Suyun.toast("留言管理密钥已保存");
  }

  async function clearCommentsKey() {
    var ok = await confirmDialog({
      title: "清除留言管理密钥？",
      text: "清除后，文章页不再显示留言的「删」按钮；Cloudflare 上的数据不受影响。",
      okText: "清除",
      danger: true,
    });
    if (!ok) return;
    Suyun.store.remove(COMMENTS_KEY);
    el("commentsKeyMsg").textContent = "已清除。";
    updateCommentsKeyStatus();
    Suyun.toast("留言管理密钥已清除");
  }

  /* ---------- 事件绑定 ---------- */

  function bind() {
    el("connectForm").addEventListener("submit", onConnect);
    el("settingsForm").addEventListener("submit", onSettings);
    el("commentsKeyForm").addEventListener("submit", onCommentsKey);
    el("clearCommentsKey").addEventListener("click", clearCommentsKey);
    el("editorForm").addEventListener("submit", publish);

    el("previewToggle").addEventListener("click", function () {
      togglePreview();
    });

    el("draftBtn").addEventListener("click", function () {
      saveDraft(false);
      Suyun.toast("草稿已存在本机浏览器");
    });

    el("resetBtn").addEventListener("click", async function () {
      var hasText =
        el("contentInput").value.trim() || el("titleInput").value.trim();
      if (hasText) {
        var ok = await confirmDialog({
          title: "清空案上笔墨？",
          text: "当前文字还没有发布，清空后只能靠本机草稿找回。",
          okText: "清空",
          danger: true,
        });
        if (!ok) return;
      }
      resetEditor();
      msg("已清空，可以重新落笔。");
      el("titleInput").focus();
    });

    el("imageBtn").addEventListener("click", function () {
      if (!api) {
        msg("请先连接仓库。", true);
        return;
      }
      el("imageInput").click();
    });

    el("imageInput").addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      event.target.value = "";
      if (file) handleImage(file);
    });

    el("refreshBtn").addEventListener("click", async function () {
        if (busy) return;
        setBusy(true, "正在刷新目录…");
        try {
          await refreshDynasties();
          var result = await refreshPosts();
          if (result) msg("目录已刷新。");
        } finally {
          setBusy(false);
        }
    });

    el("statsJumpBtn").addEventListener("click", function () {
      el("statsPanel").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    el("disconnectBtn").addEventListener("click", disconnect);

    el("restoreDraftBtn").addEventListener("click", restoreDraft);
    el("discardDraftBtn").addEventListener("click", async function () {
      var ok = await confirmDialog({
        title: "舍弃草稿？",
        text: "本机保存的草稿会被删除，已发布的内容不受影响。",
        okText: "舍弃",
        danger: true,
      });
      if (!ok) return;
      clearDraftStorage();
      el("draftBanner").hidden = true;
      Suyun.toast("草稿已舍弃");
    });

    el("adminList").addEventListener("click", function (event) {
      var target = event.target;
      if (!target || target.nodeType !== 1) return;
      var edit = target.closest("[data-edit]");
      if (edit) {
        startEdit(edit.getAttribute("data-edit"));
        return;
      }
      var del = target.closest("[data-delete]");
      if (del) {
        removePost(del.getAttribute("data-delete"));
      }
    });

    el("addDynastyBtn").addEventListener("click", addDynasty);
    el("saveDynastyBtn").addEventListener("click", saveDynasties);
    el("newDynastyInput").addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        addDynasty();
      }
    });
    el("dynastyAdminList").addEventListener("input", function (event) {
      var input = event.target.closest("[data-dynasty-name]");
      if (!input) return;
      var index = Number(input.getAttribute("data-dynasty-name"));
      if (!dynastyDraft[index]) return;
      dynastyDraft[index].name = input.value;
      markDynastyDirty();
    });
    el("dynastyAdminList").addEventListener("click", function (event) {
      var target = event.target;
      if (!target || target.nodeType !== 1) return;
      var up = target.closest("[data-dynasty-up]");
      if (up) {
        moveDynasty(Number(up.getAttribute("data-dynasty-up")), -1);
        return;
      }
      var down = target.closest("[data-dynasty-down]");
      if (down) {
        moveDynasty(Number(down.getAttribute("data-dynasty-down")), 1);
        return;
      }
      var del = target.closest("[data-dynasty-delete]");
      if (del) {
        deleteDynasty(Number(del.getAttribute("data-dynasty-delete")));
      }
    });

    el("confirmCancel").addEventListener("click", function () {
      closeConfirm(false);
    });
    el("confirmOk").addEventListener("click", function () {
      closeConfirm(true);
    });
    el("confirmModal").addEventListener("click", function (event) {
      if (event.target === el("confirmModal")) closeConfirm(false);
    });
    document.addEventListener("keydown", function (event) {
      if (!el("confirmModal").hidden && event.key === "Escape") {
        closeConfirm(false);
      }
    });

    var content = el("contentInput");
    content.addEventListener("input", function () {
      dirty = true;
      el("draftBanner").hidden = true;
      updateCounts();
      scheduleDraftSave();
      if (previewOn) {
        window.clearTimeout(previewTimer);
        previewTimer = window.setTimeout(renderPreview, 220);
      }
    });

    ["titleInput", "summaryInput", "tagsInput"].forEach(function (id) {
      el(id).addEventListener("input", function () {
        dirty = true;
        el("draftBanner").hidden = true;
        scheduleDraftSave();
      });
    });

    content.addEventListener("keydown", function (event) {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        if (!busy) el("editorForm").requestSubmit();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveDraft(false);
      }
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden && dirty) saveDraft(true);
    });
  }

  /* ---------- 启动 ---------- */

  async function init() {
    bind();
    Suyun.setPageTitle("提笔");
    populateDynastyPicker([]);
    initCommentsKey();
    updateCounts();
    updatePostCount();

    var stored = loadConn();
    if (!stored) {
      showLock("");
      return;
    }

    conn = stored;
    await connectWith(stored);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
