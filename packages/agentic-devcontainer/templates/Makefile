IMAGE ?= ghcr.io/mosgarage/agentic-devcontainer:latest
COMPOSE ?= docker compose -f .devcontainer/docker-compose.yml

.PHONY: up down logs build shell doctor

up:
	$(COMPOSE) up -d --build

down:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f --tail 100

build:
	docker buildx build --load -t $(IMAGE) .devcontainer

shell:
	$(COMPOSE) exec workspace bash

doctor:
	npx --yes @mosgarage/agentic-devcontainer doctor
