"""图书馆 · Windows desktop companion. Only accepts requests from its own launch."""
from __future__ import annotations
import base64, hmac, json, os, secrets, shutil, subprocess, sys, tempfile, threading, time, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import uuid
sys.dont_write_bytecode=True
from providers import DIR, LOCAL, NO_WINDOW, find_codex, find_dsh, login_state, chat_codex, chat_dsh
LIB=Path(__file__).absolute().parent.parent
HOME=Path(os.environ.get('STUDY_TEST_HOME',LOCAL/'StudyDesk'/'Data'))
HOME.mkdir(parents=True,exist_ok=True)
SECRET=secrets.token_urlsafe(32)
last_ping=time.monotonic()
jobs={}
native_lock=threading.Lock()
access=None

def picture(s):
    if not isinstance(s,str) or not s.startswith(('data:image/jpeg;base64,','data:image/png;base64,')):
        raise ValueError('选区图片无法读取。')
    raw=base64.b64decode(s.split(',',1)[1],validate=True)
    if len(raw)>6000000 or not raw.startswith((b'\xff\xd8\xff',b'\x89PNG\r\n\x1a\n')):raise ValueError('选区图片过大或格式不支持。')
    return raw

def local_ocr(image):
    text=(DIR/'ocr.ps1').read_text('utf8').splitlines()
    command='$Image=$env:STUDY_IMAGE\n'+'\n'.join(text[1:])
    with tempfile.TemporaryDirectory(prefix='Study-OCR-') as d:
        p=Path(d)/'page.png';p.write_bytes(picture(image))
        result=subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-Command',command],
            env={**os.environ,'STUDY_IMAGE':str(p)},creationflags=NO_WINDOW,capture_output=True,timeout=22)
        content=result.stdout.decode('utf8','replace').strip()
        if result.returncode or not content:raise ValueError('本机 OCR 没有读出可靠文字。请选中原文、手动补充信息或切到 Codex 看原图。')
        return content[:15000]

def ask(data):
    who=data['provider']
    if who not in ('codex','dsh'):raise ValueError('请选 Codex 或 DSH。')
    msg=data.get('message','')
    if not msg.strip() or len(msg)>124000:raise ValueError('请缩短本次提问或减少引用的页面。')
    images=data.get('images') or []
    if len(images)>8:raise ValueError('同次最多附带 8 幅图。')
    if who=='dsh' and images:raise ValueError('DSH 请先在本机将选区识别为文字。')
    for img in images:picture(img)
    if any(not j['done'] for j in list(jobs.values())):raise ValueError('上一条提问还在回答中，请稍候。')
    key=uuid.uuid4().hex
    job=jobs[key]=dict(text='',done=False,error='',stop=threading.Event(),created=time.monotonic())
    def run():
        def emit(s):job['text']=s
        try:
            job['text']=chat_codex(msg,images,job['stop'],emit) if who=='codex' else chat_dsh(msg,job['stop'],emit)
        except ValueError as e:job['error']=str(e)[:174]
        except Exception:job['error']='本机助手连接失败。请检查登录，或重新打开工作台。'
        finally:job['done']=True
    threading.Thread(target=run,daemon=True).start()
    return {'id':key}

def launch_login(who):
    if who=='dsh':
        f=find_dsh()
        if not f or len(f)!=2:raise ValueError('请从开始菜单打开 DeepSeek Harness 登录。')
        subprocess.Popen([f[0]],cwd=str(Path(f[0]).parent),env={k:v for k,v in os.environ.items() if k!='ELECTRON_RUN_AS_NODE'})
        return {'hint':'请在 DeepSeek Harness 窗口完成登录，回到书架后直接提问。'}
    if who=='codex' and find_codex():
        subprocess.Popen([find_codex(),'login'],cwd=str(HOME),creationflags=NO_WINDOW,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        return {'hint':'请在官方登录页完成 ChatGPT 登录，然后点刷新。'}
    raise ValueError('没有找到对应的本机客户端。')

def api(op,data):
    global access,last_ping
    last_ping=time.monotonic()
    if op=='ping':return {'ready':True}
    if op=='status':return {'codex':login_state(),'dsh':bool(find_dsh()),'bridge':True}
    if op=='login':return launch_login(data.get('provider'))
    if op=='ask':return ask(data)
    if op=='ocr':return {'text':local_ocr(data['image'])}
    if op in ('poll','stop'):
        a=jobs.get(data.get('id'))
        if not a:raise ValueError('连接已结束，请重新提问。')
        if op=='stop':a['stop'].set()
        return {k:a[k] for k in ('text','done','error')}
    if op=='forget':
        k=data.get('id')
        if k in jobs and jobs[k]['done']:jobs.pop(k,None)
        return {}
    if op.startswith('desk/'):
        from native import Native
        with native_lock:
            if access is None:access=Native(HOME,LIB)
            return access.call(op[5:],data)
    raise ValueError('此操作不可用。')

class Handle(BaseHTTPRequestHandler):
    def log_message(self,*_):pass
    def permitted(self):
        return self.headers.get('Host')==f'127.0.0.1:{self.server.server_port}' and self.headers.get('Origin','null')=='null'
    def respond(self,code,data):
        raw=json.dumps(data,ensure_ascii=False).encode('utf8')
        self.send_response(code)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Access-Control-Allow-Origin','null')
        self.send_header('Access-Control-Allow-Headers','X-Study-Key, Content-Type')
        self.send_header('Access-Control-Allow-Methods','POST, OPTIONS')
        self.send_header('Access-Control-Allow-Private-Network','true')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(raw)))
        self.end_headers()
        try:self.wfile.write(raw)
        except OSError:pass
    def do_OPTIONS(self):
        self.respond(200 if self.permitted() else 403,{})
    def do_POST(self):
        if not self.permitted() or not hmac.compare_digest(self.headers.get('X-Study-Key',''),getattr(self.server,'key',SECRET)):return self.respond(403,{'error':'启动会话已失效。'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<25*1024*1024:return self.respond(413,{'error':'本次附件过大。'})
            body=json.loads(self.rfile.read(size))
            if not self.path.startswith('/v1/') or not isinstance(body,dict):raise ValueError('请求格式有误。')
            result=getattr(self.server,'dispatch',api)(self.path[4:],body)
        except ValueError as e:return self.respond(400,{'error':str(e)[:220]})
        except Exception as e:
            return self.respond(500,{'error':'本机操作未能完成。请检查 Word、文件路径和窗口状态。('+type(e).__name__+')'})
        self.respond(200,result)

def browser(url):
    for b in ('Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'):
        for root in (os.environ.get('ProgramFiles'),os.environ.get('ProgramFiles(x86)'),str(LOCAL)):
            if root and (exe:=Path(root)/b).is_file():
                subprocess.Popen([str(exe),'--app='+url,'--start-maximized'],cwd=LIB)
                return
    webbrowser.open(url)

def serve(test=False):
    global last_ping
    server=ThreadingHTTPServer(('127.0.0.1',0),Handle)
    url=(LIB/'图书馆.html').as_uri()+f'#wb={server.server_port}.{SECRET}'
    if test:print(url,flush=True)
    else:browser(url)
    server.timeout=3
    try:
        while True:
            server.handle_request()
            now=time.monotonic()
            for k,j in list(jobs.items()):
                if j['done'] and now-j['created']>480:jobs.pop(k,None)
            if now-last_ping>180 and not any(not j['done'] for j in list(jobs.values())):break
    finally:
        server.server_close()
        if access is not None:
            try:access.call('shutdown',{})
            except Exception:pass
if __name__=='__main__':
    try:serve('--test' in sys.argv)
    except Exception as exc:
        if '--test' in sys.argv:raise
        import ctypes
        ctypes.windll.user32.MessageBoxW(None,'未能启动图书馆。请检查 Python 环境和文件夹是否完整。\n'+type(exc).__name__,'学习工作台',16)
