import type { Agenda, DrainResult } from "agenda";
import { logger } from "#logging";

export const drainAgenda = async (agenda: Agenda, timeoutMs = 25_000): Promise<DrainResult> => {
  const result = await agenda.drain(timeoutMs);
  if (result.timedOut) logger.warn({ ...result }, "Agenda shutdown timed out");
  else logger.info({ completed: result.completed }, "Agenda jobs drained");
  return result;
};
