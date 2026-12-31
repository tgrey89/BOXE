"""usage: python pack.py site detector8.onnx nlf_s.onnx jsep.wasm  -> site/model/{w,d,n}<i>.wasm (4 MB pieces, so that a cut connection loses little) and the sizes to put in lib/reseau/model.js"""
import sys,gzip,os,json
site,d,n,w=sys.argv[1:];P=4<<20;S={}
for k,b in (('w',gzip.compress(open(w,'rb').read(),9,mtime=0)),('d',open(d,'rb').read()),('n',open(n,'rb').read())):
    S[k]=[]
    for i in range(0,len(b),P): q=b[i:i+P];open(f'{site}/model/{k}{i//P}.wasm','wb').write(q);S[k].append(len(q))
print(json.dumps(S))
