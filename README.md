# tab-search

在 Chrome 中搜索书签。搜索支持标题、拼音全拼和首字母，标题完全匹配的结果会优先显示。

## 安装

1. 下载或克隆此仓库，在仓库目录执行 `npm ci --omit=dev`。
2. 在 Chrome 打开 `chrome://extensions`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的仓库目录。

## 使用

- 点击扩展图标，或按 `Alt+Shift+H` 打开弹窗。用方向键选择结果，按回车打开。
- 在地址栏输入 `*` 后按空格，也可以搜索书签。
- 右键点击扩展图标，选择「选项」，可以切换主题、设置弹窗字号、关闭拼音搜索或屏蔽书签文件夹。
- 「网址搜索」默认关闭。开启后可以选择仅检索域名，或同时检索域名、路径、查询参数和片段。

## 测试

```sh
npm ci
npx playwright install chromium
npm test
```

可以设置 `TAB_SEARCH_CHROMIUM`，指定已有的 Chromium 可执行文件。
