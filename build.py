import json,base64
from pathlib import Path
root=Path(__file__).resolve().parent
def text(name):return (root/name).read_text('utf8')
state=dict(books=[],cats=json.loads(text("categories.json")),version=1,rev=0,release="1.0")
src,covers={},{}
import io,zipfile,re,hashlib
from pathlib import Path
dest=root/'dist'
dest.mkdir(exist_ok=True)
def pack():
 folder=root/'node_modules/pdfjs-dist'
 buffer=io.BytesIO()
 with zipfile.ZipFile(buffer,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
  for p in ['build/pdf.min.mjs','build/pdf.worker.min.mjs','LICENSE']:
   z.write(folder/p,p)
  for d in ['cmaps','standard_fonts','wasm','iccs']:
   for p in sorted((folder/d).iterdir()):
    if p.is_file(): z.write(p,d+'/'+p.name)
  z.write(root/'node_modules/fflate/LICENSE','fflate/LICENSE')
 return base64.b64encode(buffer.getvalue()).decode()
def compact(x):
 return json.dumps(x,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
parts=['ui','library','store','shelf','editor','pdf','reader','backup','events']
js='\n'.join(text(f+'.js') for f in parts if (root/(f+'.js')).exists())
style='\n'.join(text(f+'.css') for f in ['shelf','dialogs','reader','small','changes'] if (root/(f+'.css')).exists())
reps=dict(HOLDINGS=compact(src),BOOKS=compact(state),ART=compact(covers),STYLES=style,PDFPACK=pack(),FFLATE=text('node_modules/fflate/umd/index.js'),SCRIPT=js)
s=text('shelf.html')
for key,v in reps.items():
 assert '</script' not in v.lower(),key
 s=s.replace('%%'+key+'%%',v)
assert not re.search(r'%%[A-Z]+%%',s)
(dest/'combined.js').write_text(js,'utf-8')
out=dest/'OpenShelf.html'
out.write_text(s+'\n','utf-8',newline='\n')
print(out.name,out.stat().st_size,hashlib.sha256(s.encode()).hexdigest()[:12])
