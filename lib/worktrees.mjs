import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

export function parseWorktreePorcelain(stdout) {
  const entries = [];
  let entry;
  for (const line of stdout.split(/\r?\n/)) {
    if (line.startsWith('worktree ')) {
      entry = { path: line.slice(9), head: null, branch: null, detached: false, bare: false, prunable: false, isMain: false };
      entries.push(entry);
    } else if (!line) entry = null;
    else if (entry) {
      if (line.startsWith('HEAD ')) entry.head = line.slice(5, 12);
      else if (line.startsWith('branch ')) entry.branch = line.slice(7).replace(/^refs\/heads\//, '');
      else if (line === 'detached' || line === 'bare') entry[line] = true;
      else if (line === 'prunable' || line.startsWith('prunable ')) entry.prunable = true;
    }
  }
  const main = entries.find(w => !w.bare);
  if (main) main.isMain = true;
  return entries;
}
export function listGitWorktrees(dir) {
  let stdout;
  try {
    stdout = execFileSync('git', ['-C', dir, 'worktree', 'list', '--porcelain'], { encoding: 'utf8', timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return null; }
  const worktrees = [];
  for (const { path, bare, prunable, ...details } of parseWorktreePorcelain(stdout)) {
    if (bare || prunable) continue;
    try {
      const cwd = realpathSync(path), stat = statSync(cwd);
      if (stat.isDirectory()) worktrees.push({ cwd, name: basename(cwd), ...details, mtimeMs: stat.mtimeMs || 0 });
    } catch { /* A registered worktree may no longer be on disk. */ }
  }
  const main = worktrees.find(w => w.isMain);
  return main ? { repoRoot: main.cwd, worktrees } : null;
}
export function findGitWorktreeRoot(dir) {
  let cwd;
  try { cwd = realpathSync(dir); } catch { return null; }
  for (;;) {
    if (existsSync(join(cwd, '.git'))) return cwd;
    const parent = dirname(cwd);
    if (parent === cwd) return null;
    cwd = parent;
  }
}
