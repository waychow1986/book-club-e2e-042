// 生成组织者口令散列：npm run hash-password。口令从终端读入，不回显、不写文件。
import readline from 'node:readline';
import { hashPassword } from '../src/auth.js';

function ask(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => {
      if (s.startsWith(prompt)) rl.output.write(prompt);
    };
    rl.question(prompt, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

const pw = await ask('请输入口令：');
const again = await ask('再输入一次：');
if (!pw || pw !== again) {
  console.error('两次输入不一致或为空');
  process.exit(1);
}
console.log(await hashPassword(pw));
