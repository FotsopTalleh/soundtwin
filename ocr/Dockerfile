FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OCR_HOST=0.0.0.0 OCR_PORT=8001
# OpenCV runtime libraries needed by rapidocr
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server.py .
# Download the PP-OCRv5 mobile models at build time so the container starts offline.
RUN python -c "import server" && useradd -r app && chown -R app /usr/local/lib/python3.12/site-packages/rapidocr
USER app
EXPOSE 8001
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8001/health')"
CMD ["python", "server.py"]
