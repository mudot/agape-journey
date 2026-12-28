FROM python:3.11-slim
WORKDIR /srv/integrations/spiritual-service
COPY integrations/spiritual-service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY integrations/spiritual-service/service.py .
COPY lib/spiritual/bible-blivre.json /srv/lib/spiritual/bible-blivre.json
ENV BIBLE_CORPUS=/srv/lib/spiritual/bible-blivre.json
CMD ["python","service.py"]
