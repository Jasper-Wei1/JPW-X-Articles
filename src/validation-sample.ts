export const VALIDATION_SAMPLE_TITLE = "X Articles Preview 验收测试";

export const VALIDATION_SAMPLE_MARKDOWN = `# ${VALIDATION_SAMPLE_TITLE}

这是一段用于验证 Obsidian 到 X Articles 排版兼容性的合成内容，不包含真实文章数据。

## 富文本格式

这里包含 **粗体**、*斜体*、~~删除线~~ 和 [X Articles 帮助页](https://help.x.com/en/using-x/articles)。

- 无序列表第一项
- 无序列表第二项

1. 有序列表第一项
2. 有序列表第二项

> 这是一段用于验证缩进或引用效果的文字。

| 工具 | 用途 | 状态 |
| --- | --- | --- |
| Obsidian | 编辑 **Markdown** | 本地 |
| X Articles | [发布长文](https://x.com/compose/articles) | 在线 |

### 次级标题

图片将在正文中保留手动插入位置：

【插入图片：验收示例.png】

## 原生代码块

下面是 text 代码块：

\`\`\`text
Codex -> Settings -> Appearance -> Pets
  indent: <keep> & verify

final line
\`\`\`

下面是 bash 代码块：

\`\`\`bash
npx petdex install pixel-coder
echo "ready && safe"
\`\`\`
`;
