# Contributing

The most useful contribution is a path this tool doesn't hold yet. It is usually one line.

## Add a path

**1. Check that it belongs.** A file or folder is held if a program on your machine picks it up from the repo *by itself*, when you open the folder or start a tool in it, and it can do one of these:

- run a command, or point the program at something to run
- give instructions to an AI agent

Files that only matter when you run something yourself, such as `Makefile` or `package.json`, don't belong here. Neither do files the project can't work without.

**2. Add the name to [src/rules.js](src/rules.js).**

| What it is | Where it goes |
|---|---|
| A file or folder name, such as `.newagent` | `NAMES` |
| A file ending, such as `.code-workspace` | `EXTENSIONS` |
| Something inside the top-level `.github` folder | `GITHUB_ENTRIES` |

Write the plain name, with no slashes or wildcards. It is matched at any depth and in any letter case. For a folder, everything inside it is held.

**3. Run the tests.** You need Node.js 20+ and git 2.35+. There is nothing to install.

```sh
npm test
```

Every entry in the three lists is tested automatically, so you don't have to write a test for it.

**4. Open a pull request** with a link to the tool's documentation that shows it reads this path on its own.

## Optional: explain what the file would do

Without this step the file is already held. The report just lists it without details.

To show the command it would run, add a reader to `READERS` in [src/explain.js](src/explain.js) and a case to `explains each kind of config` in [test/units.test.js](test/units.test.js). A reader gets the parsed JSON and returns `{ when, command }` items. The possible `when` values are in [src/messages.js](src/messages.js). A new one needs both English and Turkish text.

## Ground rules

- **No dependencies.** People should be able to read all of the code before trusting it.
- **Never run anything from the cloned repo**, and don't look for programs in it.
- **Treat all text from the repo as hostile.** Pass it through `visible()` or `visibleBlock()` before printing it.
- **Compare names with `isHeld()`**, not by hand. File systems treat more spellings as equal than you'd expect.
- **Never call a repo safe.** The tool only knows what it held.
- Test files must be harmless. Use `echo`, never real malware.

## Found a way around it?

If a repo can get a held file onto the disk, that's the most important kind of bug. Please don't open a public issue with the details. Use **Report a vulnerability** on the repo's Security tab.
