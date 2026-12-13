import type { Agenda } from "agenda";
import { logger } from "#logging";
const log = logger.child({ component: "agenda" });

export const observeAgendaEvents = (agenda: Agenda): void => {
  agenda.on("error", (error) => log.error({ err: error }, "Agenda runtime error"));
  agenda.on("fail", (error, job) =>
    log.error({ err: error, jobName: job.attrs.name, jobId: job.attrs._id }, "Agenda job failed"),
  );
  agenda.on("success", (job) => log.info({ jobName: job.attrs.name, jobId: job.attrs._id }, "Agenda job completed"));
};
