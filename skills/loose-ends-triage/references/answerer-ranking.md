# How answerers are ranked

`who-can-answer` builds a list of people and ranks them by weight. The weights
are the app's opinion about who is most likely to know the answer, and they're
deliberately simple so a person can argue with them.

| Weight | Who | Why |
|---|---|---|
| 3 | The issue's assignee | They own the work. |
| 2 | The reporter | They wrote the issue and know its background. |
| 2 | Someone who commented on the issue | They've already engaged with it. |
| 2 | Someone who finished similar work | Same project and issue type, resolved in the last 180 days. They've done this kind of work before. |
| 1 | A teammate of the assignee | From the Teamwork Graph. The next person to ask when the assignee is away or overloaded. |

Two adjustments:

- **Workload.** The assignee's open items are counted through the Teamwork
  Graph. At 10 or more open items, the answer says so and suggests a teammate
  instead of just naming the assignee.
- **The asker is excluded.** The person who asked the question is never
  suggested as the one who can answer it.

If the graph can't be read on a site, the ranking falls back to the Jira
answers (assignee, reporter, commenters, similar work) and the answer says
the graph wasn't available. The Jira answers never depend on the graph.
