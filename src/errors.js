// 统一的接口错误：路由里只抛 ApiError，由 app.js 的错误处理统一输出 { error, code[, fields] }（编码计划 §4.1）。
export class ApiError extends Error {
  constructor(status, code, error, fields) {
    super(code);
    this.status = status;
    this.code = code;
    this.error = error;
    if (fields) this.fields = fields;
  }
}

export const notFound = (code, error) => new ApiError(404, code, error);

export function validationFailed(fields) {
  const n = Object.keys(fields).length;
  return new ApiError(400, 'VALIDATION_FAILED', `有 ${n} 处需要修改`, fields);
}
