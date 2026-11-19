---
name: loose-ends
description: Find the questions and blockers in Jira comments that never got an answer, and say who can answer them.
---

# Loose Ends — MCP tools

Loose Ends is a Forge app for Jira. It reads the comments on a project's
issues and finds the loose ends: questions and "waiting on" notes that nobody
but the asker has replied to. These tools are the same ones the Rovo agent
uses, exposed through the Atlassian MCP server.

## Tools

### list-loose-ends

Lists the open loose ends in a project.

- `projectKey` (string, optional) — Jira project key, e.g. `PROJ`. Uses the
  project on screen when empty.
- `assignee` (string, optional) — only loose ends asked by, or waiting on,
  this person. A name or an email.
- `maxResults` (integer, optional) — default 25, max 100.

Returns the project key, a summary (open count, questions, blockers, oldest
wait), and the loose ends: id, issue key, summary, status, kind
(`question` or `blocker`), snippet, who asked, when, and waiting days.

### question-detail

Full context for one loose end.

- `looseEndId` (string, required) — the id from `list-loose-ends`, shaped
  like `PROJ-123:456`.

Returns the loose end, the issue (key, summary, status, assignee), and the
comment thread on that issue.

### who-can-answer

Who is most likely able to answer one loose end.

- `looseEndId` (string, required).

Returns the loose end and up to five people, ranked: the assignee first, then
the reporter, people who commented on the issue, people who finished similar
work, and teammates of the assignee (from the Teamwork Graph). Includes a note
when the top candidate is carrying a lot of open work, and when the graph
couldn't be read.

### resolve-loose-end

Marks a loose end answered, not-a-question, or ignored. Only call this when
the user says so — never resolve on your own.

- `looseEndId` (string, required).
- `resolution` (string, required) — one of `answered`, `not-a-question`,
  `ignored`.

## What "open" means

A loose end is open when nobody but the person who asked it has commented
after it in the same issue. A stored resolution (from this tool or the Jira
UI) always wins. The detection rule is a fixed heuristic in the app's code,
documented in the repo at `skills/loose-ends-triage/references/detection-rule.md`.

## Permissions

Every read runs as the person using the app, so a tool only ever returns loose
ends from issues that person can already open. The app never writes to Jira;
resolutions are stored in Forge storage on the site.
