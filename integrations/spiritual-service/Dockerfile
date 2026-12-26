FROM python:3.11-slim
WORKDIR /srv/integrations/spiritual-service
COPY integrations/spiritual-service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY integrations/spiritual-service/service.py .
COPY lib/spiritual/bible-arc1911.json /srv/lib/spiritual/bible-arc1911.json
ENV BIBLE_CORPUS=/srv/lib/spiritual/bible-arc1911.json
CMD ["uvicorn","service:app","--host","0.0.0.0","--port","8080","--no-access-log"]
