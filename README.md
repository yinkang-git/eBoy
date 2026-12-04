# eBoy（电击小子）

> 项目中文名：**电击小子**

**电击小子 · 像素大作战** —— 一款零依赖的单页 Canvas 电击射击生存小游戏。电击小子会**自动奔跑**，你只需控制方向：转向、放电、冲刺，扛过一波波怪物，每 5 波迎战机械 Boss。

🎮 **在线试玩**：<https://yinkang-git.github.io/eBoy/>

[![CI](https://github.com/yinkang-git/eBoy/actions/workflows/ci.yml/badge.svg)](https://github.com/yinkang-git/eBoy/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/yinkang-git/eBoy/actions/workflows/pages.yml/badge.svg)](https://github.com/yinkang-git/eBoy/actions/workflows/pages.yml)

## 玩法

- 小子**自动向前奔跑**，方向键 / 摇杆 / 点击战场只负责改变朝向。
- 生命 **5 点**，电能 **100 点**；放电消耗电能，电能会缓慢自动回复。
- 击杀怪物获得分数，拾取 **电能电池** 回复电能，少量掉落 **生命**。
- 每波怪物清空后进入下一波，**每 5 波**出现机械 Boss（会发射弹幕）。
- 最高分保存在浏览器 `localStorage`，断网也能玩。

## 操作

| 操作 | 键盘 | 触屏 |
| --- | --- | --- |
| 转向（小子持续自动奔跑） | `WASD` / 方向键 | 左下**虚拟摇杆**，按住拖动 |
| 快速转向 | 点击 / 轻触战场任意位置 | 点击 / 轻触 / 拖动战场 |
| 放电（长按连发） | `空格` / `J` | 「放电」按钮 |
| 闪电冲刺（短暂无敌，冷却 2.5s） | `Shift` / `K` | 「冲刺」按钮 |
| 暂停 / 继续 | `P` / 顶部 ⏸ | 顶部 ⏸ |
| 静音开关 | `M` / 顶部 🔊 | 顶部 🔊 |
| 全屏 | 顶部 ⛶ | 顶部 ⛶（支持的浏览器） |
| 开始游戏 | `Enter` / 「开始游戏」 | 「开始游戏」 |

## 移动端适配

- **虚拟摇杆**：360° 拖动转向，带死区与方向高亮，比四方向键更跟手。
- **点击/拖动转向**：直接点战场即转向该点，适合单手操作。
- **横屏提示**：竖屏进入时提示旋转（可手动跳过），转回横屏自动恢复。
- **安全区适配**：`viewport-fit=cover` + `env(safe-area-inset-*)`，避开刘海与手势条。
- **触屏优化**：加大按钮（≥56px）、禁用双击缩放/长按菜单、防止橡皮筋滚动。
- **全屏与触感**：支持 Fullscreen API；受击/冲刺时调用 `navigator.vibrate`（支持的设备）。
- **切后台自动暂停**：`visibilitychange` 时暂停，回来不会“瞬移”。

## 技术栈

- 原生 **HTML + CSS + JavaScript**，无框架、无依赖、无构建步骤
- **Canvas 2D** 渲染，固定 60Hz 逻辑步长（与渲染帧率解耦）
- **WebAudio** 实时合成 8-bit 风格音效
- **localStorage** 保存最高分与静音偏好
- **GitHub Actions**：CI 静态检查 + Pages 自动发布 + 线上冒烟测试

## 本地运行

直接双击打开 `index.html` 即可。若需通过 HTTP 访问（例如手机同局域网调试）：

```bash
# 任选一种你已有的静态服务器
python -m http.server 8080
# 然后访问 http://localhost:8080/
```

## 项目结构

```
eBoy/
├── index.html              # 页面骨架、UI 覆盖层、横屏提示
├── src/
│   ├── game.js             # 游戏逻辑、渲染、音效、输入与摇杆
│   ├── style.css           # 响应式样式、安全区、触屏控件
│   └── favicon.svg         # 站点图标
├── scripts/
│   └── check.mjs           # 零依赖静态检查（DOM 契约 / 资源 / 重复 id）
├── .github/workflows/
│   ├── ci.yml              # 推送 / PR 时跑静态检查
│   └── pages.yml           # 构建产物 → 部署 Pages → 线上冒烟测试
├── LICENSE
└── README.md
```

## 开发说明

- 所有数值（速度、伤害、掉落率、波次节奏等）集中在 `src/game.js` 顶部的 `CFG` 对象里，调参无需改动逻辑。
- 主循环采用累加器 + 固定步长 `1/60`，单帧 `dt` 上限 0.25s，切后台回来不会“瞬移”。
- 渲染分辨率固定 960×540，通过 CSS 等比缩放并开启 `image-rendering: pixelated`，保持像素风。
- 本地自检：

```bash
node --check src/game.js
node scripts/check.mjs
```

## CI/CD

| 流水线 | 触发 | 内容 |
| --- | --- | --- |
| **CI** | push / PR | `node --check` 语法检查、DOM 契约与资源存在性检查 |
| **Deploy** | push `main`（忽略纯文档改动） | 复用检查 → 组装 `_site` → 上传 Pages 产物 → 部署 → 线上 200/资源/标题冒烟测试 |

发布使用 GitHub Pages 官方 Actions（`configure-pages` / `upload-pages-artifact` / `deploy-pages`），产物与仓库内容分离，避免把 `.git`、脚本等无关文件发布出去。

## 参与贡献

欢迎提交 Issue 与 Pull Request。提交前请确保 `node scripts/check.mjs` 通过、浏览器控制台无报错，并说明改动目的。

## 许可证

[MIT](LICENSE) © 2026 yinkang

## 致谢

初版由 AI 辅助生成，后续在此仓库持续迭代。
