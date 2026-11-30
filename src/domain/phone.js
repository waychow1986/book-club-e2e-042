export const PHONE_RE = /^1[3-9][0-9]{9}$/;

/** 手机号中间 4 位隐藏：138****5678。 */
export function maskPhone(p) {
  if (typeof p !== 'string' || p.length !== 11) return '';
  return p.slice(0, 3) + '****' + p.slice(7);
}
