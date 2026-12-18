import "server-only";
import { saveReferenceToLibrary, searchKnowledgeBase, searchScientificLiterature } from "./knowledge";
import { getPeriodizationPlan, getTeamContext, searchDrills } from "./team";
import type { ToolDef } from "./registry";

/**
 * Every tool, in a fixed order (the tool list is part of the cached prompt prefix).
 * Tools not allowed in the active context stay declared; the context policy refuses them.
 */
export const TOOLS: readonly ToolDef[] = [
  searchKnowledgeBase,
  searchScientificLiterature,
  saveReferenceToLibrary,
  getTeamContext,
  getPeriodizationPlan,
  searchDrills,
];
