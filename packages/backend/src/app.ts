import express from "express";
import { Redis } from "ioredis";
import { pinoHttp } from "pino-http";
import cookieParser from "cookie-parser";
import { createExpressMiddleware } from "agendash";
import { logger } from "#logging";
import { AGENDA_CLIENT_NAME, connectDB, createAgendaClient } from "#infrastructure";
import { createIdentityModule } from "./modules/identity/index.js";
import { createTenantModule } from "./modules/tenant/index.js";
import { createRedisClient } from "#infrastructure";
import { globalErrorHandler } from "./http/index.js";
import { createSetSessionCookie } from "#helpers";
import { observeAgendaEvents } from "#helpers";
import type { MongoClient } from "mongodb";
import type { Agenda } from "agenda";
import type { Application } from "express";
import type { AppConfig } from "./config/env.js";
import type { IdentityModule } from "./modules/identity/index.js";
import type { TenantModule } from "./modules/tenant/index.js";
interface AppContext {
  app: Application;
  mongoClient: MongoClient;
  redisClient: Redis;
  agenda: Agenda;
  identityModule: IdentityModule;
  tenantModule: TenantModule;
}

export async function createApp(config: AppConfig): Promise<AppContext> {
  const mongoClient = await connectDB(config.db.mongoUri);
  const redisClient = await createRedisClient(config.db.redisUri);
  const agenda = createAgendaClient(config.db.mongoUri, AGENDA_CLIENT_NAME.API, mongoClient.db());
  observeAgendaEvents(agenda);
  await agenda.ready;

  const app = express();
  app.use(
    pinoHttp({
      logger: logger.child({ component: "http" }),
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
      customSuccessMessage: (req, res, ms) => `${req.method} ${req.url} → ${res.statusCode} (${ms} ms)`,
      customErrorMessage: (req, res) => `${req.method} ${req.url} → ${res.statusCode} failed`,
      autoLogging: { ignore: (req) => req.url?.startsWith("/agendash") ?? false },
    }),
  );
  app.use(cookieParser(config.cookie.secret));
  app.use(express.json());
  if (config.server.env !== "production") {
    await agenda.start(); // wymagane przez Agendash
    app.use("/agendash", createExpressMiddleware(agenda));
  }
  const setSessionCookie = createSetSessionCookie(config);
  const identityModule = createIdentityModule({
    mongoClient,
    redisClient,
    sessionConfig: config.session,
    setSessionCookie,
  });
  const tenantModule = createTenantModule({
    mongoClient,
    redisClient,
    authGuard: identityModule.authGuard,
    agenda,
  });

  app.use("/api/auth", identityModule.router);
  app.use("/api/tenant", tenantModule.router);
  app.use(globalErrorHandler); //globalErrorHandler must be the last one
  return { app, mongoClient, redisClient, agenda, identityModule, tenantModule };
}
