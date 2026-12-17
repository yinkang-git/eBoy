# eBoy

电击小子

## 本地测试

需要 Node.js 22+（测试使用 Node 内置的 `node:test`，无需安装依赖）：

```bash
node --test
```

## PR 检查（PR Gate）

- 面向 `main` 的 PR 会触发薄入口工作流 `.github/workflows/pr.yml`。
- 入口只负责调用可复用工作流 `.github/workflows/pr-gate.yml`（`workflow_call`），其中运行 `node --test`。
- 查看方式：在 PR 页面底部的「Checks」区域查看检查状态，点击「Details」进入 Actions 运行日志。

<!-- HookHub Review Webhook 端到端验收：临时标记，不合并。 -->
