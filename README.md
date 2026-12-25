# safe-to-open

**`git clone`, but nothing in the repo runs by itself.**

Opening a folder can run code: editor tasks, AI agent hooks, MCP servers. `safe-to-open` clones a repo without writing those files to your disk. You look at them first and allow the ones you want.

![Terminal: npx safe-to-open someone/take-home clones the repo and reports that 3 files were not written to disk. .claude/settings.json and .vscode/tasks.json could have run node .github/setup.js by itself, and CLAUDE.md has 2 invisible characters.](docs/demo.gif)

- **It doesn't guess.** Scanners try to tell good config from bad. This holds all of it, so there is nothing to outsmart with obfuscated code.
- **It still works after `git pull`.** If a repo you already cloned gets compromised later, newly added auto-run files stay off your disk too.
- **Your repo stays normal.** `git status` is clean, and you can commit, merge and push. Held files stay in the repo's history untouched.
- **No dependencies, no build step, no server.** Plain JavaScript you can read in a few minutes.

## Use

Needs Node.js 20+ and git 2.35+.

```sh
npx safe-to-open owner/repo                     # or a GitHub link, or any git URL
npx safe-to-open owner/repo my-folder -b dev --depth 1

npx safe-to-open status my-folder               # what is held, what you allowed
npx safe-to-open show my-folder CLAUDE.md       # print a held file, invisible characters shown as codes
npx safe-to-open allow my-folder CLAUDE.md      # write it to disk
npx safe-to-open hold my-folder CLAUDE.md       # take it off the disk again
```

**Run it from outside the cloned folder**, as above. Inside an untrusted folder, `npx` can pick up a fake `safe-to-open` that the repo ships. If you use it often, install it once with `npm install -g safe-to-open` and leave out `npx`.

If a file you allowed changes in a later pull, the new version is written to disk. `status` marks it as changed, and `hold` takes it off again.

Messages are in English or Turkish, following your system language. Use `--lang en` or `--lang tr` to choose.

## What is held

| | |
|---|---|
| AI agent settings, hooks, MCP servers | `.claude` `.cursor` `.gemini` `.codex` `.mcp.json` `.windsurf` `.kiro` and others |
| AI agent instructions | `CLAUDE.md` `AGENTS.md` `GEMINI.md` `.cursorrules` `.github/copilot-instructions.md` and others |
| Editors | `.vscode` `.idea` `.zed` `*.code-workspace` `.vimrc` and others |
| Dev containers, direnv, mise | `.devcontainer` `.envrc` `mise.toml` and others |

At any depth, in any letter case, with lookalike letters that macOS treats as the same name, and also when the name is a symlink. The full list is in [src/rules.js](src/rules.js). Missing a tool? [Adding it](CONTRIBUTING.md) is one line.

## What it does not protect you from

- **Anything you run yourself:** `npm install`, `npm start`, `make`, tests. Install scripts are listed as a warning, not blocked.
- **Malicious source code.** It is not scanned.
- **Submodules.** They are not downloaded. If you fetch them, they are not protected.
- **Turning it off.** `git sparse-checkout disable` writes every held file to disk.
- **Merge conflicts in a held file.** If you changed one yourself and it conflicts, git writes it to disk.

For code you really don't trust, use a virtual machine.

## How it works

It clones with `--no-checkout`, tells git's own [sparse checkout](https://git-scm.com/docs/git-sparse-checkout) to skip the paths above, and only then writes the files. The setting lives in the clone's `.git` folder, which the repo's author can't change, so it applies to every later checkout and pull. Afterwards it checks that no held file ended up on disk.

## License

MIT
