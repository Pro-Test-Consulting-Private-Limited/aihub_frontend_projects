export type HelpArticle = { slug: string; title: string; summary: string; body: string; permission?: string };

/** Help articles, written in markdown. */
export const HELP_ARTICLES: HelpArticle[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    summary: "Create a project, connect Jira, record a journey and invite your team.",
    body: `## Getting started

1. **Create a project.** Open **Projects** and choose **New project**. Each project belongs to one domain.
2. **Connect Jira.** Open **Integrations** and connect your Jira site so tickets can be mapped to screens.
3. **Record a journey.** Open **App Atlas**, enter the address of your application and record the steps a user takes.
4. **Invite a teammate.** Open **Settings**, then **Members**, and send an invitation.

The **Getting started** checklist on the home page tracks these steps for you.`,
  },
  {
    slug: "projects-and-domains",
    title: "Projects and domains",
    summary: "How projects, domains and canvases fit together.",
    body: `## Projects and domains

Your workspace is the company account. Inside it, each **project** belongs to one **domain**, such as Information Technology or Finance.

A project holds canvases, recordings and test cases. The workspace is always the one you signed in to, so projects do not ask for a workspace.`,
    permission: "project.manage",
  },
  {
    slug: "recording",
    title: "Recording a journey",
    summary: "Record user journeys in App Atlas.",
    body: `## Recording a journey

Open **App Atlas**, enter the address of the application and start recording. Click through the journey as a user would.

When you stop, the recording becomes a canvas with one node for each screen. You can map Jira tickets to the screens and generate test cases.`,
    permission: "canvas.record",
  },
  {
    slug: "sit",
    title: "System integration tests",
    summary: "Generate and review SIT cases from requirements.",
    body: `## System integration tests

From a canvas with mapped Jira tickets, generate system integration test cases. Review each case, adjust it if needed and export the workbook.`,
    permission: "sit.view",
  },
  {
    slug: "members-and-roles",
    title: "Members and roles",
    summary: "Invite people and choose what they can do.",
    body: `## Members and roles

Workspace administrators invite members from **Settings**, then **Members**.

The built-in roles are Owner, Admin, Analyst, Project Manager, Contributor and Viewer. Custom roles start as a copy of a built-in role. Use **View as role** to check what a role allows.`,
    permission: "workspace.admin",
  },
  {
    slug: "sign-in",
    title: "Sign-in methods",
    summary: "Email codes, Microsoft, Google, OpenID Connect and passwords.",
    body: `## Sign-in methods

Each workspace chooses its sign-in methods. Email one-time codes work before any provider is set up.

A new method must pass a test sign-in before it can be enforced. At least one method is always enabled.`,
    permission: "workspace.admin",
  },
  {
    slug: "models",
    title: "Models",
    summary: "Choose the model used by each feature.",
    body: `## Models

Models can come from the Pro-Test hosted service, a customer OpenAI-compatible endpoint, or your own provider key.

Run the fitment check before binding a model to SIT, clarification, test-suite generation or the API agent. A project binding overrides the workspace binding.`,
    permission: "models.view",
  },
  {
    slug: "usage-and-data-sharing",
    title: "Usage and data sharing",
    summary: "See usage and choose what is shared.",
    body: `## Usage and data sharing

**Usage** shows model tokens and recording minutes. The shared hosted model counts tokens against a fair-use quota. Customer models show an estimated cost from the price entered by the owner.

**Data sharing** has three levels. Level 0 is required. Level 1 shares a usage summary. Level 2 shares diagnostics. Each level shows an example payload and a log of what was sent.`,
  },
  {
    slug: "keyboard-shortcuts",
    title: "Keyboard shortcuts",
    summary: "Move around quickly with the keyboard.",
    body: `## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| \`?\` | Open help |
| \`Esc\` | Close a dialog or the tour |
| \`Tab\` | Move to the next control |
| \`Enter\` | Activate the focused control |`,
  },
];

export function searchArticles(articles: HelpArticle[], query: string): HelpArticle[] {
  const q = query.trim().toLowerCase();
  if (!q) return articles;
  return articles.filter((a) => `${a.title} ${a.summary} ${a.body}`.toLowerCase().includes(q));
}
