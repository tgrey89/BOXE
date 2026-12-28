#!/bin/sh
# Python >= 3.10, ffmpeg and node required. GPU not needed.
pip install numpy scipy opencv-python-headless ultralytics ai-edge-litert anny torch
npm install playwright three@0.128.0 && npx playwright install chromium
# YOLO11x-pose / -seg weights are downloaded by ultralytics into $BOXE_MODELS (default ~/.cache/boxe3d);
# the MediaPipe landmark model is taken from the mediapipe wheel on first run.
# Direct 3D body estimate (NLF, github.com/isarandi/nlf, weights for NON-COMMERCIAL research use): separate environment, older torch.
export BOXE_NLF=${BOXE_NLF:-/root/models/nlf}; mkdir -p "$BOXE_NLF"
python3 -m venv /root/nlfenv && /root/nlfenv/bin/pip install "torch==2.6.0" "torchvision==0.21.0" "numpy<2.3" opencv-python-headless
[ -f "$BOXE_NLF/l32.pt" ] || { curl -L -o "$BOXE_NLF/l.pt" https://github.com/isarandi/nlf/releases/download/v0.3.2/nlf_l_multi_0.3.2.torchscript && python3 scripts/nlf_patch.py "$BOXE_NLF/l.pt" "$BOXE_NLF/l32.pt"; }
