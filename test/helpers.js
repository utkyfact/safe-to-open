import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../bin/safe-to-open.js', import.meta.url));

export function git(dir, args, input) {
  const r = spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { input, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

export function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'sto-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
  return root;
}

/** Commits straight into git's index, so odd names and symlinks work on every system. */
export function commit(repo, files) {
  if (!existsSync(repo)) {
    git('.', ['init', '-q', '-b', 'main', repo]);
    git(repo, ['config', 'core.ignorecase', 'false']);
    git(repo, ['config', 'core.protectNTFS', 'false']);
  }
  const oids = new Map();
  const hash = (text) => {
    if (!oids.has(text)) oids.set(text, git(repo, ['hash-object', '-w', '--stdin'], text));
    return oids.get(text);
  };
  const lines = Object.entries(files).map(([path, value]) => {
    const link = typeof value === 'object' && value.link;
    const text = link || (typeof value === 'string' ? value : JSON.stringify(value));
    return `${link ? '120000' : '100644'} ${hash(text)}\t${path}\0`;
  });
  git(repo, ['update-index', '-z', '--index-info'], lines.join(''));
  git(repo, ['commit', '-q', '-m', 'x']);
}

export function run(cwd, ...args) {
  const r = spawnSync(process.execPath, [CLI, '--lang', 'en', ...args], { cwd, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
