import { MongoBackend } from "@agendajs/mongo-backend";
import { Agenda } from "agenda";
import type { Db } from "mongodb";

export const AGENDA_CLIENT_NAME = {
  API: "api",
  WORKER: "worker",
} as const;

export type AgendaClientName = (typeof AGENDA_CLIENT_NAME)[keyof typeof AGENDA_CLIENT_NAME];

export function createAgendaClient(mongoUri: string, name: AgendaClientName, mongo?: Db): Agenda {
  return new Agenda({
    backend: mongo ? new MongoBackend({ mongo }) : new MongoBackend({ address: mongoUri }),
    name,
  });
}
