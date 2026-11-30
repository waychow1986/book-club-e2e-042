// 统一取“当前时间”（编码计划 §2 序 7）。只有测试入口开放时（§6.3），测试时钟钩子才会设置 req.testNow。
export function now(req) {
  return req && req.testNow instanceof Date ? req.testNow : new Date();
}
