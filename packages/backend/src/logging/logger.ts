import pino from "pino";

export interface AppError extends Record<string, unknown> {
  readonly _tag: string;
  readonly message: string;
  readonly stack?: string;
}

export const isAppError = (err: unknown): err is AppError => {
  return typeof err === "object" && err !== null && "_tag" in err;
};

const getLogLevel = () => process.env.LOG_LEVEL || "info";
const isDev = () => (process.env.NODE_ENV || "development") !== "production";

export const logger = pino({
  level: getLogLevel(),
  redact: {
    paths: ["req.headers.cookie", "req.headers.authorization", 'res.headers["set-cookie"]'],
    censor: "[redacted]",
  },
  ...(isDev()
    ? {
        transport: {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "HH:MM:ss.l", // zamiast pełnej daty
            ignore: "pid,hostname,component,req,res,responseTime",
            messageFormat: "{if component}[{component}] {end}{msg}",
          },
        },
      }
    : {}),

  serializers: {
    err: (err: unknown) => {
      if (isAppError(err)) {
        const { _tag, ...rest } = err;
        return {
          type: _tag,
          ...rest,
        };
      }
      if (err instanceof Error) {
        return pino.stdSerializers.err(err);
      }

      return {
        raw: err,
        message: typeof err === "string" ? err : "Unknown error thrown",
      };
    },
    // tylko to, co potrzebne, bez nagłówków
    req: (req) => ({ id: req.id, method: req.method, url: req.url }),
    res: (res) => ({ statusCode: res.statusCode }),
  },
});
