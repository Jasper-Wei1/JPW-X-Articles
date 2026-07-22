# JPW X Articles

本地优先的 Obsidian + Chrome 工具，用于把 Markdown 长文导入 X Articles。Obsidian 插件负责预览与生成结构化文章数据；Chrome 扩展负责在空白 X Articles 草稿中调用原生编辑器控件。

## 当前兼容性结论

2026-07-16 已在真实未发布 X Articles 草稿中完成 Markdown、基础 HTML、增强 HTML，以及 X 原生代码块 HTML 回粘测试：

- Markdown 会作为字面文本保留，标题和围栏代码不会被转换。
- 两种 HTML 会保留粗体、斜体、删除线和链接，但标题、列表、引用和代码块会被压成普通正文。
- X 自己生成的原生代码块 HTML 回粘后也会变成普通正文。
- 因此，单纯依靠 Obsidian 写入剪贴板无法满足“直接粘贴成 X 原生代码块”的要求。配套 Chrome 扩展改为调用 X 的原生标题、列表、引用和代码插入控件。

完整证据见 [`VALIDATION.md`](./VALIDATION.md)。扩展只操作当前页面公开 DOM 和编辑器控件，不使用 X 私有接口。

## 第一版范围

- 仅支持 macOS Obsidian 桌面端和浏览器版 x.com。
- 第一个一级标题作为 X Article 标题；没有一级标题时使用文件名。
- 有选区时转换选区，否则转换整篇笔记。
- 预览支持正文标题、粗体、斜体、删除线、链接、列表、引用、Markdown 表格和围栏代码块。
- “复制正文”使用真实 X 验收后选定的基础 HTML；X 会保留行内富文本，但代码块需要在 X 中通过“插入 > 代码”手动添加。
- “复制到扩展”把标题、正文 Markdown 和可导入图片写入带版本号的本地剪贴板协议；图片只在本机剪贴板与当前 Chrome 扩展之间传递。
- Chrome 扩展把标题、正文标题、列表、引用、图片、Markdown 表格和围栏代码块导入当前空白 X Articles 草稿。图片会按原文位置作为文件型剪贴板内容粘贴到 X 正文；支持 PNG、JPEG、GIF、WebP，单张最大 `8 MiB`、合计最大 `20 MiB`。表格会调用 X 的“插入 > 表格”原生流程，支持最大 `10 x 10` 的表格。X 会保留行列、文本和链接，但会移除单元格中的粗体等强调格式。
- 第一版的围栏代码统一导入为 X 原生 `Plain Text` 代码块：保留换行、缩进、符号和复制按钮，暂不保留 `bash` 等语言高亮。
- 图片在预览中显示，可单独复制；点击“复制到扩展”时会随文章导入。SVG、超出大小限制或无法读取的图片会在复制阶段明确报错。
- 脚注、公式和 Obsidian Callout 只提示风险，不承诺 X 格式转换。
- 不自动登录、创建草稿或发布文章；图片仅在用户点击“导入到当前草稿”后，通过 X 正文的原生媒体粘贴流程写入。已有内容的草稿会被拒绝。

## 安装 Obsidian 插件

把仓库直接克隆到你的 Obsidian Vault 插件目录：

```bash
git clone git@github.com:Jasper-Wei1/JPW-X-Articles.git \
  '<Vault 路径>/.obsidian/plugins/x-articles-preview'
cd '<Vault 路径>/.obsidian/plugins/x-articles-preview'
npm install
npm run build
```

然后在 Obsidian 的“第三方插件”中启用 `X Articles Preview`。仓库已包含构建好的 `main.js` 和 `chrome-extension/dist/`，不修改源码时也可以直接加载。

## 本地构建

```bash
git clone git@github.com:Jasper-Wei1/JPW-X-Articles.git
cd JPW-X-Articles
npm install
npm run check
```

`npm run check` 会依次检查插件与扩展的 TypeScript、运行 Vitest 测试，并生成两个生产构建。Obsidian 运行文件是插件根目录下的 `main.js`；Chrome 扩展脚本位于 `chrome-extension/dist/`。

## 启用与使用

1. 重新加载 Obsidian，使它发现本地插件目录。
2. 在第三方插件设置中启用 `X Articles Preview`。
3. 打开一篇 Markdown 笔记。
4. 通过左侧功能区图标或命令面板打开 `X Articles Preview`。
5. 在右侧面板检查格式，然后点击“复制到扩展”。
6. 打开一个空白 X Articles 草稿，再点击 Chrome 工具栏中的 `X Articles Importer`。
7. 确认扩展显示正确标题和内容块数量后，点击“导入到当前草稿”。
8. 图片会按原文位置自动插入正文；导入完成后检查图片顺序和自动保存结果。

## 加载 Chrome 扩展

1. 打开 `chrome://extensions`。
2. 开启开发者模式。
3. 点击“加载已解压的扩展程序”。
4. 选择本插件下的 `chrome-extension/` 目录。
5. 修改扩展代码并重新构建后，在扩展管理页点击重新加载，再刷新 X 草稿页。

首次端到端验收必须使用单独的未发布合成草稿。不要在已有真实内容的草稿上测试。

## X 代码块验收

X 已发布文章中的原生代码块会显示代码框和复制按钮。公开资料表明，X 内部使用 `atomic block + Mutable MARKDOWN entity` 保存代码块，但 X 没有公开剪贴板转换协议。

插件内置一段不含真实文章数据的合成验收样例，并保留四种命令面板测试模式：

- `兼容性测试：复制验收样例（仅 Markdown）`
- `兼容性测试：复制验收样例（基础 HTML）`
- `兼容性测试：复制验收样例（增强 HTML）`
- `兼容性测试：复制验收样例（Chrome 扩展）`

真实扩展验收必须在未发布的 X Articles 草稿中测试。导入后等待自动保存并重新打开草稿，检查标题、列表、引用和代码块是否保留；围栏块必须成为带复制按钮的 X 原生 `Plain Text` 代码块。自动化测试或 Obsidian 内的深色预览不能替代这项验收。

本地运行时证据和 X 草稿 A/B/C 判定表记录在 [`VALIDATION.md`](./VALIDATION.md)。

真实验收已经确认三种剪贴板模式都无法生成 X 原生代码块，因此新增配套 Chrome 扩展。Chrome 扩展已在真实未发布 X 草稿中完成端到端验收：标题、行内富文本、两类列表、引用、两级正文标题和两个原生 `Plain Text` 代码块在自动保存后重新打开仍保持正确，且没有重复段落。
