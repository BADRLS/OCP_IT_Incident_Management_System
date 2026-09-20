FROM python:3.11-slim

WORKDIR /app

# build-essential is needed to compile a couple of wheels (spacy/bcrypt) on some platforms
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY requirement.txt .
# CPU-only torch wheel — the GPU build is several GB and unnecessary for this app's
# CPU-bound sentiment inference; installing it first keeps the download small and
# lets the next command reuse it instead of re-resolving a CUDA build.
RUN pip install --no-cache-dir --timeout 120 --retries 10 torch --index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir --timeout 120 --retries 10 -r requirement.txt

# Bake the NLP models into the image so the container starts fast and works
# without internet access at runtime (matches the fallback logic in app/ai.py).
RUN python -m spacy download en_core_web_sm
RUN python -c "\
from transformers import AutoTokenizer, AutoModelForSequenceClassification; \
AutoTokenizer.from_pretrained('cardiffnlp/twitter-roberta-base-sentiment-latest'); \
AutoModelForSequenceClassification.from_pretrained('cardiffnlp/twitter-roberta-base-sentiment-latest')"

COPY app ./app

RUN mkdir -p uploads

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
