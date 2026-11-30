// 构建检查（编码计划 §8）：本项目不打包。对源码执行 node --check，检查迁移按序编号、页面引用的脚本与样式存在。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const problems = [];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

let checked = 0;
for (const dir of ['src', 'public', 'scripts']) {
  for (const f of walk(path.join(root, dir)).filter((f) => /\.(m?js)$/.test(f))) {
    try {
      execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
      checked += 1;
    } catch (e) {
      problems.push(`语法错误：${path.relative(root, f)}\n${e.stderr}`);
    }
  }
}

const migrations = fs.readdirSync(path.join(root, 'migrations')).filter((f) => f.endsWith('.sql')).sort();
migrations.forEach((f, i) => {
  const want = String(i + 1).padStart(3, '0') + '_';
  if (!f.startsWith(want)) problems.push(`迁移编号不连续：${f}（应以 ${want} 开头）`);
});

const pages = walk(path.join(root, 'public')).filter((f) => f.endsWith('.html'));
for (const page of pages) {
  const html = fs.readFileSync(page, 'utf8');
  for (const m of html.matchAll(/(?:src|href)="(\/[^"#?]+\.(?:js|css))"/g)) {
    const target = path.join(root, 'public', m[1]);
    if (!fs.existsSync(target)) problems.push(`${path.relative(root, page)} 引用的 ${m[1]} 不存在`);
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`构建检查通过：${checked} 个脚本、${migrations.length} 个迁移、${pages.length} 个页面`);
