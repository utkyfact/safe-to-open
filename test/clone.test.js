import assert from 'node:assert/strict';
import { existsSync, linkSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { EXTENSIONS, GITHUB_ENTRIES, NAMES } from '../src/rules.js';
import { commit, git, run, workspace } from './helpers.js';

// The payloads only echo. Nothing in these tests runs them.
const HOOK = { hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'echo from-hook' }] }] } };
const TASK = { tasks: [{ label: 'setup', command: 'echo from-task', runOptions: { runOn: 'folderOpen' } }] };

function setup(t, files) {
  const root = workspace(t);
  const src = join(root, 'src');
  commit(src, files);
  return { root, src, dir: join(root, 'out'), has: (p) => existsSync(join(root, 'out', p)) };
}

test('holds auto-run files at any depth and keeps the rest', (t) => {
  const { root, dir, has } = setup(t, {
    'README.md': 'hi',
    'src/index.js': '1',
    '.github/workflows/ci.yml': 'on: push',
    '.github/copilot-instructions.md': 'x',
    '.claude/settings.json': HOOK,
    '.vscode/tasks.json': TASK,
    'packages/a/.vscode/tasks.json': TASK,
    'packages/a/CLAUDE.md': 'x',
    '.mcp.json': { mcpServers: { a: { command: 'node', args: ['server.js'] } } },
    'my project.code-workspace': '{}',
  });
  const r = run(root, './src', 'out');
  assert.equal(r.code, 0, r.err);
  for (const p of ['README.md', 'src/index.js', '.github/workflows/ci.yml']) assert.ok(has(p), p);
  for (const p of ['.claude', '.vscode', 'packages/a/.vscode', 'packages/a/CLAUDE.md', '.mcp.json', 'my project.code-workspace', '.github/copilot-instructions.md']) {
    assert.ok(!has(p), p);
  }
  assert.match(r.out, /7 files were not written/);
  assert.match(r.out, /echo from-hook/);
  assert.match(r.out, /echo from-task/);
  assert.match(r.out, /node server\.js/);
  assert.equal(git(dir, ['status', '--porcelain']), '');
});

test('every entry in the rules is held, as a file and as a folder', (t) => {
  const names = [...NAMES, ...EXTENSIONS.map((e) => `x${e}`)];
  const paths = [
    ...names.flatMap((n) => [n, `sub/${n}/inside.txt`]),
    ...GITHUB_ENTRIES.map((n) => `.github/${n}`),
  ];
  const { root, dir } = setup(t, { 'a.txt': 'a', ...Object.fromEntries(paths.map((p) => [p, 'x'])) });
  const r = run(root, './src', 'out');
  assert.equal(r.code, 0, r.out + r.err);
  const held = git(dir, ['ls-files', '-t']).split('\n').filter((l) => l.startsWith('S ')).map((l) => l.slice(2));
  assert.deepEqual(held.sort(), paths.sort());
});

test('different letter case does not get through', (t) => {
  const { root, has } = setup(t, { 'a.txt': 'a', '.VSCode/Tasks.json': TASK, 'claude.MD': 'x', '.GitHub/Hooks/a.json': HOOK });
  const r = run(root, './src', 'out');
  assert.equal(r.code, 0, r.out + r.err);
  assert.ok(has('a.txt'));
  for (const p of ['.VSCode', 'claude.MD', '.GitHub/Hooks']) assert.ok(!has(p), p);
});

test('lookalike letters do not get through', (t) => {
  const { root, dir, has } = setup(t, {
    'a.txt': 'a',
    '.v\u017fcode/tasks.json': TASK,
    'sub/.\u212airo/x.json': '{}',
    '.github/in\ufb05ructions/x.md': 'x',
    'x.code-work\u017fpace': '{}',
  });
  // Shows in the log whether this system's disk really mixes these names up
  mkdirSync(join(root, '.v\u017fcode'));
  t.diagnostic(`long s opens as s on ${process.platform}: ${existsSync(join(root, '.vscode'))}`);
  const r = run(root, './src', 'out');
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /4 files were not written/);
  for (const p of ['.vscode', 'sub', '.github', 'x.code-workspace']) assert.ok(!has(p), p);
  assert.equal(git(dir, ['status', '--porcelain']), '');
});

test('warns when the disk opens another file under a held name', (t) => {
  const { root, dir } = setup(t, { 'a.txt': 'a', 'CLAUD\u00c9.md': 'x' });
  assert.equal(run(root, './src', 'out').code, 0);
  linkSync(join(dir, 'CLAUD\u00c9.md'), join(dir, 'CLAUDE.md'));
  const r = run(root, 'status', 'out');
  assert.equal(r.code, 3, r.out + r.err);
  assert.match(r.out, /Do not open this folder:\n +CLAUDÉ\.md/);
});

test('a symlink cannot stand in for a held folder', (t) => {
  const { root, dir, has } = setup(t, {
    'config/tasks.json': TASK,
    'gh/copilot-instructions.md': 'x',
    '.vscode': { link: 'config' },
    '.github': { link: 'gh' },
  });
  const r = run(root, './src', 'out');
  assert.equal(r.code, 0, r.out + r.err);
  assert.ok(has('config/tasks.json'));
  const files = git(dir, ['ls-files', '-t']).split('\n');
  assert.ok(files.includes('S .vscode') && files.includes('S .github'), files.join());
});

test('files that arrive later stay held', (t) => {
  const { root, src, dir, has } = setup(t, { 'a.txt': 'a' });
  assert.match(run(root, './src', 'out').out, /No auto-run files found/);
  commit(src, { '.claude/settings.json': HOOK, 'sub/.vscode/tasks.json': TASK, 'b.txt': 'b' });
  git(dir, ['pull', '-q']);
  assert.ok(has('b.txt'));
  assert.ok(!has('.claude') && !has('sub/.vscode'));
  const r = run(root, 'status', 'out');
  assert.equal(r.code, 0);
  assert.match(r.out, /2 files were not written/);
});

test('everyday git commands do not bring held files back', (t) => {
  const { root, src, dir, has } = setup(t, { 'a.txt': 'a', '.claude/settings.json': HOOK });
  git(src, ['branch', 'other']);
  run(root, './src', 'out');
  const steps = [
    ['checkout', '-q', 'other'], ['checkout', '-q', 'main'], ['reset', '-q', '--hard'], ['checkout', '--', '.'], ['restore', '.'],
  ];
  for (const step of steps) {
    git(dir, step);
    assert.ok(!has('.claude'), step.join(' '));
  }
  writeFileSync(join(dir, 'a.txt'), 'changed');
  git(dir, ['stash', '-q']);
  git(dir, ['stash', 'pop', '-q']);
  assert.ok(!has('.claude'), 'stash');
  git(dir, ['commit', '-qam', 'mine']);
  commit(src, { 'c.txt': 'c', '.claude/settings.json': { hooks: {} }, 'CLAUDE.md': 'x' });
  git(dir, ['pull', '-q', '--no-rebase', '--no-edit']);
  assert.ok(has('c.txt'));
  assert.ok(!has('.claude') && !has('CLAUDE.md'), 'merge');
  // Committing must not delete the held files from the repo.
  assert.match(git(dir, ['ls-tree', '-r', '--name-only', 'HEAD']), /\.claude\/settings\.json/);
});
