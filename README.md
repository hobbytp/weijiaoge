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

微蕉阁收集 Gemini Nano Banana 的资源与图像案例，也精选不同大模型生成的实时 3D 作品和视频。你可以对照效果图学习提示词，试玩浏览器游戏，或从作品卡片找到作者公开的源码。

[访问微蕉阁](https://hobbytp.github.io/weijiaoge/) · [反馈失效链接或申请下架](https://github.com/hobbytp/weijiaoge/issues/new)

## 从哪里开始

| 页面 | 可以做什么 | 页面源码 | 数据 |
| --- | --- | --- | --- |
| 资源列表 | 搜索、筛选和排序 Nano Banana 相关仓库与文章 | [index.html](index.html) · [app.js](app.js) | [data.json](public/data.json) |
| 使用案例 | 按分类和功能标签找效果图，在工作台逐步查看、复制提示词，或转到 Google AI Studio 尝试 | [cases.html](cases.html) · [cases.js](cases.js) | [cases.json](public/cases.json) |
| AI 作品馆 | 按模型和技术找实时 3D、代码渲染短片与生成视频，体验作品、查看源码或制作记录 | [showcase.html](showcase.html) · [showcase.js](showcase.js) | [showcase.json](public/showcase.json) |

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

标记「X 原帖播放」的作品由 X 官方播放器提供，打开详情后点击播放键。网络环境或平台访问要求可能影响播放，详情保留作者原帖入口。想看视频模型直接生成的成片，请切换到「生成视频」。

## 本地预览

使用 Node.js 18 或更高版本，在仓库根目录运行以下命令。预览仓库中已有的内容无需配置 API 密钥或重新采集数据。

```sh
npm run preview
```

打开 [资源列表](http://localhost:5173/)、[使用案例](http://localhost:5173/cases.html) 或 AI 作品馆的[实时 3D](http://localhost:5173/showcase.html#works)、[代码渲染](http://localhost:5173/showcase.html#renders)、[生成视频](http://localhost:5173/showcase.html#videos)。页面通过 HTTP 加载 JSON，请使用本地服务打开。

## 收录与更新

### AI 作品馆

作品馆由人工精选，优先推荐公开源码的优质作品。编辑 [public/showcase.json](public/showcase.json) 时，按成品的体验方式和制作过程分类。

| 栏目 | 数据字段 | 收录范围 |
| --- | --- | --- |
| 实时 3D | `works` | 浏览器实时绘制的场景、模型、互动游戏与动画 |
| 代码渲染 | `renders` | 大模型编写场景、建模或动效代码后渲染出的成片，例如 Blender 漫游与 Remotion 动画 |
| 生成视频 | `videos` | 视频模型直接生成的短片 |

游戏录屏和操作解说可以作为制作记录。只找到解说时，先查作者发布的最终作品。选稿标准、核验记录和点评示例见[策展规范](docs/curation.md)。

1. **核对作者和模型。** 以作者原帖、原仓库或官方作品页为准，按作者披露的名称记录模型。允许人工调试，提示词可选。
2. **保留原始出处和最终地址。** `sourceUrl` 指向作者发布作品的页面，`demoUrl` 直达具体作品的运行页，视频用 `videoUrl` 直达原片。合集和转帖只用于发现线索。同一仓库有多件作品时，分别记录每件作品的入口。
3. **核实学习资源。** `codeUrl` 指向该作品的源文件、项目目录或作者提供的源码包。仅提到已交付工程时，不标「有源码」。可用 `processUrl` 记录作者的制作过程，`previousUrl` 记录可供比较的早期版本，`promptUrl` 记录提示词出处。提供可复制的 `promptText` 时须核对原文并保留出处。
4. **按证据标记技术。** `technologies` 是可选的字符串数组，例如 `["Three.js", "WebGPU", "WebGL"]`。以对应版本的作者说明、实际执行的渲染代码或浏览器运行记录为准。仅打包依赖、作者在其他作品用过某工具、或画面看起来相似都不足以标记。检查实际依赖后再标记 `singleHtml`。
5. **验证实际体验。** 打开最终地址，确认模型能操作、动画能渲染、游戏能进入或视频能播放。根据授权与运行方式填写 `access`。两类短片均记录时长 `durationSeconds`，省略 `singleHtml`。

| `access` | 展示方式 | 收录要求 |
| --- | --- | --- |
| `external` | 仅原站体验 | 作者提供了可用的试玩页。未确认站内分发授权时使用此方式。 |
| `embedded` | 站内体验 | 核实授权，记录 `codeUrl`、`codeLicense` 和 `licenseUrl`。在 `public/showcase/<id>.json` 中保存 `html` 和 `license`，并在作品馆内实测。 |
| `stream` | 站内播放 | `videoUrl` 可由浏览器在本站直接播放。 |
| `x-post` | X 原帖播放 | `sourceUrl` 填作者的 X 单条原帖，`videoUrl` 保留从该帖核对的媒体地址，`cover` 填封面。只在打开详情后加载 X 官方原帖，播放清晰度由平台决定。 |

### Nano Banana 资源与案例

[更新脚本](scripts/update.mjs) 从 [GitHub 仓库](fetchers/github.mjs) 和 [文章网页](fetchers/article-extractor.mjs) 采集内容，提取提示词、效果和图片，更新 `public/data.json` 与 `public/cases.json`。运行 `npm run update` 不会刷新作品馆清单。

## 一键部署与托管

### GitHub Pages（推荐）

1. **Fork 本仓库** 到你的 GitHub 账号。
2. 进入仓库 **Settings** -> **Pages**，在 **Build and deployment** 下将 **Source** 设置为 **GitHub Actions**。
3. 如需启用相关搜索和大模型提取服务，按 [GitHub Secrets 配置说明](GITHUB_SECRETS_SETUP.md) 配置密钥。
4. 在 **Actions** 中选择 **Fetch and Deploy**，点击 **Run workflow** 手动运行。发布后可访问 `https://<你的用户名>.github.io/weijiaoge/`。

[发布工作流](.github/workflows/fetch.yml) 计划于每周日 02:00 UTC（北京时间周日 10:00）运行。向 `master` 推送匹配工作流路径的改动也会触发发布。工作流自动更新 Nano Banana 数据，并将仓库中的作品馆清单、资源和三个页面一起发布。

### Vercel 与 Netlify

使用本页顶部的 **Deploy with Vercel** 或 **Deploy to Netlify** 按钮，可以直接托管仓库中的静态页面。

## 开发与验证

| 操作 | npm | Makefile |
| --- | --- | --- |
| 安装开发和采集依赖 | `npm install` | `make install` |
| 启动开发服务 | `npm run dev` | `make dev` |
| 刷新 Nano Banana 资源与案例 | `npm run update` | `make update` |
| 预览已有内容 | `npm run preview` | `make preview` |

运行 `make help` 可查看其他命令。

### 作品馆检查

```sh
node scripts/test-showcase.mjs
```

[检查脚本](scripts/test-showcase.mjs) 会检查作品 ID 和最终地址是否重复、链接格式、部分已知中转地址、站内资源及导航入口。通过后会输出 `Showcase OK` 和作品数量。外链可用性、模型归属、授权范围及实际交互仍需人工核实。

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

