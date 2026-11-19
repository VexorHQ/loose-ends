// Creates a small sample project with issues and comments so the Loose Ends
// board has something real to show. Uses the Jira REST API with an API token
// (basic auth), so it runs from any machine — no Forge needed.
//
// Usage:
//   ATLASSIAN_SITE=your-site.atlassian.net \
//   ATLASSIAN_EMAIL=you@example.com \
//   ATLASSIAN_API_TOKEN=your-token \
//   node scripts/seed-demo-data.js
//
// The project key is printed at the end. Delete the project when you're done
// with the demo; everything in it is clearly labelled as sample data.

const site = process.env.ATLASSIAN_SITE;
const email = process.env.ATLASSIAN_EMAIL;
const token = process.env.ATLASSIAN_API_TOKEN;

if (!site || !email || !token) {
  console.error(
    "Set ATLASSIAN_SITE, ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN first.\n" +
      "Create an API token at https://id.atlassian.com/manage-profile/security/api-tokens"
  );
  process.exit(1);
}

const base = `https://${site}`;
const auth = `Basic ${Buffer.from(`${email}:${token}`).toString("base64")}`;

async function call(path, method, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* the response wasn't JSON */
  }
  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
  }
  return json;
}

function adf(text) {
  return {
    type: "doc",
    version: 1,
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

const issues = [
  {
    summary: "Remove the old API key after the migration",
    type: "Task",
    comments: [
      "Migration is done, the old key is still live. Do we still need the old API key after the migration?",
      "The new key has been working in staging for two weeks.",
    ],
  },
  {
    summary: "Checkout page shows the wrong tax rate for EU orders",
    type: "Bug",
    comments: [
      "Waiting on the payments team for the new tax table. Blocked until then.",
      "Can someone from payments confirm the rates for Germany?",
    ],
  },
  {
    summary: "Add a retry button to the failed-payments screen",
    type: "Story",
    comments: [
      "Design is ready, starting implementation today.",
      "Merged. The retry uses the same idempotency key as the first attempt.",
    ],
  },
  {
    summary: "Upgrade the search index to the new schema",
    type: "Task",
    comments: [
      "Blocked by the search team — the new schema isn't deployed to production yet.",
    ],
  },
  {
    summary: "Weekly report email is missing the revenue chart",
    type: "Bug",
    comments: [
      "Found it — the chart service returned a 500 on Monday.",
      "Fixed and redeployed. The chart is back in this week's email.",
    ],
  },
];

async function main() {
  console.log("Creating sample project…");
  const project = await call("/rest/api/3/project", "POST", {
    key: "LOOSE",
    name: "Loose Ends demo",
    projectTypeKey: "software",
    projectTemplateKey: "com.pyxis.greenhopper.jira:gh-scrum-template",
    description: "Sample data for the Loose Ends demo. Safe to delete.",
    leadAccountId: await me(),
  });
  console.log(`Project ${project.key} created.`);

  for (const issue of issues) {
    const created = await call("/rest/api/3/issue", "POST", {
      fields: {
        project: { key: project.key },
        summary: issue.summary,
        issuetype: { name: issue.type },
        description: adf("Sample data for the Loose Ends demo."),
      },
    });
    console.log(`  ${created.key}: ${issue.summary}`);
    for (const comment of issue.comments) {
      await call(`/rest/api/3/issue/${created.key}/comment`, "POST", { body: adf(comment) });
    }
  }

  console.log(`\nDone. Open project ${project.key} in Jira and look at the Loose Ends page.`);
  console.log(`Expected: 4 open loose ends (2 questions, 2 blockers) — 1 on the API key issue, 2 on the tax issue, 1 on the search index issue.`);
  console.log(`The retry-button and report-email issues have no questions or blockers, so they should not appear.`);
  console.log(`Note: every comment here is posted by the same account (the API token user), so no question is ever "answered by reply" — a reply only counts when it comes from a different person.`);
}

async function me() {
  const user = await call("/rest/api/3/myself", "GET");
  return user.accountId;
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
