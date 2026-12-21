---
name: open
description: Open the live 3D galaxy of the user's code, or change which folders it shows.
argument-hint: "[folder ...]"
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/galaxy.js" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/galaxy.js" *)
---

Folders the user gave (may be empty): $ARGUMENTS

Run this, adding each folder as a full path in its own double quotes (no folders given: add nothing):

`node "${CLAUDE_PLUGIN_ROOT}/scripts/galaxy.js" "${CLAUDE_PLUGIN_DATA}" open`

Then, by what it prints:

- `NEEDS_FOLDERS`: first run. Ask the user which folder or folders hold their code. Suggest the folder that contains the current project. Say that the galaxy records only file names and short command labels, only inside the folders they choose, and only on this computer. Run the command again with their answer.
- `OPEN`: tell the user the page is open and give the address. On a first run, add that activity shows up as Claude works in those folders.
- `PROBLEM`: tell the user what it says and how to fix it.
- `node` was not found: tell the user this plugin needs Node.js 18 or newer from https://nodejs.org, and that Claude Code must be restarted after installing it. Do not install it for them.

Do nothing else: do not read or change the user's files.
