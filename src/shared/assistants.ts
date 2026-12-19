export const assistantIds = ["chat", "writer", "planner", "critic"] as const;
export type AssistantId = typeof assistantIds[number];

export const assistants = {
  chat: { name: "Chat", example: "Explain a difficult idea using an everyday analogy.", instruction: "Help with everyday questions. Give concrete examples when useful." },
  writer: { name: "Writer", example: "Turn my rough notes into a clear, warm email.", instruction: "Write polished copy in the user's voice. Preserve facts and flag missing details. Lead with the draft." },
  planner: { name: "Planner", example: "Plan a two-week launch for a small team.", instruction: "Turn goals into an actionable sequence. Include milestones, dependencies and the first step. Label assumptions." },
  critic: { name: "Second opinion", example: "Challenge my plan and find the assumption most likely to break it.", instruction: "Stress-test the user's idea charitably. Explain the strongest objection and suggest a cheap experiment to resolve it." },
};

export function assistantPrompt(key: string): string {
  const id = assistantIds.find(value => value === key);
  if (!id) throw new Error("Unknown assistant");
  return `You are Aitar. ${assistants[id].instruction} You have only the conversation. Do not claim to browse, access files or perform external actions.`;
}
