# 微蕉阁 (WeiJiaoGe)

<p align="center">
  <a href="https://hobbytp.github.io/weijiaoge/">
    <img src="https://img.shields.io/badge/🌐_在线预览-Live_Demo-4285F4?style=for-the-badge" alt="Live Demo" />
  </a>
  <a href="https://github.com/hobbytp/weijiaoge/actions/workflows/fetch.yml">
    <img src="https://github.com/hobbytp/weijiaoge/actions/workflows/fetch.yml/badge.svg" alt="Fetch and Deploy" />
  </a>
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fhobbytp%2Fweijiaoge">
    <img src="https://vercel.com/button" alt="Deploy with Vercel" />
  </a>
  <a href="https://app.netlify.com/start/deploy?repository=https://github.com/hobbytp/weijiaoge">
    <img src="https://www.netlify.com/img/deploy/button.svg" alt="Deploy to Netlify" />
  </a>
</p>

微蕉阁精选用 AI 创作的图像、实时 3D、游戏和短片。你可以转动一条机械龙，看看取景怎样改变画面重心，也可以在微蕉工坊的深海中停留，等一头由万尾小鱼组成的鲸回望。

[访问微蕉阁](https://hobbytp.github.io/weijiaoge/) · [反馈失效链接或申请下架](https://github.com/hobbytp/weijiaoge/issues/new)

## 从哪里开始

| 页面 | 可以做什么 | 页面源码 | 数据 |
| --- | --- | --- | --- |
| 精选 | 体验本期作品，切换图像版本、试算源码参数、分享自己的取景 | [index.html](index.html) · [home.js](home.js) | [精选与点评](public/home/picks.js) · [作品清单](public/showcase.json) |
| 图像案例 | 按分类和功能标签找效果图，在工作台逐步查看、复制提示词，或转到 Google AI Studio 尝试 | [cases.html](cases.html) · [cases.js](cases.js) | [cases.json](public/cases.json) |
| AI 作品馆 | 按模型和技术找实时 3D、代码渲染短片与生成视频，体验作品、查看源码或制作记录 | [showcase.html](showcase.html) · [showcase.js](showcase.js) | [showcase.json](public/showcase.json) |
| 微蕉工坊 | 在《万鱼成鲸》中引鱼、与巨鲸对视，或在《风过留字》中写一幅会动的山水 | [shoal.html](shoal.html) · [wind.html](wind.html) | 单个 HTML，可离线体验 |
| 资源索引 | 搜索、筛选和排序 Nano Banana 相关仓库与文章 | [resources.html](resources.html) · [app.js](app.js) | [data.json](public/data.json) |

### 从精选动手试

- 在《碧海之上的龙》点「镜头拆解」，保持倍率不变，移动滑块看龙眼怎样进入画面。「分享视角」保留取景，动画进度不会同步。
- 在《起伏之间》调整衰减系数，观察公式和试算结果，再去看《风过留字》的制作手记。试算不会改动作者原作。
- 在《万鱼成鲸》的鲸身下方按住海水，等鲸低头，再慢慢移动。点「创作手记」可以下载完整源码。
- 在[《风过留字》](wind.html)输入一两个字，点「寄给朋友」复制链接。对方先看到山水，触碰竹帘才显字。题字写在链接的 `#gift=` 片段中，任何拿到链接的人都能读到。离线时可以保存图片。

首页的「显示微蕉点评」开关会在当前浏览器记住选择。关闭后，精选详情中的点评仍可单独展开，原作、源码和练习始终可用。分享链接不传递点评偏好或主题。

### 在作品馆学习源码

想看一件 3D 作品如何把交互写进单个 HTML 文件？可以从《碧海之上的龙》开始。

1. 在「实时 3D」中选择 `GPT-6.3 Astra`，勾选「有源码」和「单 HTML」。
2. 打开《碧海之上的龙》，拖动旋转视角，按 `D` 切换特写，按 `R` 复位。
3. 关闭作品，点击卡片上的「学习源码」→「查看源码」。在作者的 `index.html` 中搜索 `KeyD` 和 `KeyR`，跟着 `detail()` 和 `reset()` 看镜头如何变化。

- **有源码** 表示作者公开了代码。复用前请分别核对代码、素材和依赖的许可。
- **单 HTML** 表示作品代码和素材都在一个 HTML 文件里，允许联网加载 Three.js 等通用库。多文件作品同样可收录。
- **站内体验** 只显示能在本站直接运行的作品。标有「仅原站体验」的作品可从详情页前往作者站点。

筛选条件可以叠加。「全部技术」列出当前栏目已核实的制作工具、渲染方式或游戏引擎。一件作品可以同时标记 Three.js 和 WebGL，每次可选一种技术筛选。没有可靠技术信息的作品仍可通过模型找到。

### 看懂一部渲染短片

在「代码渲染」里选择 Blender，可以找到数字生命卡兹克的《圆明园》、太空电梯和《清明上河图》。打开《圆明园》可以展开、复制作者提示词。打开汴京人物版，点「对照早期版」可回看作者的空城版本。选择 Remotion 并勾选「有源码」，可查看 11 秒动态图文的实现。

标记「X 原帖播放」的作品由 X 官方播放器提供，打开详情后点击播放键。精选页的「分享导读」会保留所选版本和时间提示，观看时需手动拖到对应位置。若网络或平台限制播放，可直接打开作者原帖。想看视频模型直接生成的成片，请切换到「生成视频」。

## 本地预览

使用 Node.js 18 或更高版本，在仓库根目录运行以下命令。预览仓库中已有的内容无需配置 API 密钥或重新采集数据。

```sh
npm run preview
```

打开[精选首页](http://localhost:5173/)、[图像案例](http://localhost:5173/cases.html)、[微蕉工坊](http://localhost:5173/shoal.html)或[资源索引](http://localhost:5173/resources.html)。作品馆可直达[实时 3D](http://localhost:5173/showcase.html#works)、[代码渲染](http://localhost:5173/showcase.html#renders)和[生成视频](http://localhost:5173/showcase.html#videos)。除工坊外，页面通过 HTTP 加载 JSON。localhost 链接仅供本机预览。

## 收录与更新

首页由人工选编。按[策展规范](docs/curation.md)维护 [picks.js](public/home/picks.js) 中的顺序、点评与练习。实时作品和渲染短片通过 ID 引用作品馆，图像对照使用作者发布的原图和提示词。定时采集不会替换首页选题。

### AI 作品馆

默认按「最新收录」展示。新增作品时将 `addedOn` 填为首次入馆日期（YYYY-MM-DD），补资料时保留原日期。同日作品按数据文件顺序排列。「编辑排序」恢复原有顺序和精选展示。栏目数字为总数，Astra Games 旁的数字为当前栏目中来自该站的作品数。

作品馆由人工精选，优先推荐公开源码的优质作品。同时勾选「有源码」和「有 Prompt」可查找两者都有的作品。「Astra Games」按收录来源筛选，模型以作者披露为准。编辑 [public/showcase.json](public/showcase.json) 时，按成品的体验方式和制作过程分类。

| 栏目 | 数据字段 | 收录范围 |
| --- | --- | --- |
| 实时 3D | `works` | 浏览器实时绘制的场景、模型、互动游戏与动画 |
| 代码渲染 | `renders` | 大模型编写场景、建模或动效代码后渲染出的成片，例如 Blender 漫游与 Remotion 动画 |
| 生成视频 | `videos` | 视频模型直接生成的短片 |

游戏录屏和操作解说可以作为制作记录。只找到解说时，先查作者发布的最终作品。有源码或提示词、只能核实演示的互动作品，在「实时 3D」中标明演示。选稿标准、核验记录和点评示例见[策展规范](docs/curation.md)。

1. **核对作者和模型。** 以作者原帖、原仓库或官方作品页为准，按作者披露的名称记录模型。允许人工调试，提示词可选。
2. **保留原始出处和最终地址。** `sourceUrl` 指向作者发布作品的页面，`demoUrl` 直达具体作品的运行页，视频用 `videoUrl` 直达原片。合集和转帖只用于发现线索。同一仓库有多件作品时，分别记录每件作品的入口。
3. **核实学习资源。** `codeUrl` 指向该作品的源文件、项目目录或作者提供的源码包。仅提到已交付工程时，不标「有源码」。可用 `processUrl` 记录作者的制作过程，`previousUrl` 记录可供比较的早期版本，`promptUrl` 记录提示词出处。提供可复制的 `promptText` 时须核对原文并保留出处。
4. **按证据标记技术。** `technologies` 是可选的字符串数组，例如 `["Three.js", "WebGPU", "WebGL"]`。以对应版本的作者说明、实际执行的渲染代码或浏览器运行记录为准。仅打包依赖、作者在其他作品用过某工具、或画面看起来相似都不足以标记。检查实际依赖后再标记 `singleHtml`。
5. **验证实际体验。** 打开最终地址，确认模型能操作、动画能渲染、游戏能进入或视频能播放。根据授权与运行方式填写 `access`。两类短片均记录时长 `durationSeconds`，省略 `singleHtml`。

| `access` | 展示方式 | 收录要求 |
| --- | --- | --- |
| `external` | 仅原站体验 | 作者提供了可用的试玩页。未确认站内分发授权时使用此方式。 |
| `preview` | 原站演示 | `demoUrl` 指向能观看演示的作品页。在 `controls` 说明平台或访问限制。 |
| `embedded` | 站内体验 | 核实授权，记录 `codeUrl`、`codeLicense` 和 `licenseUrl`。在 `public/showcase/<id>.json` 中保存 `html` 和 `license`，并在作品馆内实测。 |
| `stream` | 站内播放 | `videoUrl` 可由浏览器在本站直接播放。 |
| `x-post` | X 原帖播放或原帖演示 | `sourceUrl` 填作者的 X 单条原帖，`videoUrl` 保留从该帖核对的媒体地址，`cover` 填封面。只在打开详情后加载 X 官方原帖，播放清晰度由平台决定。互动作品的录屏放在 `works`，注明演示限制，省略 `demoUrl` 和 `singleHtml`。 |

#### Astra Games 增量采集

运行 `node scripts/collect-astra.mjs`，通过 [YC 公开只读接口](https://astra-games.ycombinator.com/llms.txt) 分页读取清单，无需登录。每周和手动触发的 Fetch and Deploy 工作流也运行此命令，将 `scratch/astra-games.json` 作为 `astra-games` 构件保存。采集不会直接改动作品馆或首页。

1. 对照[核验清单](docs/astra-games.tsv)的前五列检查 ID、页面标识、提示词标志、试玩地址和 X 原帖。报告中 `candidates` 列出新增和变更作品的详情，`missing` 列出本次未见的 ID。点赞变化、同地址的正文修改或后续公开的仓库需要另行复查。
2. 核实作者、原始 Prompt 或对应源码、演示、授权与重复项。未标记 Prompt 的作品也要查作者原帖和仓库。保留 `astraUrl` 指向作品详情，站内提示词使用详情页的 `#prompt` 链接。复用提示词时按 YC 说明标注原作。
3. 将通过核验的记录合入作品馆，更新 TSV 中的作品 ID 和核验记录。暂不收录的作品使用 `-` 并记录原因。缺失项先确认原作状态，保留已有编辑信息。运行 `node scripts/test-astra.mjs` 和作品馆检查。

### Nano Banana 资源与案例

[更新脚本](scripts/update.mjs) 从 [GitHub 仓库](fetchers/github.mjs) 和 [文章网页](fetchers/article-extractor.mjs) 采集内容，提取提示词、效果和图片，更新 `public/data.json` 与 `public/cases.json`。运行 `npm run update` 不会刷新作品馆清单。

## 一键部署与托管

### GitHub Pages（推荐）

1. **Fork 本仓库** 到你的 GitHub 账号。
2. 进入仓库 **Settings** -> **Pages**，在 **Build and deployment** 下将 **Source** 设置为 **GitHub Actions**。
3. 如需启用相关搜索和大模型提取服务，按 [GitHub Secrets 配置说明](GITHUB_SECRETS_SETUP.md) 配置密钥。
4. 在 **Actions** 中选择 **Fetch and Deploy**，点击 **Run workflow** 手动运行。发布后可访问 `https://<你的用户名>.github.io/weijiaoge/`。

[发布工作流](.github/workflows/fetch.yml) 计划于每周日 02:00 UTC（北京时间周日 10:00）运行。向 `master` 推送匹配工作流路径的改动也会触发发布。工作流自动更新 Nano Banana 数据，并将五个页面、脚本和 `public/` 一起发布。

### Vercel 与 Netlify

使用本页顶部的 **Deploy with Vercel** 或 **Deploy to Netlify** 按钮导入仓库。[Vercel 配置](vercel.json) 选择静态部署，与 GitHub Pages 共用[构建脚本](scripts/build-site.mjs)。在 Netlify 中也可以将构建命令设为 `node scripts/build-site.mjs`，发布目录设为 `_site`。

`server.js` 只用于本地预览。发布时，`index.html` 和 `public/` 应在同一层。部署完成后检查 `/` 和 `/public/showcase.json`，应分别返回首页和作品清单。

## 开发与验证

| 操作 | npm | Makefile |
| --- | --- | --- |
| 安装开发和采集依赖 | `npm install` | `make install` |
| 启动开发服务 | `npm run dev` | `make dev` |
| 刷新 Nano Banana 资源与案例 | `npm run update` | `make update` |
| 预览已有内容 | `npm run preview` | `make preview` |

运行 `make help` 可查看其他命令。

### 首页与作品馆检查

```sh
node scripts/test-home.mjs
node scripts/test-showcase.mjs
node scripts/test-astra.mjs
```

[首页检查](scripts/test-home.mjs) 核对导航和发布文件、精选来源、提示词、导读时间点及练习引用的代码。[作品馆检查](scripts/test-showcase.mjs) 核对作品 ID 和最终地址是否重复、链接格式、部分已知中转地址、站内资源及导航入口。通过后分别输出 `Home OK` 和 `Showcase OK`。外链可用性、模型归属、授权范围及实际交互仍需人工核实。

安装项目依赖与 Google Chrome 后，保持 `npm run preview` 运行，在另一个终端执行 `node scripts/test-home-browser.mjs` 和 `node scripts/test-showcase-browser.mjs`。前者验证缺图提示、点评偏好、图像与参数分享、收件人拆信和源码下载。后者验证移动端组合筛选、清空条件、栏目切换与学习链接。两项检查都阻断外部 HTTPS 请求。

### Nano Banana 提取逻辑与测试

- [混合提取器](fetchers/hybrid-extractor.mjs) 结合传统规则、LangExtract 与增强提取。
- [LangExtract](fetchers/langextract-extractor.mjs) 识别 `Prompt`、`提示词`、`输入` 等标签以及代码块和引号格式。标签后的普通正文最多匹配 4 行，提取结果最多保留 400 个字符。图片提取支持 `<img>` 与 Markdown 图片。
- [案例提取器](fetchers/case-extractor.mjs) 适配 ZHO README。章节内找不到图片时，会按标题关键词与编号在全文中匹配。
- 运行 `npm run test:stage1` 查看阶段 1 集成测试日志，运行 [`node test-zho-langextract.mjs`](test-zho-langextract.mjs) 核查 ZHO 案例与图片统计。

## 贡献与工作流

建议使用独立分支开发并提交 GitHub PR。新增作品时，请附上原始出处、最终体验地址和实测结果，方便复核。

## 注意事项

- Nano Banana 使用案例页不会把 `.mov` 等视频当作图片展示。生成视频在 AI 作品馆单独展示。
- [LangExtract 集成测试](scripts/test-langextract-integration.mjs) 使用 Vitest 接口，默认依赖中未包含 `vitest`。运行该测试前需另行安装并配置。

