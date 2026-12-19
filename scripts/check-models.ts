import { modelCatalog, thinkingLevels } from "../src/shared/models.js";

type Entry = {
  id: string;
  supported_parameters: string[];
  reasoning?: { supported_efforts: string[]; default_effort: string };
  architecture: { output_modalities: string[] };
  created: number;
};

// Public by default. Pass OPENROUTER_API_KEY explicitly to check account availability.
const key = process.env.OPENROUTER_API_KEY;
const response = await fetch("https://openrouter.ai/api/v1/models" + (key ? "/user" : ""), {
  headers: key ? { Authorization: "Bearer " + key } : {},
  signal: AbortSignal.timeout(20000),
});
if (!response.ok) throw Error("Catalog request failed: " + response.status);
const { data }: { data: Entry[] } = await response.json();
const catalog = new Map(data.map((model) => [model.id, model]));
const eligible = (model: Entry) =>
  model.architecture.output_modalities.includes("text") && model.supported_parameters.includes("tools");
const failures: string[] = [];
for (const option of modelCatalog) {
  const remote = catalog.get(option.id);
  if (!remote || !eligible(remote)) {
    failures.push(option.id + " is unavailable for text and tools");
    continue;
  }
  const levels = thinkingLevels.filter((level) =>
    remote.reasoning?.supported_efforts.includes(level === "off" ? "none" : level),
  );
  if (
    levels.join() !== option.thinking.join() ||
    remote.reasoning?.default_effort !== option.defaultThinking
  ) {
    failures.push(option.id + " reasoning changed: " + JSON.stringify(remote.reasoning));
  }
}
const providers = new Set(modelCatalog.map((m) => m.id.split("/")[0]));
for (const provider of providers) {
  const latest = data
    .filter((m) => m.id.startsWith(provider + "/") && !m.id.includes(":") && eligible(m))
    .sort((a, b) => b.created - a.created)[0];
  if (latest && !modelCatalog.some((m) => m.id === latest.id)) console.warn("Review new release:", latest.id);
}
if (failures.length) throw Error(failures.join("\n"));
console.log("Verified", modelCatalog.length, "models across", providers.size, "providers.");
