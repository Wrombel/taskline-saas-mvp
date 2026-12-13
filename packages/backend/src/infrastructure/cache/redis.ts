import { Redis } from "ioredis";
import { logger } from "#logging";

export async function createRedisClient(URL: string): Promise<Redis> {
  const redis = new Redis(URL || "redis://localhost:6379", {
    maxRetriesPerRequest: 3,
    enableOfflineQueue: false,
    commandTimeout: 500,
    lazyConnect: true,
  });

  redis.on("connect", () => {
    logger.info("Redis connected successfully");
  });

  redis.on("error", (err) => {
    logger.error({ err }, "Redis connection error");
  });

  await redis.connect(); // Jawne nawiązanie połączenia
  return redis;
}
