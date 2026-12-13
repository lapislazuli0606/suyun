# 春水集 · 一册宋韵个人文集

一个只用来看文章、写文章的小站：纸纹做底，宋体排印，手机上读着舒服。
没有注册、没有评论、没有后端。文章直接在网页里写好，按一下「发布」，
就会提交进 GitHub 仓库，由 GitHub Pages 呈现在网上。

只有持有仓库令牌的人能发布；其他访客只能读。

---

## 一、它长什么样

- **卷首**：按时间排的文章目录，可点标签筛选，日期写成「二〇二六年十二月十三日」。
- **文章页**：大字、宽行距、首行缩进、居中题名，顶部有细线阅读进度。
- **夜读**：右上角「夜 / 昼」切换墨色纸面，选择会记在本机。
- **手机适配**：窄屏自动改为左对齐题名、单列导航、更大的触控区域。
- **纸纹**：用 SVG 噪点生成，无外部图片依赖，浅色纸与深色纸各一套。
- **提笔台**：`admin.html`，写题名、摘要、标签、正文（Markdown），可预览、可插图、可改稿、可删除。

没有任何构建步骤，也没有第三方依赖。CSS、JS 全部在本仓库里，离线也能打开样式。

---

## 二、文件结构

```
.
├── index.html              卷首（文章目录）
├── post.html               文章阅读页
├── admin.html              提笔台（发布文章）
├── data/posts.json         文章目录（由提笔台自动维护）
├── data/dynasties.json     朝代分区（可在提笔台增删改）
├── posts/                  每篇文章的 Markdown 正文
│   └── kaijuan.md          示例文章，可删
├── assets/
│   ├── css/style.css       全部样式（纸纹、宋韵配色、手机适配）
│   ├── js/config.js        站点配置：站名、题记、仓库默认值
│   ├── js/site.js          公共脚本
│   ├── js/markdown.js      Markdown 排印
│   ├── js/home.js          卷首目录
│   ├── js/post.js          文章阅读
│   ├── js/comments.js      文章留言与喜欢
│   ├── js/github.js        GitHub Contents API 封装
│   ├── js/admin.js         提笔台逻辑
│   ├── favicon.svg         站点图标（印章）
│   ├── apple-touch-icon.png、icon-192.png、icon-512.png  手机主屏图标
│   └── uploads/            插图自动存到这里（首次插图时创建）
├── manifest.webmanifest    手机「添加到主屏幕」的配置
└── README.md
```

---

## 三、三步上线

### 1. 新建仓库

登录 GitHub，右上角 **+ → New repository**。

- 仓库名：
  - 想用 `https://你的用户名.github.io` 这种根地址，仓库名就填 **`你的用户名.github.io`**；
  - 想用 `https://你的用户名.github.io/任意名字/`，仓库名随意，例如 `suyun`。
- 可见性选 **Public**（免费账号的 GitHub Pages 只支持公开仓库）。
- 不要勾选 README、.gitignore，保持空仓库。

### 2. 上传这些文件

把本文件夹里的**全部内容**（不是外层文件夹）上传到仓库根目录，保持目录结构不变。

> 拿到的是压缩包时，请先解压，再上传解压出来的文件；GitHub 不会自动解压。
> `.nojekyll` 与 `.gitignore` 是以点开头的隐藏文件，网页上传时若看不到，可以忽略，不影响使用。

方式一（网页，最省事）：仓库页 **Add file → Upload files**，把 `index.html`、`assets`、`data`、`posts` 等一起拖进去，提交。

方式二（命令行）：

```bash
cd suyun-site
git init
git add .
git commit -m "初置春水集"
git branch -M main
git remote add origin https://github.com/你的用户名/你的仓库.git
git push -u origin main
```

> `.nojekyll` 是空文件，用来跳过 Jekyll 处理，建议一并上传。

### 3. 打开 GitHub Pages

仓库页 **Settings → Pages**：

- **Source**：`Deploy from a branch`
- **Branch**：`main`，目录选 `/ (root)`
- 保存。

等几分钟，访问：

- 用户站：`https://你的用户名.github.io`
- 项目站：`https://你的用户名.github.io/仓库名/`

能看到卷首和示例文章，就成功了。

---

## 四、改成你自己的名字

打开 `assets/js/config.js`，改这几行：

```js
siteName: "春水集",              // 站名，前两个字会刻进印章
tagline: "只有相思无尽处", // 站名旁的小字
author: "临溪主人",             // 页脚署名
intro: "见字如面，祝您阅读愉快。",   // 卷首语
motto: "情知木石无云补",   // 页脚小字
```

改完提交，刷新页面即可。站名、印章、页脚会一起变。

如果愿意，也可以把仓库信息预先写进去，换设备时少填两栏：

```js
repo: {
  owner: "你的GitHub用户名",
  name: "仓库名",
  branch: "main",
  dir: "",        // 站点在仓库子目录时填，如 docs；根目录留空
},
```

> `dir` 只影响**写入仓库的路径**。站点文件放在仓库根目录时留空；放在 `docs/` 下时填 `docs`。

---

## 五、做一枚发布用的令牌

提笔台靠 GitHub 的 **Fine-grained personal access token** 写仓库。整个过程只在浏览器里完成。

1. 打开 <https://github.com/settings/personal-access-tokens/new>。
2. **Token name** 随便取，例如 `suyun-publish`。
3. **Expiration** 建议 90 天（到期重新生成一枚即可）。
4. **Repository access** 选 **Only select repositories**，只勾选这个网站仓库。
5. **Permissions → Repository permissions**：
   - **Contents**：`Read and write`（必须）
   - **Metadata**：会自动变成 `Read`，不用管
   - 其他权限全部留空。
6. 点 **Generate token**，复制 `github_pat_...`（只显示一次）。

然后：

1. 打开 `https://你的站点/admin.html`，点页脚「书房 · 提笔」也能进。
2. 填用户名、仓库名、分支（一般是 `main`）、站点目录（根目录留空），粘贴令牌。
3. 点「验证并连接」。

连接成功后，令牌只存在**你这台设备**的浏览器 localStorage 里，不会写进仓库，也不会发给任何第三方。

> 手机、平板、另一台电脑都要各自填一次令牌。清理浏览器数据后也要重填。

---

## 六、怎么发文

1. 进 `admin.html`，写题名、摘要（可留空，会自动摘取），选朝代，填标签（逗号分隔）。
2. 正文用 Markdown：

   ```markdown
   ## 小标题

   一段正文。空行分段。

   **粗体**、*斜体*、`行内代码`、[链接](https://example.com)

   > 引文

   - 列表
   - 列表

   ![图片说明](assets/uploads/xxx.jpg)
   ```

3. 点「预览」看排印效果；点「插图」可直接上传图片（JPG / PNG / WebP / GIF，单张 10MB 以内）。
4. 点「发布」。文章会写进 `posts/`，目录写进 `data/posts.json`。
5. 等约一分钟，GitHub Pages 生成完成，卷首即可看到。

其他操作：

- **改稿**：在「卷中文章」点「改」，改完点「更新」。文章网址不变。
- **删除**：点「删」。正文与目录条目会一起移除。
- **草稿**：点「存草稿」，或边写边自动存；刷新页面后顶部会出现「发现本机草稿」，点「继续写」恢复。
- **快捷键**：`Ctrl / Cmd + Enter` 发布，`Ctrl / Cmd + S` 存草稿。
- **示例文章**：`posts/kaijuan.md` 与目录里的 `kaijuan` 是示例，读过之后点「删」即可；也可手动到 GitHub 删除后编辑 `data/posts.json`。
- **写作统计**：提笔台顶部的「数据」按钮可以跳到统计面板，查看总篇数、总字数、总阅读时长、平均每篇、跨朝代篇数，以及按朝代、按年份的分布和最长/最短篇。

### 朝代分区

提笔台的「朝代分区」可以随时：

- **增加**：输入朝代名，点「添加」，再点「保存分区」。
- **改名**：直接改后面的名字，保存即可；文章会自动跟着新名字显示。
- **调顺序**：用 ↑ ↓ 调整；卷首的快捷目录会按这个顺序排。
- **删除**：该朝文章会归入「未分卷」，文章本身不会丢。
- **跨朝代**：一篇文章可以同时勾选多个朝代；它会同时出现在几个分区里，卡片上会标「跨朝代」。

默认的十六朝是：先秦、秦、汉、三国、晋、南北朝、隋、唐、五代十国、宋、辽、西夏、金、元、明、清。
这些默认值写在 `data/dynasties.json` 和 `assets/js/config.js`，在网页里改过之后，以 `data/dynasties.json` 为准。

### 读者留言与喜欢

留言和喜欢用一个小后端：**Cloudflare Worker + D1**，不需要读者注册。  
后端代码和部署步骤在项目外层的 `comments-worker/` 目录（不在站点压缩包里）。

1. 按 `comments-worker/README.md` 建 D1 数据库、部署 Worker。
2. 把 Worker 地址填进 `assets/js/config.js` 的 `commentsApi`。
3. 把 Worker 的 `ADMIN_SECRET` 填进提笔台的「留言管理」，保存。
4. 打开任意文章，留言旁边就会出现「删」按钮；密钥只存在你的浏览器里。

`commentsApi` 留空时，文章页不会显示留言区，阅读不受影响。

### 手动发文（不想用网页时）

1. 在 `posts/` 新建 `slug.md`，写入正文。
2. 在 `data/posts.json` 的 `posts` 数组最前面加一项：

   ```json
   {
     "slug": "slug",
     "title": "题名",
     "summary": "摘要",
     "date": "2026-12-13",
      "updated": "2026-12-13T04:00:00.000Z",
      "tags": ["随笔"],
      "dynasty": "tang",
      "chars": 800,
     "minutes": 2
   }
   ```

   > `dynasty` 填 `data/dynasties.json` 里的 `id`（例如 `tang`）；留空就归入「未分卷」。

3. 提交，等 Pages 更新。

---

## 七、想再改改样子

都在 `assets/css/style.css` 开头的一组变量里：

```css
:root {
  --paper: #e9efdc;   /* 纸色 */
  --ink: #223026;     /* 墨色 */
  --seal: #2f6b4d;    /* 朱砂（印章、强调） */
  --accent: #3d7a58;  /* 天青（链接、进度条） */
  --measure: 41rem;   /* 正文栏宽 */
}
```

- 想更素：把 `--seal` 调暗一点，或把 `--paper` 调得更接近米白。
- 想换字体：改 `--font-serif` 的字族顺序。默认用系统宋体：Mac/iOS 是 Songti SC，Windows 是 SimSun。
- 想换纸纹：搜 `--grain`，调整 `baseFrequency` 与 `feColorMatrix` 里的透明度。
- 想起个更长的站名：印章会自动取前两个字，其余显示在页眉。

---

## 八、安全与边界

- 网站是纯静态的，**没有注册、没有数据库、没有服务端**。所谓「只有我能发布」，靠的是：令牌只在你手里。
- `admin.html` 是公开可访问的，但没有令牌什么也做不了；别人用自己的令牌也只能写进他们自己的仓库。
- 不要把这枚令牌提交到仓库、写进代码、发给别人，也不要在公共电脑上保存。
- 如果怀疑泄露，立即到 GitHub 撤销令牌，重新生成一枚。
- 正文和 Markdown 渲染都会转义 HTML，避免文章里混入脚本；但仍是「自己写、自己发」的场景，请不要粘贴来路不明的脚本内容。
- GitHub Pages 对公开仓库免费；私有仓库的 Pages 需要付费套餐。

---

## 九、本地预览

`fetch` 读取 `data/posts.json` 不能用 `file://` 打开，需要起一个本地静态服务：

```bash
cd suyun-site
python -m http.server 8000
```

然后访问 <http://localhost:8000>。

也可以用 VS Code 的 Live Server 插件，或任意静态服务器。

---

## 十、常见问题

**发布后文章页 404？**
GitHub Pages 需要几十秒生成。等一分钟再刷新；刚发布时目录里已有条目，正文文件可能稍晚一点。
GitHub 的页面缓存最长约十分钟，若目录没变，强制刷新（`Ctrl / Cmd + Shift + R`）通常即可。

**`admin.html` 报 401？**
令牌过期或复制不完整。重新生成一枚，在「连接设置」里换掉。

**报 404 / 找不到仓库？**
核对用户名、仓库名、分支。站点在子目录（如 `docs`）时，提笔台的「站点目录」必须填 `docs`，否则会写到仓库根目录。

**报 409？**
仓库刚在别处被改动（例如手动改了 `posts.json`）。点「刷新」再发布一次。

**插图失败？**
单张不能超过 10MB；只支持 JPG / PNG / WebP / GIF。手机照片建议先压缩。

**目录里出现乱码或旧文章？**
浏览器缓存。强制刷新（`Ctrl / Cmd + Shift + R`）；目录请求本身已带时间戳，一般无需处理。

**换电脑后打不开提笔台？**
令牌存在原来那台设备的浏览器里，新设备需要重新填一次。

**能把站点放在 `docs/` 目录吗？**
可以。Pages 的目录选 `/docs`，同时把提笔台的「站点目录」填成 `docs`。

**想绑自己的域名？**
仓库 **Settings → Pages → Custom domain** 填域名，按提示在域名商处加 CNAME 记录；GitHub 会自动签发 HTTPS 证书。

**手机主屏图标可以换吗？**
可以。`assets/apple-touch-icon.png`、`icon-192.png`、`icon-512.png` 都是同一枚红底「素」字印章；换成自己的图即可，尺寸保持不变。

---

## 十一、一点说明

示例文章和「春水集」这个名字都只是起笔。你可以把站名改掉，把示例删掉，
然后在某个晚上，写下第一行真正属于自己的字。

情知木石无云补。
