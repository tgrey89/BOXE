#!/bin/sh
# Rebuilds the big files of the phone app that are not in the skill (network 42 MB, detector 12 MB, runtime 22 MB, 5 MB once compressed). usage: sh build.sh   -> site/ complete
# Needs: curl, npm, and a Python with torch 2.6, torchvision, onnx, onnxruntime (PY=..., e.g. the nlfenv of setup.sh + pip install onnx onnxruntime).
set -e; cd "$(dirname "$0")"; PY=${PY:-/root/nlfenv/bin/python}; SITE=../../../site; mkdir -p "$SITE/ort" "$SITE/model" build
[ -f build/nlf_s.torchscript ] || curl -fL -o build/nlf_s.torchscript https://github.com/isarandi/nlf/releases/download/v0.2.2/nlf_s_multi_0.2.2.torchscript
[ -f build/nlf_s.onnx ] || "$PY" export_nlf.py build/nlf_s.torchscript build/nlf_s.onnx
# detector of the bag and the ball: needs ultralytics, onnx, onnxruntime, onnxslim and the CLIP package, see export_det.py; then weights in 8 bits (12 MB)
[ -f build/det8.onnx ] || (cd build && ${PYD:-python3} ../export_det.py det.onnx && "$PY" ../slim.py det.onnx det8.onnx)
[ -d build/node_modules/onnxruntime-web ] || npm install --prefix build onnxruntime-web@1.22.0 three@0.128.0 onnxruntime-node@1.22.0
D=build/node_modules/onnxruntime-web/dist; cp $D/ort.webgpu.min.js $SITE/ort/ort.js; cp $D/ort-wasm-simd-threaded.jsep.mjs $SITE/ort/jsep.js; cp $D/ort-wasm-simd-threaded.jsep.wasm $SITE/ort/jsep.wasm
# pieces of 4 MB; if the printed sizes change, copy them into SIZES of site/lib/reseau/model.js
"$PY" pack.py $SITE build/det8.onnx build/nlf_s.onnx $SITE/ort/jsep.wasm
cp build/node_modules/three/build/three.min.js $SITE/three.min.js; ls -la $SITE $SITE/ort $SITE/model
