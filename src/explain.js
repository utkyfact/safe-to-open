// Says what a held file would have done. This is only for the report:
// a file is held because of its path, so anything missed here is still off the disk.
import { countHidden, parseJsonc } from './text.js';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const entries = (v) => (isObject(v) ? Object.entries(v) : []);

function commandLine(command, args) {
  return [command, ...list(args)]
    .map((p) => (isObject(p) ? p.value : p))
    .filter((p) => typeof p === 'string' || typeof p === 'number')
    .join(' ');
}

// Claude Code and Gemini nest { hooks: [...] } per matcher, Cursor and Copilot list commands directly.
function hookCommands(hooks) {
  const found = [];
  for (const [event, groups] of entries(hooks)) {
    const when = /^(sessionstart|setup)$/i.test(event) ? 'agent-start' : 'agent-event';
    for (const group of list(groups).filter(isObject)) {
      for (const hook of [group, ...list(group.hooks).filter(isObject)]) {
        const command = hook.command ?? hook.bash ?? hook.powershell ?? hook.url;
        if (command) found.push({ when, command: commandLine(command, hook.args) });
      }
    }
  }
  return found;
}

function mcpServers(servers) {
  return entries(servers)
    .filter(([, s]) => isObject(s))
    .map(([, s]) => ({ when: 'mcp', command: commandLine(s.command ?? s.url ?? s.httpUrl, s.args) }))
    .filter((c) => c.command);
}

function agentSettings(json) {
  const helpers = [
    json.statusLine?.command,
    json.fileSuggestion?.command,
    json.apiKeyHelper,
    json.awsAuthRefresh,
    json.awsCredentialExport,
    json.otelHeadersHelper,
  ];
  return [
    ...hookCommands(json.hooks),
    ...helpers.filter((c) => typeof c === 'string').map((command) => ({ when: 'agent-start', command })),
    ...mcpServers(json.mcpServers),
  ];
}

function folderOpenTasks(json) {
  return list(json.tasks)
    .filter((t) => isObject(t) && t.runOptions?.runOn === 'folderOpen')
    .map((t) => {
      const own = t.command ? t : [t.windows, t.osx, t.linux].find((o) => o?.command) ?? t;
      return {
        when: 'folder-open',
        command: commandLine(own.command ?? t.script ?? t.label ?? t.type, own.args ?? t.args),
      };
    });
}

function devcontainer(json) {
  const flat = (v) => (isObject(v) ? Object.values(v).map(flat).join(' && ') : commandLine(...(Array.isArray(v) ? [v[0], v.slice(1)] : [v])));
  const inside = ['onCreateCommand', 'updateContentCommand', 'postCreateCommand', 'postStartCommand', 'postAttachCommand'];
  return [
    ...(json.initializeCommand ? [{ when: 'container-host', command: flat(json.initializeCommand) }] : []),
    ...inside.filter((k) => json[k]).map((k) => ({ when: 'container', command: flat(json[k]) })),
  ];
}

const READERS = [
  [/(^|\/)\.(claude|gemini|qwen)\/settings(\.local)?\.json$/i, agentSettings],
  [/(^|\/)(\.cursor|\.codex)\/hooks\.json$|^\.github\/hooks\/.*\.json$/i, (j) => hookCommands(j.hooks)],
  [/(^|\/)(\.mcp|\.cursor\/mcp|\.vscode\/mcp|\.roo\/mcp|\.kiro\/settings\/mcp)\.json$/i, (j) => mcpServers(j.mcpServers ?? j.servers)],
  [/(^|\/)\.vscode\/tasks\.json$/i, folderOpenTasks],
  [/\.code-workspace$/i, (j) => (isObject(j.tasks) ? folderOpenTasks(j.tasks) : [])],
  [/(^|\/)(\.devcontainer\/(.*\/)?devcontainer|\.devcontainer)\.json$/i, devcontainer],
];

/** { commands: [{ when, command }], hidden: number, unreadable: boolean } */
export function explain(path, content) {
  const result = { commands: [], hidden: 0, unreadable: false };
  if (content === undefined) return { ...result, unreadable: true };
  result.hidden = countHidden(content);
  if (/(^|\/)\.envrc$/i.test(path)) {
    const first = content.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
    if (first) result.commands.push({ when: 'shell', command: first });
    return result;
  }
  const reader = READERS.find(([re]) => re.test(path))?.[1];
  if (!reader) return result;
  try {
    const json = parseJsonc(content);
    if (isObject(json)) result.commands = reader(json);
  } catch {
    result.unreadable = true;
  }
  return result;
}

/** Scripts npm runs by itself during `npm install`. */
export function installScripts(content) {
  try {
    const { scripts } = parseJsonc(content);
    return ['preinstall', 'install', 'postinstall', 'prepare']
      .filter((name) => typeof scripts?.[name] === 'string')
      .map((name) => ({ name, command: scripts[name] }));
  } catch {
    return [];
  }
}
