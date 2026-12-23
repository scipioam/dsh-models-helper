# M5 离线界面回归

在仓库根目录执行。脚本直接读取当前的 `lib/client.js`。改动源码后先完成一次 `pnpm run check`，再单独跑本测试。根项目无需添加依赖。

## 已有本地依赖时

需要根项目的 esbuild、可单独解析的 React 和 React DOM、Playwright Core 及本机 Chrome。复测使用 Node 24.22.1、React 和 React DOM 19.2.3、Playwright Core 1.58.2、Chrome 159。脚本只在新建的系统临时目录组装页面，结束后关闭浏览器并删除该目录。

```powershell
# 默认从 temp/m5-ui/node_modules 加载 React、React DOM 和 Playwright Core。
# 若依赖位于另一处，将 DMH_UI_DEPS 设为对应 node_modules 的父目录。
$env:DMH_UI_DEPS = (Resolve-Path -LiteralPath 'temp/m5-ui').Path
node test/m5-ui/run.mjs
```

若 Playwright Core 单独安装，可将 `NODE_PATH` 指向包含 `playwright-core` 的 `node_modules` 目录。使用自备 Chromium 时将 `DMH_CHROMIUM` 设为可执行文件路径。依赖缺失时脚本直接失败，不会联网安装。

## 断言

四组测试串行执行，各使用全新、离线的浏览器上下文。每组通过后输出 `PASS` 和模拟调用顺序。未捕获异常、控制台错误、非本地请求、缺失翻译或卸载后注册残留均导致失败。

1. **会话花费和更新**。同一个页头收到未就绪、空值、有效、带子会话、清空和恢复的投影。检查弹层明细及 Esc，再从更新中心同时应用字段更新、新增和移除。两轮的金额从「— / $99.00」变为「$12.00 / —」，撤销后恢复。会话总额随之更新并保留缺价标记。重查原先推荐的字段和手选模型都应可选且未勾选。
2. **供应商与添加**。两家模拟供应商的同名模型报价不同，缺价和免费分开。公开目录旁查不能添加。账户目录单加、批量选择后筛选隐藏一项、取消不写入、确认提交两项。
3. **兼容选模**。英文深色 390px。在设置中启用，未选择和已失效的会话均先直达原生列表，选定有效模型再打开菜单。保留原生项和团队项，测试 Esc、搜索、方向键及 Enter 选择、最近记录、关闭再开启和卸载。
4. **导航**。窄屏返回后搜索与焦点恢复。缺少 layout 时从原生卡片进入内联管理，确认不会递归挂载。

## 验证边界

`mock.js` 使用合成模型、价格、会话目录和内存 RPC。`mount.js` 根据 rc.4 的 `ui-session`、`ui-renderer` 和 `ModelSelect.show()` 模拟选择器与原生菜单分支。脚本用真实 React 渲染插件注册的组件，未加载 DSH、真实账户或 Host 插件。实际插槽是否处于 active 状态、真实目录与团队菜单互操作、重载及恢复须另在获授权的 DSH 实例验证。
