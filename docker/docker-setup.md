# checking worker

docker inspect -f '{{.State.Status}} restarts={{.RestartCount}}' (docker compose -f docker/docker-compose.yml ps -q worker); docker compose -f docker/docker-compose.yml logs worker --tail 5

# Worker is separate proccess

pnpm --filter @project/backend dev:worker
