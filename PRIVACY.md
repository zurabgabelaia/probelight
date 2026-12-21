# Privacy

Probelight sends nothing anywhere. It has no analytics, no accounts and no internet connections. (The page has one ordinary link, to its author on GitHub, which opens only if you click it.)

**Stored on your computer**, in the plugin's data folder (`~/.claude/plugins/data/`, exact path in `/probelight:manage status`):

- the folders you chose
- an activity log: time, chat id, subagent id and type, working folder, tool name, where the chat runs (terminal, VS Code or
  desktop), the path of the file or folder a tool points at, a short label (program name, for tools like `git` also the subcommand),
  and pass or fail for test runs

**Never stored:** file contents, command output, command arguments, search text, prompts or Claude's answers.
Activity outside the folders you chose is not recorded.

**Read but not stored:** names, sizes and modified times of the files in those folders, to draw the stars.
Files are not opened, unless you click Open, which shows one in your own text editor.

**Who can see it:** the page is served on `127.0.0.1`, which only your computer can reach, and the server refuses requests from other
websites. Other programs running on your computer could reach it.

**How long:** the log starts over at 5 MB and keeps one older file. `/probelight:manage clear` deletes it at any time,
and uninstalling the plugin deletes the whole data folder.
