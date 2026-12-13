import { MongoBackend } from "@agendajs/mongo-backend";
import { Agenda } from "agenda";
import type { Db } from "mongodb";

export const AGENDA_CLIENT_NAME = {
  API: "api",
  WORKER: "worker",
} as const;

export const AGENDA_JOB_NAME = {
  INVITATION_TTL_REACHED: "tenant.invitation-ttl-reached",
} as const;

export type AgendaJobName = (typeof AGENDA_JOB_NAME)[keyof typeof AGENDA_JOB_NAME];

export type AgendaClientName = (typeof AGENDA_CLIENT_NAME)[keyof typeof AGENDA_CLIENT_NAME];

export function createAgendaClient(mongoUri: string, name: AgendaClientName, mongo?: Db): Agenda {
  return new Agenda({
    backend: mongo ? new MongoBackend({ mongo }) : new MongoBackend({ address: mongoUri }),
    name,
  });
}
