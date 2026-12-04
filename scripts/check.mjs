#!/usr/bin/env node
/**
 * 轻量静态检查：不依赖任何 npm 包。
 * 1) index.html 的 id 唯一
 * 2) 页面引用的本地资源都存在
 * 3) game.js 里 getElementById / querySelector('#id') 引用的节点都存在
 * 4) 基本的 HTML 结构断言
 *
 * 用法：node scripts/check.mjs
 */
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const errors = [];
const passes = [];

function check(cond, okMsg, failMsg) {
  if (cond) passes.push(okMsg);
  else errors.push(failMsg);
}

const html = read("index.html");
const js = read("src/game.js");

/* ---------- 基本结构 ---------- */
check(/^<!DOCTYPE html>/i.test(html.trim()), "DOCTYPE 正常", "缺少 <!DOCTYPE html>");
check(/<html[^>]*\blang="zh-CN"/.test(html), "lang=zh-CN 正常", "<html> 缺少 lang=\"zh-CN\"");
check(/<meta[^>]*charset="UTF-8"/i.test(html), "UTF-8 声明正常", "缺少 UTF-8 charset 声明");
check(/<canvas[^>]*id="game"[^>]*width="\d+"[^>]*height="\d+"/.test(html), "canvas 尺寸正常", "缺少带 width/height 的 #game canvas");
check(/<script[^>]*src="src\/game\.js"/.test(html), "game.js 已引入", "index.html 未引入 src/game.js");
check(/<link[^>]*rel="stylesheet"[^>]*href="src\/style\.css"/.test(html), "style.css 已引入", "index.html 未引入 src/style.css");

/* ---------- id 唯一性 ---------- */
const idList = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const idCount = new Map();
for (const id of idList) idCount.set(id, (idCount.get(id) || 0) + 1);
const dups = [...idCount].filter(([, n]) => n > 1).map(([id, n]) => `${id} x${n}`);
check(dups.length === 0, `${idCount.size} 个 id 全部唯一`, `存在重复 id：${dups.join(", ")}`);

/* ---------- 本地资源存在 ---------- */
const assetRefs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((u) => !/^(?:https?:|data:|#|mailto:|\/\/)/.test(u));
for (const ref of assetRefs) {
  const p = ref.split(/[?#]/)[0];
  check(existsSync(join(root, p)), `资源存在：${p}`, `资源缺失：${p}`);
}

/* ---------- JS 引用的 DOM id ---------- */
const jsIds = new Set([
  ...[...js.matchAll(/getElementById\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]),
  ...[...js.matchAll(/querySelector(?:All)?\(\s*["']#([\w-]+)/g)].map((m) => m[1]),
]);
const missing = [...jsIds].filter((id) => !idCount.has(id));
check(missing.length === 0, `JS 引用的 ${jsIds.size} 个 id 均存在`, `JS 引用了不存在的 id：${missing.join(", ")}`);

/* ---------- 结果 ---------- */
for (const p of passes) console.log(`  ok  ${p}`);
if (errors.length) {
  console.error(`\n${errors.length} 项检查未通过：`);
  for (const e of errors) console.error(`  !!  ${e}`);
  process.exit(1);
}
console.log(`\n全部通过（${passes.length} 项）。`);
