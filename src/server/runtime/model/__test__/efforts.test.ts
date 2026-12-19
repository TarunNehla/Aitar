import { expect, it } from "vitest";
import { createModels, getSupportedThinkingLevels } from "@earendil-works/pi-ai";
import { openrouterProvider } from "@earendil-works/pi-ai/providers/openrouter";
import { modelCatalog } from "../../../../shared/models.js";
import { routerEfforts } from "../efforts.js";

it("matches Pi's supported reasoning levels to the picker for each route", () => {
  const models = createModels();
  models.setProvider(openrouterProvider());
  const base = models.getModel("openrouter", "openrouter/auto")!;
  for (const option of modelCatalog) {
    const thinkingLevelMap = routerEfforts(option.id);
    expect(getSupportedThinkingLevels({ ...base, thinkingLevelMap })).toEqual(option.thinking);
    if (option.thinking.includes("off")) expect(thinkingLevelMap?.off).toBe("none");
  }
});
