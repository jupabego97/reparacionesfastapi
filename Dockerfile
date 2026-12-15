FROM node:22-bookworm-slim AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app app
COPY --from=ui /ui/dist dist
RUN mkdir -p logs && chown 65534 logs
USER 65534
CMD ["sh", "-c", "exec uvicorn --no-access-log app.socket_app:socket_app --host 0.0.0.0 --port ${PORT:-8080}"]
