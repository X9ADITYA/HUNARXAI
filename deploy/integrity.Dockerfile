# The integrity service. Private: only the backend may reach it.
FROM python:3.12-slim
WORKDIR /app/integrity
COPY integrity/requirements.txt requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY contracts ../contracts
COPY integrity .
# Never LOCAL_RUNNER=true online: it would run students' code on this machine.
ENV PYTHONUNBUFFERED=1 INTEGRITY_MODE=real
# "::" because Railway's private network uses IPv6.
CMD ["sh", "-c", "exec uvicorn main:app --host ${HOST:-::} --port ${PORT:-8100}"]
