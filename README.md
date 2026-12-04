# eBoy（电击小子）

> 项目中文名：**电击小子**

**电击小子 · 像素大作战** —— 一款零依赖的单页 Canvas 电击射击生存小游戏。操控电击小子，在电能城里放电、冲刺、捡电池，扛过一波又一波怪物，每 5 波迎战机械 Boss。

🎮 **在线试玩**：<https://yinkang-git.github.io/eBoy/>

[![Deploy to GitHub Pages](https://github.com/yinkang-git/eBoy/actions/workflows/pages.yml/badge.svg)](https://github.com/yinkang-git/eBoy/actions/workflows/pages.yml)

## 玩法

- 生命 **5 点**，电能 **100 点**；放电消耗电能，电能会缓慢自动回复。
- 击杀怪物获得分数，拾取 **电能电池** 回复电能，少量掉落 **生命**。
- 每波怪物清空后进入下一波，**每 5 波**出现机械 Boss（会发射弹幕）。
- 最高分保存在浏览器 `localStorage`，断网也能玩。

## 操作

| 操作 | 键盘 | 触屏 |
| --- | --- | --- |
| 移动 | `WASD` / 方向键 | 屏幕左下虚拟方向键 |
| 放电（长按连发） | `空格` / `J` | 「放电」按钮 |
| 闪电冲刺（短暂无敌，冷却 2.5s） | `Shift` / `K` | 「冲刺」按钮 |
| 暂停 / 继续 | `P` / 画面顶部 ⏸ | 画面顶部 ⏸ |
| 静音开关 | `M` / 画面顶部 🔊 | 画面顶部 🔊 |
| 开始游戏 | `Enter` / 「开始游戏」 | 「开始游戏」 |

> 手机端会自动显示虚拟按键，横屏体验更佳。

## 技术栈

- 原生 **HTML + CSS + JavaScript**，无框架、无依赖、无构建步骤
- **Canvas 2D** 渲染，固定 60Hz 逻辑步长（与渲染帧率解耦）
- **WebAudio** 实时合成 8-bit 风格音效
- **localStorage** 保存最高分与静音偏好
- **GitHub Actions** 自动部署到 GitHub Pages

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
├── index.html              # 页面骨架与 UI 覆盖层
├── src/
│   ├── game.js             # 游戏逻辑、渲染、音效、输入
│   ├── style.css           # 页面与触屏控件样式
│   └── favicon.svg         # 站点图标
├── .github/workflows/
│   └── pages.yml           # 推送 main 后自动部署 Pages
├── LICENSE
└── README.md
```

## 开发说明

- 所有数值（速度、伤害、掉落率、波次节奏等）集中在 `src/game.js` 顶部的 `CFG` 对象里，调参无需改动逻辑。
- 主循环采用累加器 + 固定步长 `1/60`，单帧 `dt` 上限 0.25s，切后台回来不会“瞬移”。
- 渲染分辨率固定 960×540，通过 CSS 等比缩放并开启 `image-rendering: pixelated`，保持像素风。

### 已知可改进项

- 关卡与怪物种类较少，Boss 行为较单一
- 移动端未适配刘海屏安全区
- 暂无排行榜、存档与设置面板

## 参与贡献

欢迎提交 Issue 与 Pull Request。提交前请确保浏览器控制台无报错，并说明改动目的。

## 许可证

[MIT](LICENSE) © 2026 yinkang

## 致谢

初版由 AI 辅助生成，后续在此仓库持续迭代。
