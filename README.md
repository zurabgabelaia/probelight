# Probelight

Watch Claude Code work, live, as a 3D galaxy around a black hole.

The folders you choose are the spiral arms, projects follow each other along them, and every file is a star (bigger
file = bigger star, recently changed = brighter). Each Claude chat is a probe that flies to the files it reads (white)
and edits (red), with a trail behind it. Subagents get their own probe. Test runs flash green or red.

![Probelight in action: probes fly between files, a project lights up, tests pass, and the camera passes the black hole](docs/demo.gif)

*A demo with made-up projects and files.*

Made by [Zurab Gabelaia](https://github.com/zurabgabelaia). An independent project for Claude Code, not made or endorsed by Anthropic.

## Install

You need [Node.js](https://nodejs.org) 18 or newer (`node --version` tells you) and a browser.

```
/plugin marketplace add zurabgabelaia/probelight
/plugin install probelight@probelight
```

Start a new chat, then type `/probelight:open`. The first time, it asks which folders hold your code.
Then work in any Claude Code chat and watch.

## Use it

| Type this | What happens |
|---|---|
| `/probelight:open` | Opens the galaxy in your browser |
| `/probelight:open C:\Code D:\Work` | Opens it with these folders instead |
| `/probelight:manage pause` | Stops logging until you say `resume` |
| `/probelight:manage clear` | Deletes the activity log |
| `/probelight:manage status` | Shows the address, the folders and whether logging is on |
| `/probelight:manage stop` | Stops the local server (it also stops by itself after 30 minutes without an open page) |

In the page: drag to orbit, right-drag to pan, wheel to zoom, click a star for its file, `/` to search, `L` to follow
an agent, `Tab` for the next agent, `S` for settings (colours, star size, brightness), `0` for the overview.

## What it records

Names only, only inside the folders you choose, and only on your computer: the time, the chat's id, the working folder, the tool,
the path of the file it points at, and a short label such as `git status` or `tests: pytest`. Never file contents,
command output, command arguments, search text or prompts. Nothing is recorded before you choose folders.
Details: [PRIVACY.md](PRIVACY.md).

A small script runs in the background on every tool call. It uses no tokens and Claude doesn't wait for it.

## If something is wrong

- **The page stays empty or nothing moves:** start a new chat after installing, and check `/probelight:manage status`.
- **"node" was not found:** install Node.js, then restart Claude Code.
- **It is slow:** press `S` and lower the dust, or turn the clouds and black hole off.
- **Get the newest version:** run `claude plugin marketplace update probelight`, then
  `claude plugin update probelight@probelight`, and start a new chat. Your folders and log are kept.
- **Remove it:** run `/probelight:manage stop`, then `/plugin uninstall probelight@probelight`.

Questions and bugs: open an issue in this repository. What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## Author's note

The ideas, decisions and direction behind Probelight are mine. I built it with [Claude Code](https://claude.com/claude-code), which wrote
most of the code.

## License

Open source under [Apache 2.0](LICENSE), copyright 2026 Zurab Gabelaia. You may use, read, change and share it, as long as you keep the
credit in [NOTICE](NOTICE). The name isn't part of the license, so please call your own version something else.
