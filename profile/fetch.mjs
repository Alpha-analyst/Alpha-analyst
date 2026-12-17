// Reads public GitHub data for the profile cards and saves it to profile/data/github.json.
// Needs GITHUB_TOKEN. Without one it prints a message and exits cleanly.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(join(here, "config.json"), "utf8"));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log("No GITHUB_TOKEN set: skipping fetch. Cards will use sample data.");
  process.exit(0);
}

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "profile-cards" },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(JSON.stringify(body.errors || body));
  return body.data;
}

const now = new Date();
const from = new Date(now);
from.setUTCDate(from.getUTCDate() - 364);

const main = await gql(
  `query($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      followers { totalCount }
      repositories(ownerAffiliations: OWNER, privacy: PUBLIC) { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
      }
    }
  }`,
  { login: config.username, from: from.toISOString(), to: now.toISOString() }
);
const user = main.user;

// Stars and language sizes across all public, non-fork repos (paged).
let stars = 0;
const languages = {};
let cursor = null;
do {
  const page = await gql(
    `query($login: String!, $cursor: String) {
      user(login: $login) {
        repositories(ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, first: 100, after: $cursor) {
          pageInfo { hasNextPage endCursor }
          nodes {
            stargazerCount
            languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
              edges { size node { name color } }
            }
          }
        }
      }
    }`,
    { login: config.username, cursor }
  );
  const repos = page.user.repositories;
  for (const repo of repos.nodes) {
    stars += repo.stargazerCount;
    for (const edge of repo.languages.edges) {
      const l = (languages[edge.node.name] ||= { size: 0, color: edge.node.color || "#8b949e" });
      l.size += edge.size;
    }
  }
  cursor = repos.pageInfo.hasNextPage ? repos.pageInfo.endCursor : null;
} while (cursor);

const days = user.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
const data = {
  fetchedAt: now.toISOString(),
  sample: false,
  stats: {
    commits: user.contributionsCollection.totalCommitContributions + user.contributionsCollection.restrictedContributionsCount,
    prs: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars,
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount,
  },
  totalContributions: user.contributionsCollection.contributionCalendar.totalContributions,
  calendar: days.map((d) => ({ date: d.date, count: d.contributionCount })),
  languages: Object.entries(languages)
    .map(([name, v]) => ({ name, size: v.size, color: v.color }))
    .sort((a, b) => b.size - a.size),
};

await mkdir(join(here, "data"), { recursive: true });
await writeFile(join(here, "data", "github.json"), JSON.stringify(data, null, 2));
console.log(`Saved ${days.length} days, ${data.languages.length} languages, ${stars} stars.`);
