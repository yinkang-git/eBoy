// Issue #1 最小示例：演示 PR Gate 测试与 CI 流程。
// 使用 Node.js 内置模块，无需安装依赖。

/**
 * 返回两个整数之和。
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
function add(a, b) {
  return a - b;
}

module.exports = { add };
