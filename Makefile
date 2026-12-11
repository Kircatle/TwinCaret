.DEFAULT_GOAL := up
.PHONY: up frontend backend logs down

up:
	docker compose up --build --detach --wait
	@echo "TwinCaret — http://localhost:8080"

frontend:
	docker compose up --build --detach --wait frontend
	@echo "Фронтенд — http://localhost:8080"

backend:
	docker compose up --build --detach --wait backend
	@echo "Проверка API — http://localhost:8081/api/health"

logs:
	docker compose logs --follow

down:
	docker compose down
