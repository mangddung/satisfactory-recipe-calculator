FROM python:3.12.9-slim-bookworm AS base

WORKDIR /app

COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/ backend/
COPY data-pipeline/ data-pipeline/

WORKDIR /app/backend

EXPOSE 5000

# prod: 일반 사용자(10001) + gunicorn. 코드는 root 소유라 쓰기는 plans 볼륨에만 가능
FROM base AS prod
RUN useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin app \
    && install -d -o app -g app data/plans
USER 10001:10001
# 파이프라인 잠금·아이콘 캐시가 프로세스 안 상태(app.py)라 워커는 1개, 동시 처리는 스레드로
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "1", "--threads", "8", "--no-control-socket", "app:app"]

# dev: 마지막 스테이지 = target 을 지정하지 않는 docker-compose.yml 이 쓰는 이미지
FROM base AS dev
CMD ["python", "app.py"]
