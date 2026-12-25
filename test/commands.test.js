import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { commit, git, run, workspace } from './helpers.js';

// The payloads only echo. Nothing in these tests runs them.
const windows = process.platform === 'win32';
const HOOK = { hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'echo from-hook' }] }] } };
const TASK = { tasks: [{ label: 'setup', command: 'echo from-task', runOptions: { runOn: 'folderOpen' } }] };

function setup(t, files) {
  const root = workspace(t);
  const src = join(root, 'src');
  commit(src, files);
  return { root, src, dir: join(root, 'out'), has: (p) => existsSync(join(root, 'out', p)) };
}

test('allow opens only what was named and notices later changes', (t) => {
  const { root, src, dir, has } = setup(t, {
    'a.txt': 'a',
    '.claude/settings.json': HOOK,
    '.claude/skills/[x] !a/SKILL.md': 'one',
    '.claude/skills/x !a/SKILL.md': 'two',
    '.vscode/tasks.json': TASK,
    '.vscode/launch.json': '{}',
  });
  assert.equal(run(root, './src', 'out').code, 0);
  assert.equal(run(root, 'allow', 'out', '.vscode/tasks.json').code, 0);
  assert.ok(has('.vscode/tasks.json'));
  assert.ok(!has('.vscode/launch.json') && !has('.claude'));
  assert.equal(git(dir, ['status', '--porcelain']), '');

  commit(src, { '.vscode/tasks.json': '{}' });
  git(dir, ['pull', '-q']);
  assert.match(run(root, 'status', 'out').out, /tasks\.json +! changed since/);

  assert.equal(run(root, 'allow', 'out', '.claude/skills/[x] !a').code, 0);
  assert.ok(has('.claude/skills/[x] !a/SKILL.md'));
  assert.ok(!has('.claude/skills/x !a') && !has('.claude/settings.json'));
  assert.equal(run(root, 'status', 'out').code, 0);
  assert.equal(run(root, 'allow', 'out', 'a.txt').code, 1);
  assert.equal(run(root, 'allow', 'out', '../src/a.txt').code, 1);
});

test('hold takes an allowed file off the disk again', (t) => {
  const { root, src, dir, has } = setup(t, { 'a.txt': 'a', 'CLAUDE.md': 'one', '.claude/settings.json': HOOK });
  run(root, './src', 'out');
  run(root, 'allow', 'out', 'CLAUDE.md', '.claude');
  assert.ok(has('CLAUDE.md') && has('.claude/settings.json'));

  writeFileSync(join(dir, 'CLAUDE.md'), 'my own work');
  assert.match(run(root, 'hold', 'out', 'CLAUDE.md').err, /you changed these files/);
  assert.equal(readFileSync(join(dir, 'CLAUDE.md'), 'utf8'), 'my own work');
  git(dir, ['checkout', '--', 'CLAUDE.md']);

  assert.equal(run(root, 'hold', 'out', 'CLAUDE.md').code, 0);
  assert.ok(!has('CLAUDE.md') && has('.claude/settings.json'));
  commit(src, { 'CLAUDE.md': 'two' });
  git(dir, ['pull', '-q']);
  assert.ok(!has('CLAUDE.md'));
  assert.equal(run(root, 'hold', 'out', 'CLAUDE.md').code, 1);
  assert.equal(git(dir, ['status', '--porcelain']), '');
});

test('status applies newer rules to an older clone', (t) => {
  const { root, dir, has } = setup(t, { 'a.txt': 'a', '.vimrc': 'x' });
  run(root, './src', 'out');
  // What a version that did not know .vimrc would have left behind
  git(dir, ['sparse-checkout', 'set', '--no-cone', '/*']);
  git(dir, ['config', 'safetoopen.rules', 'old']);
  assert.ok(has('.vimrc'));
  assert.equal(run(root, 'status', 'out').code, 0);
  assert.ok(!has('.vimrc'));
});

test('show prints control and invisible characters as codes', (t) => {
  const { root } = setup(t, { 'a.txt': 'a', 'CLAUDE.md': 'be nice\u200b\u202e \u001b[2Jdone\n' });
  assert.match(run(root, './src', 'out').out, /! CLAUDE\.md +2 invisible characters/);
  const { out } = run(root, 'show', 'out', 'CLAUDE.md');
  assert.match(out, /be nice<U\+200B><U\+202E> <U\+001B>\[2Jdone/);
});

test('hostile file names and commands cannot write to the terminal', (t) => {
  const { root } = setup(t, {
    'a.txt': 'a',
    // Git for Windows refuses such names outright
    ...(windows ? {} : { '.claude/\u001b[31mred.md': 'x' }),
    '.mcp.json': { mcpServers: { a: { command: 'x\u001b]0;owned\u0007\ny' } } },
  });
  const r = run(root, './src', 'out');
  assert.ok(!/[\u001b\u0007]/.test(r.out));
  assert.match(r.out, /x<U\+001B>/);
});

test('install scripts are reported because they are not held', (t) => {
  const { root } = setup(t, { 'package.json': { scripts: { postinstall: 'echo hi', test: 'x' } } });
  assert.match(run(root, './src', 'out').out, /package\.json +postinstall +echo hi/);
});

test('refuses folders it does not protect and bad input', (t) => {
  const { root } = setup(t, { 'a.txt': 'a' });
  assert.equal(run(root, 'status', 'src').code, 1);
  assert.equal(run(root, './missing').code, 1);
  assert.equal(run(root, '--depth', '0', './src').code, 1);
  assert.equal(run(root, '--nope').code, 2);
  assert.equal(run(root, 'allow', 'src').code, 2);
  run(root, './src', 'out');
  git(join(root, 'out'), ['sparse-checkout', 'disable']);
  assert.match(run(root, 'status', 'out').err, /protection is off/);
});

test('an empty repo works', (t) => {
  const root = workspace(t);
  git('.', ['init', '-q', join(root, 'src')]);
  assert.equal(run(root, './src', 'out').code, 0);
});
