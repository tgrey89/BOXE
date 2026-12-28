# Build from the skill folder:   docker build -f server/Dockerfile -t boxe3d .
# Run (NVIDIA card):             docker run --gpus all -p 8000:8000 -v boxe3d:/data -e BOXE_URL=http://<pc-address>:8000 boxe3d
# Run without a card:            same line without --gpus all   (about 5 min for 5 s of video instead of 1 to 2)
FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg curl ca-certificates fonts-inter fonts-dejavu-core libgl1 libglib2.0-0 nodejs npm && rm -rf /var/lib/apt/lists/*
# torch 2.6: last version that both supports recent cards and still loads the 3D body model
RUN pip install --no-cache-dir "torch==2.6.0" "torchvision==0.21.0" "numpy<2.3" scipy pillow opencv-python-headless ultralytics ai-edge-litert anny fastapi uvicorn qrcode
WORKDIR /app
RUN npm init -y >/dev/null && npm install playwright three@0.128.0 && npx playwright install --with-deps chromium
ENV NODE_PATH=/app/node_modules BOXE_NLF=/models/nlf BOXE_MODELS=/models/2d BOXE_NLF_PY=/usr/local/bin/python BOXE_DATA=/data PYTHONUNBUFFERED=1
COPY . /app/boxe-3d
RUN mkdir -p $BOXE_NLF $BOXE_MODELS && curl -fL -o $BOXE_NLF/l.pt https://github.com/isarandi/nlf/releases/download/v0.3.2/nlf_l_multi_0.3.2.torchscript \
 && python /app/boxe-3d/scripts/nlf_patch.py $BOXE_NLF/l.pt $BOXE_NLF/l32.pt \
 && cd $BOXE_MODELS && python -c "from ultralytics import YOLO; [YOLO(n) for n in ('yolo11s-pose.pt','yolo11s-seg.pt','yolo11x-pose.pt','yolo11x-seg.pt')]"
EXPOSE 8000
CMD ["sh", "/app/boxe-3d/server/start.sh"]
