import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { delimiter, isAbsolute, join } from 'node:path';

export class UserError extends Error {}

// Windows looks in the current folder before PATH, so a repo could ship its own git.exe.
// Resolving the full path ourselves, from absolute PATH entries only, rules that out.
let gitPath;
function findGit() {
  if (gitPath) return gitPath;
  const name = process.platform === 'win32' ? 'git.exe' : 'git';
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!isAbsolute(dir)) continue;
    const file = join(dir, name);
    if (statSync(file, { throwIfNoEntry: false })?.isFile()) return (gitPath = file);
  }
  throw new UserError('git was not found on PATH');
}

// A global setting such as core.hooksPath=.husky would otherwise run code from the repo.
const SAFE_CONFIG = [
  'core.hooksPath=/dev/null',
  'core.fsmonitor=false',
  'submodule.recurse=false',
  'protocol.ext.allow=never',
].flatMap((c) => ['-c', c]);

function cleanEnv() {
  const env = { ...process.env };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR']) {
    delete env[k];
  }
  return env;
}

export function git(dir, args, { input, inherit = false, okCodes = [0], buffer = false } = {}) {
  const r = spawnSync(findGit(), [...SAFE_CONFIG, ...(dir ? ['-C', dir] : []), ...args], {
    input: input === undefined ? undefined : Buffer.from(input),
    env: cleanEnv(),
    encoding: buffer ? 'buffer' : 'utf8',
    maxBuffer: 1024 * 1024 * 1024,
    stdio: inherit ? ['inherit', 'inherit', 'inherit'] : ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  if (r.error) throw r.error;
  if (!okCodes.includes(r.status)) {
    const detail = inherit ? '' : `: ${String(r.stderr).trim()}`;
    throw new UserError(`git ${args[0]} failed (${r.status})${detail}`);
  }
  return r.stdout;
}

export function requireGitVersion() {
  const [, major, minor] = git(null, ['--version']).match(/(\d+)\.(\d+)/) ?? [];
  if (Number(major) < 2 || (Number(major) === 2 && Number(minor) < 35)) {
    throw new UserError(`git 2.35 or newer is needed, found ${major}.${minor}`);
  }
}

export function hasCommit(dir) {
  return git(dir, ['rev-parse', '--verify', '--quiet', 'HEAD'], { okCodes: [0, 1] }).trim() !== '';
}

/** Every file in HEAD: { path, mode, oid, size }. */
export function tree(dir) {
  return git(dir, ['ls-tree', '-r', '-l', '-z', '--full-tree', 'HEAD'])
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const tab = line.indexOf('\t');
      const [mode, , oid, size] = line.slice(0, tab).split(/ +/);
      return { path: line.slice(tab + 1), mode, oid, size: Number(size) || 0 };
    });
}

/** Paths git was told not to write to disk. */
export function skipped(dir) {
  return new Set(
    git(dir, ['ls-files', '-t', '-z'])
      .split('\0')
      .filter((l) => l.startsWith('S '))
      .map((l) => l.slice(2)),
  );
}

/** Reads several blobs in one git process. Returns Map<oid, string>. */
export function readBlobs(dir, oids) {
  const wanted = [...new Set(oids)];
  const found = new Map();
  if (!wanted.length) return found;
  const out = git(dir, ['cat-file', '--batch'], { input: wanted.join('\n') + '\n', buffer: true });
  let at = 0;
  while (at < out.length) {
    const eol = out.indexOf(10, at);
    const [oid, type, size] = out.toString('utf8', at, eol).split(' ');
    at = eol + 1;
    if (type === 'missing') continue;
    found.set(oid, out.toString('utf8', at, at + Number(size)));
    at += Number(size) + 1;
  }
  return found;
}
