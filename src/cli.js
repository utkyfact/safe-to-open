import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { UserError } from './git.js';
import { messages } from './messages.js';
import { allow, clone, hold, inspect, parseTarget, read, refresh, requireGuarded } from './repo.js';
import { report } from './report.js';
import { visible, visibleBlock } from './text.js';

const OPTIONS = {
  branch: { type: 'string', short: 'b' },
  depth: { type: 'string' },
  lang: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
};

/** Exit codes: 0 done, 1 error, 2 wrong usage, 3 a file that should be held is on disk. */
export function main(argv) {
  let t = messages();
  try {
    const { values, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });
    t = messages(values.lang);
    if (values.version) {
      const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
      console.log(pkg.version);
      return 0;
    }
    if (values.help || !positionals.length) {
      console.log(t.help);
      return values.help ? 0 : 2;
    }
    if (values.depth !== undefined && !/^[1-9]\d*$/.test(values.depth)) throw new UserError('--depth needs a number');

    const [command, ...rest] = positionals;
    if (command === 'status' && rest.length === 1) return status(rest[0], t);
    if (command === 'show' && rest.length === 2) {
      console.log(visibleBlock(read(rest[0], rest[1])));
      return 0;
    }
    if ((command === 'allow' || command === 'hold') && rest.length >= 2) {
      const allowing = command === 'allow';
      const files = (allowing ? allow : hold)(rest[0], rest.slice(1));
      console.log((allowing ? t.opened : t.closed)(files.length));
      for (const p of files) console.log(`  ${visible(p)}`);
      return 0;
    }
    if (['status', 'show', 'allow', 'hold'].includes(command) || rest.length > 1) {
      console.error(t.usage);
      return 2;
    }

    const target = parseTarget(command);
    const dir = rest[0] ?? target.dir;
    clone(target.url, dir, { branch: values.branch ?? target.branch, depth: values.depth });
    const info = inspect(dir);
    console.log(report(info, dir, t, { title: `✓ ${t.cloned(visible(dir))}` }));
    return info.leaked.length ? 3 : 0;
  } catch (e) {
    if (e.code?.startsWith?.('ERR_PARSE_ARGS')) {
      console.error(`${visible(e.message)}\n${t.usage}`);
      return 2;
    }
    if (!(e instanceof UserError)) throw e;
    console.error(`safe-to-open: ${visibleBlock(e.message)}`);
    return 1;
  }
}

function status(dir, t) {
  requireGuarded(dir);
  refresh(dir);
  const info = inspect(dir);
  console.log(report(info, dir, t, { title: t.status(visible(dir)) }));
  return info.leaked.length ? 3 : 0;
}
