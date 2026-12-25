import { createHash } from 'node:crypto';
import { lstatSync } from 'node:fs';
import { basename, join } from 'node:path';
import { git, hasCommit, readBlobs, requireGitVersion, skipped, tree, UserError } from './git.js';
import { explain, installScripts } from './explain.js';
import { isHeld, namesIn, patterns } from './rules.js';

const MAX_READ = 1024 * 1024;

/** Turns what the user typed into { url, dir, branch }. */
export function parseTarget(input) {
  let url = input.trim();
  let branch;
  if (url.startsWith('-')) throw new UserError(`not a repository: ${url}`);
  const looksLocal = /^(\.{0,2}[\\/]|[a-z]:[\\/]|\.{1,2}$)/i.test(url);
  if (!looksLocal) {
    if (/^[\w.-]+\/[\w.-]+$/.test(url)) url = `https://github.com/${url}`;
    else if (/^(www\.)?(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org)\//i.test(url)) url = `https://${url}`;
    // A link copied from the browser, possibly deep inside the repo
    const web = url.match(/^https:\/\/(?:www\.)?github\.com\/([^/?#]+)\/([^/?#]+)(?:\/tree\/([^?#]+))?/i);
    if (web) {
      url = `https://github.com/${web[1]}/${web[2]}`;
      branch = web[3] && decodeURIComponent(web[3]).replace(/\/$/, '');
    }
  }
  const dir = url.replace(/[\\/]+$/, '').split(/[\\/:]/).pop().replace(/\.git$/i, '');
  if (!dir || dir === '.' || dir === '..') throw new UserError(`cannot tell a folder name from: ${input}`);
  return { url, dir, branch };
}

export function clone(url, dir, { branch, depth } = {}) {
  requireGitVersion();
  git(null, [
    'clone', '--no-checkout', '--no-recurse-submodules',
    ...(branch ? ['--branch', branch] : []),
    ...(depth ? ['--depth', String(depth)] : []),
    '--', url, dir,
  ], { inherit: true });
  git(dir, ['config', '--local', 'safetoopen.version', '1']);
  applyPatterns(dir, []);
  // Shown as is: git may warn about files it could not write, such as paths too long for Windows.
  if (hasCommit(dir)) git(dir, ['checkout', '--quiet'], { inherit: true });
}

function applyPatterns(dir, allowed) {
  git(dir, ['sparse-checkout', 'set', '--no-cone', '--stdin'], { input: patterns(allowed).join('\n') + '\n' });
  git(dir, ['config', '--local', 'safetoopen.rules', rulesId()]);
}

const rulesId = () => createHash('sha256').update(patterns().join('\n')).digest('hex').slice(0, 16);

/** Brings a folder cloned by another version of this tool up to date with the current rules. */
export function refresh(dir) {
  const applied = git(dir, ['config', '--local', '--get', 'safetoopen.rules'], { okCodes: [0, 1] }).trim();
  if (applied !== rulesId()) applyPatterns(dir, readAllowed(dir).map((a) => a.path));
}

export function requireGuarded(dir) {
  const version = git(dir, ['config', '--local', '--get', 'safetoopen.version'], { okCodes: [0, 1] }).trim();
  if (!version) throw new UserError(`${dir} was not cloned with safe-to-open`);
  const on = git(dir, ['config', '--get', 'core.sparseCheckout'], { okCodes: [0, 1] }).trim();
  if (on !== 'true') throw new UserError(`protection is off in ${dir}: sparse checkout was disabled`);
}

function readAllowed(dir) {
  return git(dir, ['config', '--local', '-z', '--get-all', 'safetoopen.allow'], { okCodes: [0, 1] })
    .split('\0')
    .filter(Boolean)
    .map((v) => ({ oid: v.slice(0, v.indexOf(' ')), path: v.slice(v.indexOf(' ') + 1) }));
}

const onDisk = (dir, path) => lstatSync(join(dir, path), { throwIfNoEntry: false, bigint: true });

// The last line of defence: whatever a file is called in git, does the disk open it under a held name?
function disguised(dir, files) {
  const found = new Set();
  const seen = new Set();
  for (const { path } of files) {
    const parts = path.split('/');
    parts.forEach((name, i) => {
      const folder = parts.slice(0, i).join('/');
      const here = folder ? `${folder}/${name}` : name;
      if (seen.has(here)) return;
      seen.add(here);
      // Plain names can only match themselves, and isHeld() has judged those.
      if (/^[\w.@+()[\] -]*[\w)\]-]$/.test(name)) return;
      const actual = onDisk(dir, here);
      if (!actual) return;
      for (const held of namesIn(folder)) {
        const other = onDisk(dir, folder ? `${folder}/${held}` : held);
        if (other && other.ino === actual.ino && other.dev === actual.dev) found.add(here);
      }
    });
  }
  return [...found];
}

/** Everything the report needs, read from git rather than from the working folder. */
export function inspect(dir) {
  const files = hasCommit(dir) ? tree(dir) : [];
  const off = files.length ? skipped(dir) : new Set();
  const allowed = readAllowed(dir);
  const allowedPaths = new Set(allowed.map((a) => a.path));

  const ours = files.filter((f) => isHeld(f.path, f.mode));
  const held = ours.filter((f) => !allowedPaths.has(f.path));
  // Both git and the disk have to agree that a held file is not there.
  const leaked = held.filter((f) => !off.has(f.path) || onDisk(dir, f.path)).map((f) => f.path);
  leaked.push(...disguised(dir, files.filter((f) => !isHeld(f.path, f.mode))));

  const manifests = files.filter((f) => /(^|\/)package\.json$/.test(f.path) && !/(^|\/)node_modules\//.test(f.path));
  const readable = [...held, ...manifests].filter((f) => f.size <= MAX_READ && f.mode !== '160000');
  const blobs = readBlobs(dir, readable.map((f) => f.oid));

  const byPath = new Map(files.map((f) => [f.path, f]));
  return {
    name: basename(dir),
    total: files.length,
    held: held.map((f) => ({ ...f, ...explain(f.path, blobs.get(f.oid)) })),
    leaked,
    allowed: allowed
      .filter((a) => byPath.has(a.path))
      .map((a) => ({ ...a, changed: byPath.get(a.path).oid !== a.oid })),
    install: manifests.flatMap((f) => installScripts(blobs.get(f.oid) ?? '').map((s) => ({ path: f.path, ...s }))),
    submodules: files.filter((f) => f.mode === '160000').map((f) => f.path),
  };
}

const normalize = (p) => p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');

export function findHeld(dir, wanted) {
  const path = normalize(wanted);
  return tree(dir).filter((f) => isHeld(f.path, f.mode) && (f.path === path || f.path.startsWith(path + '/')));
}

/** Writes the named files to disk. Folders are expanded, so files added to them later stay held. */
export function allow(dir, wanted) {
  requireGuarded(dir);
  const chosen = new Map(readAllowed(dir).map((a) => [a.path, a.oid]));
  const opened = [];
  for (const w of wanted) {
    const files = findHeld(dir, w);
    if (!files.length) throw new UserError(`not a held file: ${w}`);
    for (const f of files) {
      if (/[\r\n]/.test(f.path)) throw new UserError('file names with line breaks cannot be allowed');
      chosen.set(f.path, f.oid);
      opened.push(f.path);
    }
  }
  saveAllowed(dir, chosen);
  return opened;
}

function saveAllowed(dir, chosen) {
  applyPatterns(dir, [...chosen.keys()]);
  git(dir, ['config', '--local', '--unset-all', 'safetoopen.allow'], { okCodes: [0, 5] });
  for (const [path, oid] of chosen) git(dir, ['config', '--local', '--add', 'safetoopen.allow', `${oid} ${path}`]);
}

/** Undoes allow: takes the files off the disk again. */
export function hold(dir, wanted) {
  requireGuarded(dir);
  const chosen = new Map(readAllowed(dir).map((a) => [a.path, a.oid]));
  const closed = [];
  for (const w of wanted) {
    const path = normalize(w);
    const files = [...chosen.keys()].filter((p) => p === path || p.startsWith(path + '/'));
    if (!files.length) throw new UserError(`not a file you allowed: ${w}`);
    for (const f of files) chosen.delete(f);
    closed.push(...files);
  }
  // Git keeps files with unsaved work on the disk, so holding them would not hold.
  const edited = git(dir, ['--literal-pathspecs', 'status', '--porcelain', '--', ...closed]).trim();
  if (edited) throw new UserError(`you changed these files. Commit or undo that first:\n${edited}`);
  saveAllowed(dir, chosen);
  return closed;
}

export function read(dir, wanted) {
  requireGuarded(dir);
  const file = tree(dir).find((f) => f.path === normalize(wanted));
  if (!file) throw new UserError(`no such file in the repo: ${wanted}`);
  return readBlobs(dir, [file.oid]).get(file.oid);
}
