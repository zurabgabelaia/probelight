---
name: manage
description: Check, pause, resume, clear or stop Probelight.
argument-hint: "status | pause | resume | clear | stop"
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/galaxy.js" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/galaxy.js" *)
---

The user asked for: $ARGUMENTS

Pick the one word that matches, `status` if nothing was given:

- `status`: is the page running, is logging on, which folders
- `pause` / `resume`: stop or restart logging
- `clear`: delete the activity log (only when the user asked for it)
- `stop`: stop the local server

Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/galaxy.js" "${CLAUDE_PLUGIN_DATA}" <word>` and tell the user the result in a sentence. Do nothing else.
