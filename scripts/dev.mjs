import { spawn } from 'node:child_process';
import path from 'node:path';

/**
 * Start the API and the Vite dev server together.
 *
 * Kept dependency-free on purpose: the root folder is only an orchestrator, so
 * `npm install` is only needed inside `backend/` and `frontend/`.
 */
const isWindows = process.platform === 'win32';

const services = [
  { name: 'api', command: 'npm --prefix backend run dev' },
  { name: 'web', command: 'npm --prefix frontend run dev' },
];

let shuttingDown = false;
const children = [];

function killTree(child) {
  if (child.exitCode !== null || child.signalCode) return;
  if (isWindows) {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) killTree(child);
  process.exitCode = code;
  setTimeout(() => process.exit(code), 800);
}

for (const service of services) {
  const child = spawn(service.command, {
    stdio: 'inherit',
    cwd: path.resolve(import.meta.dirname, '..'),
    shell: true,
  });

  children.push(child);

  child.on('error', (error) => {
    console.error(`[${service.name}] could not start: ${error.message}`);
    shutdown(1);
  });

  child.on('exit', (code, signal) => {
    if (shuttingDown || signal) return;
    if (code !== 0) {
      console.error(`[${service.name}] exited with code ${code}`);
      shutdown(code ?? 1);
    }
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
