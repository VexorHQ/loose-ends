# Loose Ends — Codegeist 2026 submission draft

Do NOT submit this without the parent's confirmation (the parent asks Vexor
for a yes first). This file is the text to paste into the Devpost form, plus
the plan for the demo video.

## Devpost form

**Title:** Loose Ends

**Tagline:** The questions and blockers in your Jira comments that nobody ever
answered — in one place, with the person who can answer them.

**Category:** Apps for Software Teams

**Bonus prizes entered:**
- Best Agents — the Loose Ends Rovo agent, with the reusable
  `loose-ends-triage` skill and four actions it can call.
- Best app with Atlassian MCP — the `rovo:mcp` module exposes the same four
  tools, and this repo has an open-source `skill.md` at its root that tells
  any MCP client how to use them.
- Best apps with Teamwork Graph integration — the "who can answer" ranking
  reads teams, teammates, and workload from the Teamwork Graph, and falls
  back to Jira data when the graph can't be read.

**Description (paste into "Tell us about your project"):**

> On a busy team, someone writes "Do we still need the old API key after the
> migration?" on a ticket. Nobody replies. Three weeks later the ticket is
> closed, the question was never answered, and someone else opens a new ticket
> asking the same thing.
>
> Loose Ends is the view Jira doesn't have. It reads the comments on a
> project's issues and finds the loose ends: questions and "waiting on" notes
> that nobody but the person who asked has replied to. The project page lists
> them oldest first, with who asked, how long it's been waiting, and the issue
> it's on. The issue panel shows the open loose ends on the issue you're
> looking at. And a Rovo agent answers plain questions — "what questions are
> waiting for an answer?", "what's waiting on me?", "who can answer the
> question on PROJ-123?"
>
> For each loose end, the app suggests who can answer it: the assignee, the
> reporter, people who commented on the issue, people who finished similar
> work, and teammates of the assignee from the Teamwork Graph. It also says
> when the top candidate is carrying a lot of open work, so you ask a teammate
> instead.
>
> Three things the app refuses to do: it never writes to Jira (resolutions
> live in Forge storage on the site), it never invents a loose end, an answer,
> or a person (the numbers come from deterministic code; the agent only
> phrases what the code found), and it never calls the Forge LLM module — the
> Rovo agent provides the language, the app's own functions do the counting.
>
> The detection rule is a fixed heuristic, documented in the repo with
> examples, and a human can mark any item answered, not-a-question, or
> ignored. The app is honest about its limits: it scans the 50 most recently
> updated issues to keep API calls reasonable, and it says when a source
> couldn't be read instead of pretending the list is complete.

**How it meets the technology requirement:**

> A Forge app (Node.js 22) integrating Jira Cloud. It uses the Jira REST API
> (issues, comments, users, JQL search), a `rovo:agent` with four actions and
> a reusable `rovo:skill`, a `rovo:mcp` module exposing the same tools to
> external agents, and the Teamwork Graph API (curated queries for teams,
> team members, assigned work, work-item comments and goals) for the
> answerer ranking. UI is UI Kit (`jira:projectPage` + `jira:issuePanel`).
> Resolutions are stored in the Forge Key-Value Store (`@forge/kvs`).

**Installation / testing instructions (paste into the form):**

> 1. Install the app on a Jira Cloud site from the installation link
>    (Distribution → Sharing). Rovo needs a paid Jira plan — a Standard or
>    Premium trial works. The Teamwork Graph API is in Preview; without it
>    the app falls back to Jira data and says so.
> 2. Create sample data so the board has something to show:
>
>    ```sh
>    ATLASSIAN_SITE=your-site.atlassian.net \
>    ATLASSIAN_EMAIL=you@example.com \
>    ATLASSIAN_API_TOKEN=your-token \
>    node scripts/seed-demo-data.js
>    ```
>
>    This creates a project called "Loose Ends demo" with five issues. It
>    prints the project key. Expected: 4 open loose ends (2 questions,
>    2 blockers) — 1 on the API key issue, 2 on the tax issue, 1 on the
>    search index issue. The other two issues have no questions or blockers.
> 3. Open the project page "Loose Ends" — the board lists the four, oldest
>    first. Open any of the issues — the panel shows its loose ends.
> 4. Ask the Rovo agent: "What questions are waiting for an answer?" then
>    "Who can answer the question on LOOSE-2?" (the tax issue). Then mark
>    one answered from the board and watch it leave the list.
> 5. Run the unit tests: `npm test` (18 tests, all passing).
> 6. Delete the "Loose Ends demo" project when you're done.

**Repo:** https://github.com/VexorHQ/loose-ends (public)

**Installation link (Distribution → Sharing with anyone, Jira):**
https://developer.atlassian.com/console/install/5e2db530-f723-4d8b-9891-17c78bcc04a3?signature=AYABeL0zEheMsv6FIX0KjnFym44AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBT6c2MxHbPZVBL4m2u%2Fm1xwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJCw3iwCzQWLsZ6SFwIBEIA7UbwXEYRZSTNr3IPcu7G8lsW5KcIZj6GPP9BeQ5q7vbFzfDICWx%2BDKp2j4nOsBm537aWCNuit%2BbVLWUsAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgF4H0h4chqMdPKWLJ8uiSoUAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMI%2BQ0pr5TfJysFrZtAgEQgDvK9WuVb0%2FTjixYHeu7J3OXumnwQFR%2FXdmbl5GAIieG3LgLjlY0yGOhqtuX%2B6Ens2jhaCKGBs1FQkzqaQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAVVclbUn6lwt4MhLwGUKXMwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAz3tIuQLDQ5VLpmk3kCARCAO6xgeE%2BLJBkpASUX%2BPsB2IQABoPCFknkmcIpEawhrcv8uY7vKMeihRXY4ktsum6GY8SL4O5GFtqyS693AgAAAAAMAAAQAAAAAAAAAAAAAAAAAHP2wznjj9c4O97Ic5%2FrpbL%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJFZPeCfq3BGzxUISY5UCf%2Bzz0Pvcncszg09C7bjQKhlKLVNZuzmaX9wbTQ1vFfPPzSh6%2FYPaV9GTIDHru4qtFSdxE%3D&product=jira

**Demo video:** (public YouTube link — fill in after recording; under 5 minutes)

## Demo video storyboard (< 5 min)

Recorded on a real Jira Cloud site with the seeded demo project. One voice,
plain language, no music. Screen capture only — no face cam.

| Time | What you see | What I say |
|---|---|---|
| 0:00–0:25 | The demo project, a ticket with a question in the comments that got no reply. | "Here's a question someone asked on a ticket three weeks ago. Nobody replied. The ticket is about to close, and the question will die with it." |
| 0:25–1:15 | The Loose Ends project page. Four loose ends, oldest first. Click into one — full text, who asked, how long it's waited. | "Loose Ends is the view Jira doesn't have. It reads the comments and finds the questions and blockers nobody answered. Oldest first, because that's what needs attention." |
| 1:15–2:00 | The issue panel on one issue. | "The same list lives on the issue itself, so you see it while you're working, not just on a dashboard." |
| 2:00–3:15 | Rovo chat. "What questions are waiting for an answer?" — the agent lists them. "Who can answer the question on LOOSE-2?" — the agent names people and why, and notes the assignee is carrying a lot. | "You can also just ask. The agent doesn't guess — the numbers come from the code, and it says when it couldn't read something." |
| 3:15–4:00 | Mark one loose end answered from the board; it leaves the list. Then the MCP part: the same four tools in an MCP client, `skill.md` on screen briefly. | "A human decides what's done — the app never resolves anything on its own. And the same four tools are available over MCP, so other agents can use them too." |
| 4:00–4:30 | The repo: `src/logic.js` (the detection rule), the tests running, `npm test` → 18 passing. | "The detection rule is one file, tested, and written down with examples. It's a heuristic, and the app says so." |

Keep it under 5 minutes. Cut anything that repeats itself. If a take sounds
like a press release, redo it in plainer words.

## Pre-submit checklist

- [x] `forge register` done — real app id in `manifest.yml` (currently a placeholder)
- [x] `forge deploy -e production` done
- [x] Installation link created (Distribution → Sharing, Jira, NOT "Sharing within organization")
- [x] App installed on a demo Jira site with the seeded project
- [ ] Demo video recorded, uploaded to YouTube (public), link in the form
- [x] Repo public on GitHub under Vexor, with README + `skill.md` + LICENSE
- [ ] Devpost form filled from this file, category + bonuses selected
- [ ] Parent confirmed; Vexor said yes to submitting
