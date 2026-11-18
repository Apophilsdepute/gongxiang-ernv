// `npm run dev`: API server (auto-restart on change) + Vite dev server, both on this machine only.
// Uses the current Node binary directly, so it works the same on Windows and Linux.
import { spawn } from 'node:child_process';

const node = process.execPath;
const children = [
  spawn(node, ['--watch', '--env-file-if-exists=.env.local', 'src/server/main.ts'], { stdio: 'inherit' }),
  spawn(node, ['node_modules/vite/bin/vite.js'], { stdio: 'inherit' }),
];

const stop = () => {
  for (const c of children) c.kill();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
for (const c of children) c.on('exit', (code) => code && stop());

console.log('开发模式：打开 http://localhost:5173 （仅本机可访问）');
