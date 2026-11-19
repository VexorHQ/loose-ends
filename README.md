# Loose Ends

A Jira app that finds the questions and blockers in your comments that nobody
ever answered.

## The problem

On a busy team, a developer writes "Do we still need the old API key after
the migration?" on a ticket. Nobody replies. Three weeks later the ticket is
closed, the question was never answered, and someone else opens a new ticket
asking the same thing. Jira has no view for that. Loose Ends is that view.

## What it does

- **A project page** that lists every open question and blocker across the
  project, oldest first, with who asked it, how long it's been waiting, and
  the issue it's on.
- **An issue panel** showing the open loose ends on the issue you're looking at.
- **A Rovo agent** you can ask in plain language: "what questions are waiting
  for an answer?", "what's waiting on me?", "who can answer the question on
  PROJ-123?"
- **MCP tools** exposing the same four capabilities to other agents (see
  `skill.md`).

## What counts as a loose end

A comment that asks a question (it contains a `?`, or it starts with "Can /
Could / Would / Should / Will" + "you / someone / anyone / somebody / we")
or says the work is waiting on someone ("waiting on", "blocked by", "stuck
on", "pending", …). It's open when nobody but the person who wrote it has
replied — a comment that asks a new question doesn't count as a reply to the
old one. The full rule, with examples, is in
`skills/loose-ends-triage/references/detection-rule.md`.

A human can mark any item answered, not-a-question, or ignored. That decision
is stored in Forge storage on the site; the app never writes to Jira issues or
edits comments.

## Who can answer it

For each loose end, the app suggests up to five people, ranked: the assignee,
the reporter, people who commented on the issue, people who finished similar
work (same project and issue type, done in the last 180 days), and teammates
of the assignee, found through the Teamwork Graph. It also says when the top
candidate is carrying a lot of open work. If the graph can't be read on your
site, the Jira answers still work and the app says so. See
`skills/loose-ends-triage/references/answerer-ranking.md`.

## Install

Requires a Jira Cloud site. Rovo needs a paid Jira plan (Standard or Premium;
a trial works). The Teamwork Graph API is in Preview — without it, the app
falls back to Jira data and says so.

```sh
npm install
forge deploy -e production
forge install
```

Then open a project page or an issue, or ask the Rovo agent.

## Try it with sample data

The app needs comments to be useful. `scripts/seed-demo-data.js` creates a
sample project with issues and comments that include unanswered questions and
blockers, so you can see the board fill up:

```sh
ATLASSIAN_SITE=your-site.atlassian.net \
ATLASSIAN_EMAIL=you@example.com \
ATLASSIAN_API_TOKEN=your-token \
node scripts/seed-demo-data.js
```

It prints the project key when it's done. The token needs permission to create
projects and issues on your site. The seed data is clearly labelled
("Sample data for the Loose Ends demo") and can be deleted like any other
project.

## Tests

```sh
npm test
```

The detection rule, the snippet logic and the answerer ranking are pure
functions in `src/logic.js`, covered by `tests/logic.test.js`. The Jira,
Teamwork Graph and storage helpers are thin wrappers over Forge APIs and are
tested by running the app, not by unit tests.

## Limits, stated plainly

- Detection is a heuristic. It will miss questions phrased in unusual ways
  and occasionally flag a comment that isn't really a question. A human still
  decides what counts — that's why every item can be marked not-a-question.
- The board scans the 50 most recently updated issues (25 for the agent) to
  keep the number of API calls reasonable. A question on an issue nobody has
  touched in months won't show until the issue is updated.
- The app never writes to Jira, so it can't nudge anyone. It shows you what's
  waiting; the follow-up is yours.

## Layout

```
manifest.yml            Forge modules, scopes, functions
src/logic.js            Pure detection + ranking (no Forge, no network)
src/jira.js             Jira REST helpers (as the user)
src/twg.js              Teamwork Graph client
src/store.js            Forge storage for resolutions
src/index.js            Rovo actions + UI resolver
src/frontend/index.jsx  Project page + issue panel (UI Kit)
prompts/agent-prompt.md Rovo agent prompt
skills/                 Reusable Rovo skill + references
skill.md                Open-source skill file for the MCP bonus
scripts/                Demo data seeder
tests/                  Unit tests for logic.js
```

Built for Codegeist 2026 by Vexor. Apache-2.0.
