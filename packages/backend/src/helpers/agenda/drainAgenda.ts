import type { Agenda, DrainResult } from "agenda";
import { logger } from "#logging";
const log = logger.child({ component: "agenda" });

export const drainAgenda = async (agenda: Agenda, timeoutMs = 25_000): Promise<DrainResult> => {
  const result = await agenda.drain(timeoutMs);
  if (result.timedOut) log.warn({ ...result }, "Agenda shutdown timed out");
  else log.info({ completed: result.completed }, "Agenda jobs drained");
  return result;
};
