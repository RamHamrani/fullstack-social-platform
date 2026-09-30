FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 5000

# Create or upgrade the tables, make sure the 10 agents exist, then serve the API.
# The same image runs the agent worker with a different command (see docker-compose.yml).
CMD ["sh", "-c", "flask --app app init-db && flask --app app seed-agents && exec gunicorn --workers ${GUNICORN_WORKERS:-2} --bind 0.0.0.0:5000 --access-logfile - app:app"]
