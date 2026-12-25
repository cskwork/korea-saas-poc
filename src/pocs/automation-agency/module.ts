import { seoulDateKey } from "@/core/format";
import { defineModule } from "@/core/modules/define";
import { schema } from "./db/schema";
import { seedAutomationAgency } from "./db/seed";

export const automationAgency = defineModule({
  id: "automation-agency",
  schema,
  seed: (db, workspaceId, now) => seedAutomationAgency(db, workspaceId, seoulDateKey(now)),
});
