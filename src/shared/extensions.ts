export const extensionIds = ["web", "wiki", "github", "team"] as const;
export type Extension = (typeof extensionIds)[number];
export const catalogue = {
  web: {
    label: "Web search",
    hint: "Send this question to OpenRouter with Exa search. Extra usage applies.",
  },
  wiki: { label: "Wikipedia", hint: "Search English Wikipedia using this message as the query." },
  github: {
    label: "GitHub",
    hint: "Include names, visibility and branches of up to 40 repositories from linked installations.",
  },
  team: {
    label: "Agent team",
    hint: "Run a planner and a reviewer in parallel, then combine their advice. Extra usage applies.",
  },
};
export type Finding = { label: string; summary: string; links: { url: string; title: string }[] };
