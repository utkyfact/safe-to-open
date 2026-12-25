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
  '.exrc',
  '.nvimrc',
  '.nvim.lua',
  '.dir-locals.el',

  // Dev containers and shells
  '.devcontainer',
  '.devcontainer.json',
  '.envrc',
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

const names = new Set(NAMES.map((n) => n.toLowerCase()));
const githubEntries = new Set(GITHUB_ENTRIES.map((n) => n.toLowerCase()));

// Git matches case-sensitively on Linux, but a .VSCODE folder is .vscode on Windows and macOS.
const anyCase = (name) => name.replace(/[a-z]/gi, (c) => `[${c.toLowerCase()}${c.toUpperCase()}]`);

/** Non-cone sparse-checkout patterns. The last matching line wins. */
export function patterns(allowed = []) {
  return [
    '/*',
    ...NAMES.map((n) => `!${anyCase(n)}`),
    ...EXTENSIONS.map((e) => `!*${anyCase(e)}`),
    // A symlink called .github is dropped, a real .github folder is kept.
    `!/${anyCase('.github')}`,
    `/${anyCase('.github')}/`,
    ...GITHUB_ENTRIES.map((n) => `!/${anyCase('.github')}/${anyCase(n)}`),
    ...allowed.map(literal),
  ];
}

/** The same decision as patterns(), made without git so each can check the other. */
export function isHeld(path, mode = '100644') {
  const parts = path.toLowerCase().split('/');
  if (parts.some((p) => names.has(p) || EXTENSIONS.some((e) => p.endsWith(e)))) return true;
  if (parts[0] !== '.github') return false;
  return parts.length === 1 ? mode === '120000' : githubEntries.has(parts[1]);
}

/** A pattern that matches exactly one path. */
export function literal(path) {
  return '/' + path.replace(/[\\*?[\]]/g, '\\$&').replace(/ $/, '\\ ');
}
