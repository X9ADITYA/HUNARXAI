# The backend. Build from the repository root: it needs contracts/ as well.
FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY contracts contracts
COPY backend backend
WORKDIR /app/backend
ENV PYTHONUNBUFFERED=1 INTEGRITY_MODE=real UPLOAD_DIR=/data
# The host's proxy passes on the visitor's address, which the login limit counts by.
CMD ["sh", "-c", "alembic upgrade head && python scripts/seed_demo.py && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
