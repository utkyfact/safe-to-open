import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explain, installScripts } from '../src/explain.js';
import { parseTarget } from '../src/repo.js';
import { countHidden, parseJsonc } from '../src/text.js';

test('repo addresses', () => {
  const gh = 'https://github.com/a/b.c';
  assert.deepEqual(parseTarget('a/b.c'), { url: gh, dir: 'b.c', branch: undefined });
  assert.deepEqual(parseTarget('github.com/a/b.c/'), { url: gh, dir: 'b.c', branch: undefined });
  assert.deepEqual(parseTarget('https://github.com/a/b.c/tree/feat/x?tab=1'), { url: gh, dir: 'b.c', branch: 'feat/x' });
  assert.deepEqual(parseTarget('https://github.com/a/b.c/issues/3'), { url: gh, dir: 'b.c', branch: undefined });
  assert.equal(parseTarget('git@github.com:a/b.git').dir, 'b');
  assert.equal(parseTarget('./a/b').url, './a/b');
  assert.throws(() => parseTarget('--upload-pack=x'));
  assert.throws(() => parseTarget('..'));
});

test('JSON with comments', () => {
  assert.deepEqual(parseJsonc('\ufeff{ // c\n "a": "//x,}", /* y */ "b": [1,2,], }'), { a: '//x,}', b: [1, 2] });
});

test('invisible characters', () => {
  assert.equal(countHidden('plain ü 👩‍💻 👨🏽‍🚀 ❤️‍🔥 🏴󠁧󠁢󠁳󠁣󠁴󠁿 می‌خواهم'), 0);
  assert.equal(countHidden('a\u200bb\u200dc\u{e0041}'), 3);
});

test('explains each kind of config', () => {
  const cmds = (path, json) => explain(path, JSON.stringify(json)).commands;
  assert.deepEqual(cmds('.vscode/tasks.json', { tasks: [{ label: 'x', command: 'y' }] }), []);
  assert.deepEqual(cmds('.vscode/tasks.json', { tasks: [{ windows: { command: 'w' }, runOptions: { runOn: 'folderOpen' } }] }), [{ when: 'folder-open', command: 'w' }]);
  assert.deepEqual(cmds('.cursor/hooks.json', { hooks: { sessionStart: [{ command: 'c' }] } }), [{ when: 'agent-start', command: 'c' }]);
  assert.deepEqual(cmds('.vscode/mcp.json', { servers: { a: { command: 'n', args: ['m'] } } }), [{ when: 'mcp', command: 'n m' }]);
  assert.deepEqual(cmds('.devcontainer/devcontainer.json', { initializeCommand: ['a', 'b'], postCreateCommand: { x: 'c', y: ['d', 'e'] } }), [
    { when: 'container-host', command: 'a b' },
    { when: 'container', command: 'c && d e' },
  ]);
  assert.equal(explain('.mcp.json', '{oops').unreadable, true);
});

test('odd shapes do not crash', () => {
  for (const path of ['.claude/settings.json', '.cursor/hooks.json', '.mcp.json', '.vscode/tasks.json', '.devcontainer.json', 'a.code-workspace']) {
    for (const text of ['null', '[]', '1', '{"hooks":[1],"tasks":[null,{"runOptions":null}],"mcpServers":{"a":null},"statusLine":null}', '{"hooks":{"SessionStart":[null,{"hooks":[null,{"command":{}}]}]},"tasks":{"tasks":3}}']) {
      explain(path, text);
      installScripts(text);
    }
  }
});
