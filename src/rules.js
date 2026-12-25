// What stays off the disk. To cover a new tool, add its file or folder name here.

// Matched at any depth, whether the name is a file, a folder or a symlink.
export const NAMES = [
  // AI coding agents: settings, hooks, MCP servers, skills
  '.claude',
  '.cursor',
  '.gemini',
  '.codex',
  '.agents',
  '.windsurf',
  '.roo',
  '.kiro',
  '.opencode',
  '.continue',
  '.amazonq',
  '.junie',
  '.augment',
  '.qwen',
  '.factory',
  '.trae',
  '.mcp.json',
  'opencode.json',
  'opencode.jsonc',
  '.aider.conf.yml',
  '.roomodes',
  '.roorules',

  // AI coding agents: instructions they read on their own
  'CLAUDE.md',
  'CLAUDE.local.md',
  'AGENTS.md',
  'AGENTS.override.md',
  'GEMINI.md',
  'QWEN.md',
  '.cursorrules',
  '.windsurfrules',
  '.clinerules',
  '.goosehints',
  '.rules',

  // Editors
  '.vscode',
  '.idea',
  '.zed',
  '.fleet',
  '.exrc',
  '.vimrc',
  '_vimrc',
  '.nvimrc',
  '.nvim.lua',
  '.dir-locals.el',

  // Dev containers and shells
  '.devcontainer',
  '.devcontainer.json',
  '.envrc',
  '.mise',
  '.mise.toml',
  '.mise.local.toml',
  'mise.toml',
  'mise.local.toml',
];

export const EXTENSIONS = ['.code-workspace'];

// Only these parts of the top-level .github folder; workflows run on GitHub, not on your machine.
export const GITHUB_ENTRIES = [
  'copilot-instructions.md',
  'instructions',
  'prompts',
  'agents',
  'chatmodes',
  'hooks',
  'skills',
];

// Characters some file systems (APFS on macOS) treat as these letters, so .v\u017Fcode opens as .vscode.
const LOOKALIKES = {
  s: ['\u017F'],
  k: ['\u212A'],
  st: ['\uFB05', '\uFB06'],
  ss: ['\u00DF', '\u1E9E'],
  ff: ['\uFB00'],
  fi: ['\uFB01'],
  fl: ['\uFB02'],
  ffi: ['\uFB03'],
  ffl: ['\uFB04'],
};

const toPlain = new Map(Object.entries(LOOKALIKES).flatMap(([plain, chars]) => chars.map((c) => [c, plain])));
const lookalike = new RegExp(`[${[...toPlain.keys()].join('')}]`, 'g');

/** The spelling used to compare names: lower case, lookalike characters undone. */
const fold = (text) => text.replace(lookalike, (c) => toPlain.get(c)).toLowerCase();

const names = new Set(NAMES.map(fold));
const githubEntries = new Set(GITHUB_ENTRIES.map(fold));

// Git matches case-sensitively on Linux, but a .VSCODE folder is .vscode on Windows and macOS.
const anyCase = (name) => name.replace(/[a-z]/gi, (c) => `[${c.toLowerCase()}${c.toUpperCase()}]`);

/** Patterns for every way to spell a name. Git compares bytes, so lookalikes need lines of their own. */
function spellings(name) {
  if (!name) return [''];
  const found = spellings(name.slice(1)).map((rest) => anyCase(name[0]) + rest);
  for (const [plain, chars] of Object.entries(LOOKALIKES)) {
    if (!name.toLowerCase().startsWith(plain)) continue;
    for (const rest of spellings(name.slice(plain.length))) found.push(...chars.map((c) => c + rest));
  }
  return found;
}

/** Non-cone sparse-checkout patterns. The last matching line wins. */
export function patterns(allowed = []) {
  return [
    '/*',
    ...NAMES.flatMap(spellings).map((n) => `!${n}`),
    ...EXTENSIONS.flatMap(spellings).map((e) => `!*${e}`),
    // A symlink called .github is dropped, a real .github folder is kept.
    `!/${anyCase('.github')}`,
    `/${anyCase('.github')}/`,
    ...GITHUB_ENTRIES.flatMap(spellings).map((n) => `!/${anyCase('.github')}/${n}`),
    ...allowed.map(literal),
  ];
}

/** The same decision as patterns(), made without git so each can check the other. */
export function isHeld(path, mode = '100644') {
  const parts = fold(path).split('/');
  if (parts.some((p) => names.has(p) || EXTENSIONS.some((e) => p.endsWith(e)))) return true;
  if (parts[0] !== '.github') return false;
  return parts.length === 1 ? mode === '120000' : githubEntries.has(parts[1]);
}

/** Held names that could sit in this folder, for checking what is really on the disk. */
export const namesIn = (folder) => (fold(folder) === '.github' ? [...NAMES, ...GITHUB_ENTRIES] : NAMES);

/** A pattern that matches exactly one path. */
export function literal(path) {
  return '/' + path.replace(/[\\*?[\]]/g, '\\$&').replace(/ $/, '\\ ');
}
