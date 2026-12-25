import { visible } from './text.js';

const MAX_ROWS = 12;

function table(rows, indent = '    ') {
  const widths = [];
  for (const row of rows) row.forEach((c, i) => (widths[i] = Math.max(widths[i] ?? 0, c.length)));
  return rows.map((row) => (indent + row.map((c, i) => (i === row.length - 1 ? c : c.padEnd(widths[i]))).join('   ')).trimEnd());
}

function capped(rows, t) {
  if (rows.length <= MAX_ROWS) return table(rows);
  return [...table(rows.slice(0, MAX_ROWS)), `    ${t.more(rows.length - MAX_ROWS)}`];
}

// .claude/skills/a.md and .claude/agents/b.md become one ".claude/" line.
function groupByRoot(files) {
  const groups = new Map();
  for (const f of files) {
    const parts = f.path.split('/');
    const at = parts.findIndex((p, i) => i < parts.length - 1 && p.startsWith('.') && !/^\.github$/i.test(p));
    const key = at === -1 ? f.path : parts.slice(0, at + 1).join('/') + '/';
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  return groups;
}

const quote = (p) => (/^[\w./\\:@+-]+$/.test(p) ? p : `"${p}"`);

export function report(info, dir, t, { title }) {
  const out = ['', title];
  const { held, leaked, allowed, install, submodules } = info;

  if (leaked.length) out.push('', `  ✗ ${t.leaked}`, ...leaked.map((p) => `    ${visible(p)}`));
  out.push(`  ${held.length ? t.held(held.length) : t.none}`);

  const active = held.filter((f) => f.commands.length);
  if (active.length) {
    const rows = active.flatMap((f) =>
      f.commands.map((c, i) => [i ? '' : visible(f.path), t.when[c.when], visible(c.command, 90)]),
    );
    out.push('', `  ${t.wouldRun}`, ...capped(rows, t));
  }

  const notes = (f) => [f.hidden && t.hidden(f.hidden), f.unreadable && t.unreadable].filter(Boolean).join(', ');
  const noted = held.filter((f) => notes(f)).map((f) => [visible(f.path), notes(f)]);
  if (noted.length) out.push('', ...capped(noted, t).map((l) => l.replace(/^ {4}/, '  ! ')));

  const quiet = held.filter((f) => !f.commands.length && !notes(f));
  if (quiet.length) {
    const rows = [...groupByRoot(quiet)].map(([key, files]) => [visible(key), files.length > 1 ? t.files(files.length) : '']);
    out.push('', `  ${t.others}`, ...capped(rows, t));
  }

  if (install.length) {
    const rows = install.map((s) => [visible(s.path), s.name, visible(s.command, 90)]);
    out.push('', `  ${t.install}`, ...capped(rows, t), `    ${t.installTip}`);
  }
  if (submodules.length) out.push('', `  ${t.submodules(submodules.length)}`);
  if (allowed.length) {
    out.push('', `  ${t.allowedList}`, ...table(allowed.map((a) => [visible(a.path), a.changed ? `! ${t.changed}` : ''])));
  }

  if (held.length) {
    // Never suggest a command built from a path that needed cleaning up.
    const sample = [...active, ...held].find((f) => /^[\w./ @+-]+$/.test(f.path));
    if (sample) {
      const rows = [
        [t.look, `npx safe-to-open show ${quote(dir)} ${quote(sample.path)}`],
        [t.open, `npx safe-to-open allow ${quote(dir)} ${quote(sample.path)}`],
      ];
      out.push('', ...table(rows, '  '));
    }
  }
  out.push('', `  ${t.limit}`, '');
  return out.join('\n');
}
