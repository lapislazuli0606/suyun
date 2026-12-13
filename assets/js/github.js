/* ============================================================
   春水 · GitHub 仓库读写
   用细粒度访问令牌（Fine-grained token）通过 Contents API
   直接提交文章到仓库，GitHub Pages 随后自动更新。
   ============================================================ */
(function () {
  "use strict";

  var API_ROOT = "https://api.github.com";

  function GitHubError(message, status, detail) {
    this.name = "GitHubError";
    this.message = message;
    this.status = status || 0;
    this.detail = detail || null;
  }
  GitHubError.prototype = Object.create(Error.prototype);
  GitHubError.prototype.constructor = GitHubError;

  function joinPath() {
    var parts = [];
    for (var i = 0; i < arguments.length; i++) {
      var part = arguments[i];
      if (!part) continue;
      part = String(part).replace(/^\/+|\/+$/g, "");
      if (part) parts.push(part);
    }
    return parts.join("/");
  }

  function encodePath(path) {
    return String(path)
      .split("/")
      .filter(Boolean)
      .map(encodeURIComponent)
      .join("/");
  }

  function bytesToBase64(bytes) {
    var binary = "";
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return window.btoa(binary);
  }

  function base64ToBytes(base64) {
    var binary = window.atob(String(base64).replace(/\s+/g, ""));
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function toBase64(text) {
    return bytesToBase64(new TextEncoder().encode(String(text)));
  }

  function base64ToText(base64) {
    return new TextDecoder("utf-8").decode(base64ToBytes(base64));
  }

  function GitHubAPI(options) {
    options = options || {};
    this.owner = String(options.owner || "").trim();
    this.repo = String(options.repo || "").trim();
    this.branch = String(options.branch || "main").trim() || "main";
    this.dir = String(options.dir || "")
      .trim()
      .replace(/^\/+|\/+$/g, "");
    this.token = String(options.token || "").trim();
  }

  GitHubAPI.prototype.repoPath = function (path) {
    return joinPath(this.dir, path);
  };

  GitHubAPI.prototype.request = function (method, path, body) {
    if (!this.owner || !this.repo) {
      return Promise.reject(new GitHubError("请先填写用户名与仓库名", 0));
    }
    if (!this.token) {
      return Promise.reject(new GitHubError("请先填写访问令牌", 0));
    }

    var url =
      API_ROOT +
      "/repos/" +
      encodeURIComponent(this.owner) +
      "/" +
      encodeURIComponent(this.repo) +
      path;

    var headers = {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + this.token,
      "X-GitHub-Api-Version": "2022-11-28",
    };
    var init = { method: method, headers: headers, cache: "no-store" };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    return fetch(url, init).then(function (res) {
      if (res.status === 204) return null;
      return res.text().then(function (text) {
        var data = null;
        if (text) {
          try {
            data = JSON.parse(text);
          } catch (e) {
            data = null;
          }
        }
        if (!res.ok) {
          var message =
            (data && data.message) || "请求失败（HTTP " + res.status + "）";
          throw new GitHubError(message, res.status, data);
        }
        return data;
      });
    });
  };

  /* 验证令牌并取仓库信息 */
  GitHubAPI.prototype.verify = function () {
    var self = this;
    return this.request("GET", "").then(function (repo) {
      if (repo && repo.default_branch && !self.branch) {
        self.branch = repo.default_branch;
      }
      return repo;
    });
  };

  /* 读文件；不存在返回 null */
  GitHubAPI.prototype.getFile = function (path, ref) {
    var apiPath = this.repoPath(path);
    var query = "?ref=" + encodeURIComponent(ref || this.branch);
    return this.request(
      "GET",
      "/contents/" + encodePath(apiPath) + query
    ).catch(function (err) {
      if (err.status === 404) return null;
      throw err;
    });
  };

  GitHubAPI.prototype.getText = function (path) {
    return this.getFile(path).then(function (file) {
      return file ? base64ToText(file.content) : null;
    });
  };

  GitHubAPI.prototype.getJson = function (path) {
    return this.getFile(path).then(function (file) {
      if (!file) return { data: null, sha: null };
      var text = base64ToText(file.content);
      var data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new GitHubError("目录文件不是合法的 JSON", 422, text);
      }
      return { data: data, sha: file.sha };
    });
  };

  GitHubAPI.prototype.putFile = function (path, text, options) {
    options = options || {};
    return this.putBase64(path, toBase64(text), options);
  };

  GitHubAPI.prototype.putBase64 = function (path, base64, options) {
    options = options || {};
    var payload = {
      message: options.message || "更新站点内容",
      content: base64,
      branch: this.branch,
    };
    if (options.sha) payload.sha = options.sha;
    return this.request(
      "PUT",
      "/contents/" + encodePath(this.repoPath(path)),
      payload
    );
  };

  GitHubAPI.prototype.deleteFile = function (path, sha, message) {
    return this.request(
      "DELETE",
      "/contents/" + encodePath(this.repoPath(path)),
      {
        message: message || "删除站点内容",
        sha: sha,
        branch: this.branch,
      }
    );
  };

  window.SuyunGitHub = {
    GitHubAPI: GitHubAPI,
    GitHubError: GitHubError,
    joinPath: joinPath,
    toBase64: toBase64,
    base64ToText: base64ToText,
    bytesToBase64: bytesToBase64,
  };
})();
