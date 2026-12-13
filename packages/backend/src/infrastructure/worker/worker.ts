import { config } from "#config";
import { logger } from "#logging";
import { AGENDA_CLIENT_NAME, AGENDA_JOB_NAME, connectDB, createAgendaClient } from "#infrastructure";
import { drainAgenda, observeAgendaEvents } from "#helpers";
import { MembershipId, MembershipIdSchema } from "@project/shared";
import { createMembershipRepository } from "../../modules/tenant/_repo/mongo-membership-repository.js";
import type { MembershipDb } from "../../modules/tenant/_persistence/membership.db.js";

let isShuttingDown = false;
const log = logger.child({ component: "agenda" });

const startup = (async () => {
  const mongoClient = await connectDB(config.db.mongoUri);
  const agenda = createAgendaClient(config.db.mongoUri, AGENDA_CLIENT_NAME.WORKER);
  observeAgendaEvents(agenda);
  const membershipsCollection = mongoClient.db().collection<MembershipDb>("memberships");
  const membershipRepository = createMembershipRepository({ membershipsCollection });
  agenda.define(AGENDA_JOB_NAME.INVITATION_TTL_REACHED, async (job) => {
    const parsedId = MembershipIdSchema.safeParse(job.attrs.data?.membershipId);
    if (!parsedId.success) throw new Error("Invalid membershipId in invitation expiry job payload.");
    const result = await membershipRepository.expireInvitation(MembershipId(parsedId.data), new Date());
    if (result.isErr()) throw result.error;
  });
  try {
    await agenda.start();
  } catch (error: unknown) {
    await agenda.stop().catch(() => undefined);
    await mongoClient.close();
    throw error;
  }
  return { agenda, mongoClient };
})();

const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  log.info({ signal }, "Stopping Agenda worker");

  const runtime = await startup.catch(() => undefined);
  if (!runtime) return;
  const { agenda, mongoClient } = runtime;

  try {
    const result = await drainAgenda(agenda, 25_000);
    if (result.timedOut) {
      log.error({ running: result.running }, "Agenda worker shutdown timed out");
      await agenda.stop();
    }
    process.exitCode = result.timedOut ? 1 : 0;
    await mongoClient.close();
  } catch (error: unknown) {
    log.error({ err: error }, "Failed to stop Agenda worker cleanly");
    await agenda.stop().catch(() => undefined);
    await mongoClient.close().catch(() => undefined);
    process.exitCode = 1;
  }
};

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

startup
  .then(() => log.info("Agenda worker started"))
  .catch((error: unknown) => {
    log.fatal({ err: error }, "Failed to start Agenda worker");
    process.exitCode = 1;
  });
