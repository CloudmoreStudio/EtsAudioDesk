# E听说 · 原文音频助手

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

> 只留题目类型的英语原文，按「试卷名 + 题目类型」命名下载。  
> v1.2.0 新增：讯飞英语智慧教学平台「模拟考试分析报告 → 试卷讲解」页面（`/analysis/#/exam/reportDetail`）适配，修复该页面弹窗显示“未在支持页面”、一条录音都不出现的问题。  
> v1.1.0 修复：17 条误报 → 每个题型只留一条主录音；不再显示题号；修复下载文件被网站命名为 `content (n).mp3`；新增讯飞英语智慧教学平台试卷预览适配。

![扩展主界面](tests/screenshots/popup-main.png)

## v1.2.0 新增：分析报告「试卷讲解」页

- 支持 `https://jkpt.koukao.cn/analysis/#/exam/reportDetail?taskId=...`。
- 该页不使用预览页的 `.group-audio` 类，而是由 `ListenContentAndAudio` 包裹的标准 `.audio-bar-wrap` 播放器，放在 `.group-content-container` 中；新版按这个真实 DOM 结构识别。
- 题型名取自 `.group-title .section-name`，自动去掉「第一节 / 第二节 / 一、」等序号与括号里的分值；没有分组标题时回退到 `.section-title`。
- 排除题内 `questionAudio`（`.question-title-box` 内）、`promptAudio`、学生作答（`.student-wrap`）、`parse-wrap` / 答案区，以及「询问信息 / 标题」分组。
- 弹窗页面判断、host 权限与 content script 匹配范围都加入 `/analysis/*`。
- 此外修复了连续快速切换设置时保存顺序可能互相覆盖的问题。

## v1.1.0 改了什么

- **只保留 6 类英语原文**：每个题目类型只取第一条主录音（通常就是 `item.info.audio` / `group.audio` / `.group-audio`）。
- **列表只显示题目类型**：不再显示「第 N 题」「第 N 小题」「第 N 句」。例如只显示 `模仿朗读`、`听选信息1`、`听选信息2`、`听选信息3`、`回答问题`、`短文复述`。
- **排除标题类与题干类语音**：`询问信息` 及 `询问信息标题`、答案区里的 `askaudio` / `questionAudio` / `promptAudio`、复述题按句切片的 `data-fenju`、合并的全文音频、学生作答录音和未知语音都不再进入清单。
- **文件名不再带题号**：默认 `试卷名_题目类型_原文.mp3`，例如  
  `2026年九年级英语听说模拟卷_模仿朗读_原文.wav`、`..._听选信息1_原文.wav`。
- **修复「显示 17 条却得到 7 个 content(n) 文件」的命名问题**：通过 `chrome.downloads.onDeterminingFilename` 覆盖服务器 `Content-Disposition: attachment; filename="content.mp3"` 对文件名的覆盖，下载落盘必定使用扩展生成的名称。批量下载结束会提示真实保存文件夹。
- **新增讯飞英语智慧教学平台**：支持 `https://jkpt.koukao.cn/its/` 的试卷预览 / 试卷详情页面，读取 `.group-audio` 的 Vue `AudioBar` URL 与 `.section-name` 题型名。
- **保留试卷归档 / 自定义试卷名 / 三种命名格式**。默认保存到 `下载/E听说原文/试卷名/`。

界面一览：

| 主界面（无题号） | 下载完成 + 保存路径提示 | 下载设置 |
| --- | --- | --- |
| ![主界面](tests/screenshots/popup-main.png) | ![下载完成](tests/screenshots/popup-complete.png) | ![下载设置](tests/screenshots/popup-settings.png) |

| 页面播放提示 | 课堂讲评（只留主录音） | 讯飞英语智慧教学平台 |
| --- | --- | --- |
| ![页内提示](tests/screenshots/page-toast.png) | ![课堂讲评](tests/screenshots/popup-classroom.png) | ![jkpt](tests/screenshots/popup-jkpt.png) |

![分析报告试卷讲解页](tests/screenshots/popup-report.png)

完整图文说明在扩展内置帮助页（弹窗右上角「?」），也可查看源码里的 [帮助页](extension/help.html)。

## 安装 / 更新

**环境**：Chrome / Edge 等 Chromium 内核浏览器，内核版本 114 及以上；不支持 Firefox。

1. 下载并解压 [EtsAudioDesk-v1.2.0.zip](https://github.com/CloudmoreStudio/EtsAudioDesk/releases/download/v1.2.0/EtsAudioDesk-v1.2.0.zip) 到一个普通文件夹（也可在 [Releases](https://github.com/CloudmoreStudio/EtsAudioDesk/releases/latest) 查看最新版本）。
2. 打开 `chrome://extensions`（Edge 用 `edge://extensions`）。
3. 打开右上角「开发者模式」。**如果之前装过旧版，请先移除旧版或停用旧版**，避免浏览器仍加载旧规则。
4. 点击「加载已解压的扩展程序」，选择**包含 `manifest.json` 的那一层文件夹**。
5. 推荐把扩展固定到工具栏。

> 请确认扩展管理页显示的版本号是 **1.2.0**。旧版安装目录里如果还留着旧的「EtsAudioDesk」子文件夹，不要加载那个子文件夹。

## 使用步骤

1. 正常登录 [E 听说教师端](https://teacher.ets100.com/) 或 [讯飞英语智慧教学平台](https://jkpt.koukao.cn/its/)。
2. 进入一套试卷的「试题预览」「课堂讲评」、试卷预览 / 试卷详情页面，或「模拟考试分析报告 → 试卷讲解」页面。
3. 等待 1–2 秒。插件会自动列出各题目类型的英语原文；**不再需要展开「查看参考答案」**。
4. 点击某个题型的播放键：右上角提示 `已识别 原文 · 模仿朗读`，可直接「下载此条」。
5. 点击工具栏扩展图标：可改试卷名、单条或批量下载；批量完成后底部提示 `已保存 6 条到「下载/E听说原文/试卷名」`。

若列表为空，确认原因依次是：当前不在受支持的试卷预览页；试卷仍在加载；或者页面结构与规则不同。可点刷新按钮或刷新网页；还不行请反馈（不要发账号密码）。

## 文件命名

| 格式 | 规则 | 示例 |
| --- | --- | --- |
| 标准命名（默认） | 试卷名_题目类型_原文 | `2026年九年级英语听说模拟卷_模仿朗读_原文.wav` |
| 精简命名 | 试卷名_题目类型 | `2026年九年级英语听说模拟卷_模仿朗读.wav` |
| 题型优先 | 题目类型_原文_试卷名 | `模仿朗读_原文_2026年九年级英语听说模拟卷.wav` |

其他规则：

- 题目类型取自 E 听说页面的 `data-group_name` / `.part-name`，课堂讲评的 `itemInfo.itemName`，jkpt 预览页的 `.section-name`，或 jkpt 分析报告页的 `.group-title .section-name`。
- **不包含题号、小题号、分句号**。旧状态里的题号也不会进入新文件名。
- 同一题目类型出现多个触发点时只取页面顺序中的第一条（主录音）；同 URL 仍然去重。
- 默认归档到 `下载/E听说原文/试卷名/`；可在设置关闭「按试卷归档」。
- 自动清理 Windows 非法字符与保留名；过长时优先缩短试卷名，保留题目类型与「原文」。
- 扩展名从 URL 取真实音频后缀（mp3 / wav / m4a / aac / ogg / flac / opus）；不转码。

### 为什么之前下载成 content (1).mp3？

真实 E 听说的音频 URL 常以 `content.mp3` 结尾，HTTP 响应也带 `Content-Disposition: attachment; filename="content"`。仅把 `filename` 传给 `chrome.downloads.download` 可能被服务器建议名覆盖。v1.1.0 注册了 `chrome.downloads.onDeterminingFilename` 监听器，在浏览器决定文件名的最后一步强制 `suggest({ filename: 我们的路径, conflictAction: 'uniquify' })`，因此无论响应头怎么写，都会落盘为 `试卷名_题目类型_原文`。自动化测试用带 Content-Disposition 的测试服务器验证了这一点。

> 如果下载后仍是 `content (n).mp3`，请先确认加载的是 v1.2.0（旧版目录或未刷新扩展不会生效），并在下载前刷新一次网页。

## 保留 / 排除边界

| 类别 | 页面 / 数据特征 | 处理 |
| --- | --- | --- |
| **保留：题型主录音** | E 听说预览页题块主音频（通常 `item.info.audio`，如 `.original-text` 后的主音频、`.read-play` 主音频、模仿朗读正文音频）；课堂讲评只取 `main.group[0].audio`；jkpt 预览只取 `.audio-bar-wrap.group-audio` 的 Vue URL；jkpt 分析报告只取 `.group-content-container` 中 `ListenContentAndAudio` 包裹的主录音 | 每个题型保留一条，命名 `试卷名_题目类型_原文` |
| 排除：标题 / 指令语音 | 名称含「询问信息」「标题」的题块；`.part-title` / `.part-model` / `.question-title` 里的语音；无英文原文语境的中文指令 | 不入库 |
| 排除：题干 / 提问语音 | `.ans-que-box`、`.que-ans` 内的 `askaudio` / `questionAudio` / `promptAudio`；复述分句 `[data-fenju]` | 不入库，只计入忽略数量 |
| 排除：参考答案语音 | `data-answer_audio="1"`、`std.audio`、`modelAudio`、`feedback.answer` 等答案区 / 反馈区音频 | 不入库 |
| 排除：合并全文 | `.fullaudioDownload`、`[data-fullaudio]`、`set_full_audio_url`、jkpt 的 `.group-audioW` / `.group-audio-w` | 不入库；网站原本的全文按钮不再被接管 |
| 排除：学生作答 | `[data-stu-id]`、`[data-stu-name]`、`.horn-record`、`.horn-one-stu`、`.stu-ans-*`、`.audio-list`、`.student-repeat-report`；课堂数据里的 `feedback` / `student*` / `user*` 分支 | 绝不入库，只显示排除数量 |

E 听说页不再扫描答案音频，所以凭证弹窗里的「答案」分类与全文音频分类也被移除；只保留「原文列表」。

## 讯飞英语智慧教学平台（jkpt.koukao.cn）适配说明

**入口**：

- 试卷预览 / 详情：`https://jkpt.koukao.cn/its/`
- 模拟考试分析报告 → 试卷讲解：`https://jkpt.koukao.cn/analysis/#/exam/reportDetail?taskId=...&sourcePlanType=3`

门户首页本身没有原文音频。

通过公开前端脚本调研得到的技术事实：

- 平台为 Vue 2 + Vuex 的 hash 路由 SPA（如 `#/exam/preview?paperId=...&paperSign=...`），登录态由 `/passport/` 提供，预览接口为 `/jk/res/res/paper/v2/preview` 等。
- 试卷预览使用 `Preview` → `SectionContainer` → `.section-wrap` / `.section-title .section-name` → `.item-wrap` → `.group-wrap` → `AudioBar`（组件名 `AudioBar`，根元素类 `.audio-bar-wrap`，静态类 `group-audio`）结构。
- `AudioBar` 的 URL 来自 `url` prop（由 `getUrl(s.audio.value)` 得到），播放使用 Howler，默认 `html5:false`（Web Audio），因此不能只靠监听 `<audio>` 的 play 事件。`content/jkpt-bridge.js` 在 MAIN world 读取每个音频播放器元素的 Vue 实例 `url`，并监听 `.play-btn` 的真实点击来触发识别提示。
- 只采集 `.group-audio`（含 `.group-audio-w` 变体，但按题型去重只取第一条）；忽略 `.group-audioW`、题内 `.audio-bar`、`.group-prompt` 里的标题 / 提问语音。名称含「询问信息 / 标题」的题型跳过。
- `paperName` 从地址栏 `paperName` 参数或 `.paper-title` 读取；`pageKey` 使用 hash 路由的 `paperId` / `paperSign` 等，不保存 token。
- **分析报告页**：`PaperExplanation → SectionContainer → .section-container/.section-item`，主录音为 `ListenContentAndAudio` 组件内的 `.audio-bar-wrap`，DOM 上位于 `.group-content-container > div > .audio-bar-wrap`。它没有 `.group-audio` 类，所以 v1.1.0 识别不到。v1.2.0 通过父组件 props（`ListenContentAndAudio` 的 `url/content/defaultShowContent`）和 DOM 层级双重确认主录音；题型名从 `.group-title .section-name` 读取并清理序号，排除 `.question-wrap`、`.student-wrap`、`.parse-wrap`、直接挂载的提示音和询问信息。
- 报告页标题从 `.exam-report-header .report-title` 读取；`pageKey` 用 hash 中的 `taskId` 区分报告。

**验证边界（重要）**：

- 门户需要登录，且未提供账号；本机无法打开真实登录后的页面，因此 jkpt 适配是**基于公开脚本和实际 DOM 结构调研的静态验证**，并用复刻 `/its` 预览页与 `/analysis` 报告页组件的夹具完成了自动化验证。
- 用户已在真实 jkpt 页面确认 v1.1 的提示「未在受支持页面」；v1.2 针对其 `/analysis/#/exam/reportDetail` 页面补充匹配与识别，仍需用户刷新新版后实测确认。
- 若真实页面结构或试卷模板不同，可能需要调整。请进入实际页面，将弹窗截图和页面类型发给开发者（不要提供账号密码或带 token 的链接）。
- 平台首页、组卷编辑页、音频合成工具等页面不是原文音频页面，不在本适配范围内。

## 权限与隐私

| 权限 | 用途 |
| --- | --- |
| `downloads` | 调用浏览器下载管理器并用 `onDeterminingFilename` 强制命名 |
| `storage` | `storage.session` 保存当前标签页的识别清单与下载状态；`storage.local` 保存命名 / 归档设置 |
| `https://teacher.ets100.com/*` | 在 E 听说教师端页面识别题型主录音 |
| `https://jkpt.koukao.cn/its/*` | 在讯飞英语智慧教学平台试卷预览页读取 `.group-audio` URL 与题型名 |
| `https://jkpt.koukao.cn/analysis/*` | 在模拟考试分析报告「试卷讲解」页读取主录音 URL 与题型名 |

没有 `webRequest`、Cookie、历史记录、剪贴板、全部网站访问等权限；不读取账号密码输入框；不向任何服务器上传内容。状态只保存在本次浏览器会话，关闭标签页 / 浏览器即清理。

## 自动化验证

无运行时 npm 依赖；Node 22+ 即可运行单元测试。

```powershell
# 13 项命名、路径安全、旧题号清理与清单静态测试
npm test

# 真实 Chromium + 扩展端到端测试
npm run test:e2e

# 生成安装包与源码包
npm run package
```

端到端测试使用原始 CDP 驱动测试 Chromium（不使用会接管 `chrome.downloads` 文件名的下载拦截库），用本地 HTTPS 服务器复刻真实结构：

- 预览页夹具：6 个题型主录音 + 1 个被排除的询问信息标题 + 每类若干题干 / 答案 / 分句 / 全文触发点 + 3 条学生录音。验证初始捕获**恰好 6 条**、顺序正确、无题号显示与文件名。
- 测试服务器为音频响应设置 `Content-Disposition: attachment; filename="content (server-name).mp3"`，验证落盘文件仍被强制命名为 `试卷名_题型_原文.wav`。
- 真实点击「模仿朗读」→ 页内提示 `原文 · 模仿朗读` → 拦截网站原下载按钮 → 比对下载记录与磁盘文件大小。
- 批量下载 6 条（真实落盘、归档目录包含修改后的试卷名、通知显示保存路径）。
- 课堂讲评夹具：只保留 `group.audio`；`questionAudio` / `modelAudio` / `feedback.answer` 均只计入忽略；弹窗同步 1 条并命名正确。
- jkpt `/its` 夹具：6 个 `.section-wrap` 的 `.group-audio` + `.group-audioW` / `.audio-bar` / 重复题型 / 询问信息标题等干扰项，验证 Vue `__vue__.url` 读取、题型去重、点击提示与弹窗命名。
- jkpt `/analysis` 夹具：复刻 `ExamReportDetail → PaperExplanation → SectionContainer → GroupContainer → ListenContentAndAudio → AudioBar` 的 DOM 结构，6 个题型主录音 + `.question-wrap` 提问音频 + 提示音 + `.student-wrap` 学生录音 + 询问信息分组；验证只识别 6 条主录音、题型标签清理、点击提示与文件名。

测试用 Chromium 通过 `ETSD_TEST_CHROME` 指向可执行文件（Chrome for Testing 161 / Chromium 可执行文件即可，不随包分发）。截图见 [tests/screenshots](tests/screenshots)。

> **真实账号页面未实测**：没有 E 听说 / jkpt 账号，无法登录真实页面；识别规则来自对教师端与 jkpt 公开前端脚本（`preview.html`、`mark-con.html`、`ets-teacher-classroom`、`jkpt` 的 `exam/preview` / `resPreviewPaperDetail` / `analysis` 的 `PaperExplanation` / `SectionContainer` / `GroupContainer` 等 chunk）的静态分析，并用等价夹具完成回归。若真实页面有细微结构差异，请反馈截图与页面类型，不需要账号密码。

## 已知边界

- 站点改版或不同试卷模板可能改变 DOM / 字段；目前按「每题型第一条主录音」处理。
- 音频 URL 可能有时效性或依赖当前登录态；遇到 403 / 401 / 下载中断，请刷新试卷页、确认音频能播放后重试。扩展不绕过平台权限或 DRM。
- 极少数页面不提供题型名称，文件名会退化为 `试卷名_原文`；可在弹窗里手动改试卷名。
- 不提供转码；下载的是页面引用的原始音频。
- jkpt 覆盖 `/its` 试卷预览 / 详情与 `/analysis` 试卷讲解页；不覆盖门户首页、组卷编辑、音频合成、其它分析标签页。真实登录后的 `/analysis` 页面待用户实测确认。

## 目录结构

```text
EtsAudioDesk/
├─ extension/                  # 可直接「加载已解压的扩展程序」
│  ├─ manifest.json            # v1.2.0；E听说 + jkpt/its + jkpt/analysis
│  ├─ background.js            # 下载命名覆盖、设置、状态、徽标
│  ├─ content/{page-bridge,extract,content,jkpt-bridge}.js
│  ├─ popup/{popup.html,popup.css,popup.js}
│  ├─ shared/naming.js
│  ├─ icons/
│  ├─ help.html / help.css
│  └─ 使用说明.txt
├─ scripts/{generate-icons.py,package.mjs}
├─ tests/{unit.test.mjs,e2e.mjs,cdp.mjs,fixtures/,screenshots/}
├─ dist/                       # 打包产物
├─ README.md
└─ package.json
```

## 免责声明

本工具是本地效率工具，与讯飞 E 听说 / 讯飞英语智慧教学平台官方无关。请仅用于你有权访问的教学资源，并遵守学校与平台的使用规定。网站更新后可能需要调整识别规则。

## 开源许可

本项目采用 [MIT License](LICENSE) 开源，Copyright (c) 2026 CloudmoreStudio。

欢迎提交 Issue 或 Pull Request。提交问题前请运行 `npm test`；反馈识别问题时请附弹窗截图并说明页面类型，**不要公开账号密码、Cookie、带 token 的链接或真实学生信息**。
