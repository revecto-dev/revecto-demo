import { DurableObject } from "cloudflare:workers";
import { nextBudget } from "./budget-core.js";

/** The daily request count. A reservation is never refunded. */
export class DailyBudget extends DurableObject {
  /** The storage get and put run atomically: the object accepts no other event between them. */
  async reserve(limit) {
    const today = new Date().toISOString().slice(0, 10);
    const { state, ok } = nextBudget(await this.ctx.storage.get("state"), today, limit);
    await this.ctx.storage.put("state", state);
    return { ok };
  }
}
