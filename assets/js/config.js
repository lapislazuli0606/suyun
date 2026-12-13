/* ============================================================
   春水 · 站点配置
   改这里，就能换站名、题记与默认仓库。
   ============================================================ */
window.SITE_CONFIG = {
  /* 站名（两字最佳，会刻在印章里） */
  siteName: "春水集",

  /* 站名旁的小字 */
  tagline: "只有相思无尽处",

  /* 页脚署名 */
  author: "临溪主人",

  /* 卷首语 */
  intro: "见字如面，祝您阅读愉快。",

  /* 页脚小字 */
  motto: "情知木石无云补",

  /* 文章目录与正文目录（相对站点根目录） */
  dataPath: "data/posts.json",
  postsPath: "posts/",
  dynastiesPath: "data/dynasties.json",

  /* 留言与喜欢的后台地址（Cloudflare Worker）。
     留空则文章页不显示留言区；部署后填 https://xxx.workers.dev */
  commentsApi: "https://suyun-comments.hwgy1220.workers.dev",

  /* 默认朝代分区。网站第一次读不到 data/dynasties.json 时使用；
     之后可以在「提笔」页的「朝代分区」里增删改，不必改这里。 */
  dynasties: [
    { id: "pre-qin", name: "先秦" },
    { id: "qin", name: "秦" },
    { id: "han", name: "汉" },
    { id: "three-kingdoms", name: "三国" },
    { id: "jin", name: "晋" },
    { id: "northern-southern", name: "南北朝" },
    { id: "sui", name: "隋" },
    { id: "tang", name: "唐" },
    { id: "five-dynasties", name: "五代十国" },
    { id: "song", name: "宋" },
    { id: "liao", name: "辽" },
    { id: "western-xia", name: "西夏" },
    { id: "jurchen-jin", name: "金" },
    { id: "yuan", name: "元" },
    { id: "ming", name: "明" },
    { id: "qing", name: "清" },
  ],

  /* 发布用的仓库默认值，可留空，之后在「提笔」页填写 */
  repo: {
    owner: "", // GitHub 用户名
    name: "", // 仓库名
    branch: "main",
    dir: "", // 站点在仓库中的子目录，如 docs；根目录留空
  },
};
