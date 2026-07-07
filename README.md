# PhD 套磁工作台 / PhD Outreach Workbench

一个**单文件、零依赖、可离线**的 PhD 套磁（cold-email outreach）管理工作台。把你的导师名单 CSV 变成一个可筛选、可打分、可跟踪发信进度的本地网页。

A single-file, zero-dependency, offline-capable workbench for managing PhD cold-email outreach. Turns your advisor-list CSVs into a local web app with faceted filtering, star ratings, and per-PI outreach status tracking.

![built with](https://img.shields.io/badge/deps-none%20(stdlib%20only)-brightgreen)

## 功能 / Features

- **列表审阅流** — 一行一卡（导师/学校/方向/钩子摘要），右侧大审阅面板，键盘流：`j/k` 上下个、`1-5` 打星、`h` 隐藏并跳下一个、`Esc` 关闭
- **套磁 CRM** — 每个 PI 可标状态（候选/待发/已发/已回/婉拒/职位不开放/不发）+ 发送日期 + 备注，全部可作为筛选 facet；导出 CSV 附带这些列
- **学校一键屏蔽** — 不喜欢的学校点 🚫 直接从所有名单隐藏（按标准校名匹配，同校的院系变体一网打尽）；🚫 开关可复查恢复
- **单卡隐藏** — 不想再看到的 PI 点 ✕ 隐藏
- **三层持久化** — 所有个人编辑（星标/状态/备注/屏蔽）存 `data/tracking.json`：浏览器 localStorage 即时生效 → 本地小服务自动落盘 → 重建时嵌入文件，跨浏览器/跨机器不丢
- **📥 一键导入 CSV** — 工具栏按钮选文件即可：经本地服务打开时自动存入 `data/`、自动重建、自动刷新（持久）；file:// 打开则为本次会话临时导入
- **表格模式** — 精选默认列 + 列选择器；全文搜索；facet 侧栏；一键复制筛选结果邮箱（贴 BCC）；翻译模式

## 快速开始 / Quick start

```bash
# 1. 把你的 CSV 放进 data/（自带示例数据可先玩）
#    Put your CSVs in data/ (sample data included)

# 2. 构建单文件 viewer
python3 scripts/build_viewer.py

# 3a. 双击 phd_viewer.html —— 离线可用，编辑存浏览器 localStorage
# 3b. 或者（推荐）跑本地服务，编辑自动落盘到 data/tracking.json：
python3 scripts/serve_viewer.py     # → http://localhost:8017
```

只需要 Python 3 标准库。No pip install, no node_modules, no build chain.

## 数据格式 / Data format

`data/` 下的每个 `*.csv` 都会成为一个数据集 tab。约定的特殊列（都是可选的，缺了功能自动降级）：

| 列 | 用途 |
|---|---|
| `advisor`, `institution` | 身份键（个人编辑跨数据集互通靠它） |
| `favStars`, `matchScore` | 1-5 星（favStars 纯手动；matchScore 可预填可覆盖） |
| `email`, `labUrl` | 邮箱（mailto + 复制）、实验室主页链接 |
| `tier` (`reach/match/safety`) | 彩色梯度标签 |
| `hook` / `why_hook`, `recentPaper` / `recent_signal` | 卡片摘要 + 审阅面板"匹配理由" |

`data/schools.csv`（可选）：`institution,canonicalName,...` — 学校级参考表；`canonicalName` 让"屏蔽学校"能覆盖同校的多个原始字符串变体。

个性化配置（tab 中文名、tab 顺序、默认地区筛选、列的中文显示名）都在 `scripts/viewer_template.html` 顶部的 `DS_LABEL` / `TAB_ORDER` / `FOCUS_REGIONS` / `LABEL` 常量里。

## 测试 / Tests

```bash
npm i puppeteer-core   # 唯一的测试依赖（需要本机 Chrome）
node scripts/viewer_e2e.js    # 54 条端到端断言（针对自带示例数据）
node scripts/viewer_shots.js  # 三张截图
```

## 结构 / Layout

```
phd_viewer.html            # 生成产物：单文件 app（数据全嵌入，可直接分发）
data/*.csv                 # 你的名单（示例：sample_advisors.csv + schools.csv）
data/tracking.json         # 你的个人编辑（星标/状态/备注/屏蔽），唯一真源
scripts/viewer_template.html  # UI 源码（改界面改这里，然后重跑 build）
scripts/build_viewer.py    # 模板 + CSV + tracking.json → phd_viewer.html
scripts/serve_viewer.py    # 本地服务：GET/POST /api/tracking 自动落盘
scripts/viewer_e2e.js      # puppeteer 端到端测试
```

## License

MIT
