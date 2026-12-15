# TikTok LIVE service (bot/tiktok_live.py). Separate from the Telegram bot: it never touches state/.
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt ./requirements.txt
COPY live/requirements.txt ./live/requirements.txt
RUN pip install --no-cache-dir -r live/requirements.txt
COPY bot ./bot
COPY live ./live
ENV PYTHONUNBUFFERED=1
CMD ["python", "-m", "bot.tiktok_live"]
