import type { Agenda } from "agenda";
import { logger } from "#logging";

export const observeAgendaEvents = (agenda: Agenda): void => {
  agenda.on("error", (error) => logger.error({ err: error }, "Agenda runtime error"));
  agenda.on("fail", (error, job) =>
    logger.error({ err: error, jobName: job.attrs.name, jobId: job.attrs._id }, "Agenda job failed"),
  );
  agenda.on("success", (job) => logger.info({ jobName: job.attrs.name, jobId: job.attrs._id }, "Agenda job completed"));
};
