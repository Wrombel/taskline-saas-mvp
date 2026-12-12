import { config } from "#config";
import { logger } from "#http";
import { AGENDA_CLIENT_NAME, createAgendaClient } from "#infrastructure";
import { drainAgenda, observeAgendaEvents } from "#helpers";

let isShuttingDown = false;

const startup = (async () => {
  const agenda = createAgendaClient(config.db.mongoUri, AGENDA_CLIENT_NAME.WORKER);
  observeAgendaEvents(agenda);
  try {
    await agenda.start();
  } catch (error: unknown) {
    await agenda.stop().catch(() => undefined);
    throw error;
  }
  return agenda;
})();

const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info({ signal }, "Stopping Agenda worker");

  const agenda = await startup.catch(() => undefined);
  if (!agenda) return;

  try {
    const result = await drainAgenda(agenda, 25_000);
    if (result.timedOut) {
      logger.error({ running: result.running }, "Agenda worker shutdown timed out");
      await agenda.stop();
    }
    process.exitCode = result.timedOut ? 1 : 0;
  } catch (error: unknown) {
    logger.error({ err: error }, "Failed to stop Agenda worker cleanly");
    await agenda.stop().catch(() => undefined);
    process.exitCode = 1;
  }
};

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

startup
  .then(() => logger.info("Agenda worker started"))
  .catch((error: unknown) => {
    logger.fatal({ err: error }, "Failed to start Agenda worker");
    process.exitCode = 1;
  });
