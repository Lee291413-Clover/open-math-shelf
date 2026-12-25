"""Windows study desk. Word text leaves Word only on an explicit selection action."""
from __future__ import annotations
import base64, hashlib, os, queue, re, secrets, sqlite3, tempfile, threading, time, uuid
from concurrent.futures import Future
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit

def clean_name(s):
    s=re.sub(r'[\x00-\x1f<>:"/\\|?*#\[\]^]', '_',str(s))[:85].strip(' .')
    if not s or re.fullmatch(r'(?i:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?',s):
        s='读书笔记'
    return s

def choose(kind,title):
    import tkinter as tk
    from tkinter import filedialog
    root=tk.Tk()
    root.withdraw()
    try:
        root.attributes('-topmost',True)
        opt=dict(parent=root)
        if kind=='folder':
            return filedialog.askdirectory(title='选择 Obsidian 库中的笔记目录',mustexist=True,**opt)
        opt.update(filetypes=[('Word 文档','*.docx')],defaultextension='.docx')
        if kind=='new':
            return filedialog.asksaveasfilename(title='新建 Word 笔记',initialfile=clean_name(title)+'.docx',**opt)
        return filedialog.askopenfilename(title='关联已有 Word 笔记',**opt)
    finally:root.destroy()

class Native:
    """All Word windows and ranges stay on one STA, across HTTP requests."""
    def __init__(self,home,lib):
        self.home=home
        self.lib=lib
        self.inbox=queue.Queue()
        self.worker=threading.Thread(target=self._run,name='Library Word',daemon=True)
        self.worker.start()

    def call(self,op,data):
        if not self.worker.is_alive():raise ValueError('请检查本机 Python 和 pywin32 安装。')
        job=Future()
        self.inbox.put((job,op,data))
        return job.result(timeout=179)

    def _run(self):
        try:
            import pythoncom
            pythoncom.CoInitialize()
            desk=Desk(self.home,self.lib)
        except Exception:
            while True:
                job,op,_=self.inbox.get()
                job.set_exception(ValueError('工作台初始化失败，请检查 pywin32 和本机数据目录。'))
                if op=='shutdown':return
        try:
            while True:
                try:job,op,data=self.inbox.get(timeout=.25)
                except queue.Empty:
                    pythoncom.PumpWaitingMessages()
                    continue
                try:
                    if op=='shutdown':
                        desk.close()
                        job.set_result({})
                        break
                    job.set_result(desk.execute(op,data))
                except Exception as ex:job.set_exception(ex)
        finally:pythoncom.CoUninitialize()

class Desk:
    def __init__(self,home,lib,*,testing=False,picker=choose):
        self.home=home
        self.lib=lib
        self.picker=picker
        self.testing=testing
        self.app=None
        self.opened={}
        self.positions={}
        self.grant=None
        self.db=sqlite3.connect(home/'desk.sqlite')
        self.db.executescript("""
        CREATE TABLE IF NOT EXISTS documents (
          id TEXT PRIMARY KEY, path TEXT UNIQUE COLLATE NOCASE, cursor INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS links (
          id TEXT, book TEXT, PRIMARY KEY(id,book));
        CREATE TABLE IF NOT EXISTS copies (
          id TEXT PRIMARY KEY, path TEXT, digest TEXT);
        CREATE TABLE IF NOT EXISTS preferences (
          name TEXT PRIMARY KEY,value TEXT);
        """)
    def one(self,sql,*args):
        row=self.db.execute(sql,args).fetchone()
        return row[0] if row else None

    def execute(self,op,d):
        if op=='export':
            from export_note import export
            return export(d)
        if op=='sync':return self.sync(d)
        if op=='undock':
            self.undock()
            return {}
        book=d.get('book')
        if not isinstance(book,str) or not book or len(book)>250:raise ValueError('请先打开一本书。')
        i=d.get('id')
        if op=='docs':
            rows=self.db.execute('''SELECT id,path,EXISTS(SELECT 1 FROM links l WHERE l.id=d.id AND book=?)
                FROM documents d WHERE EXISTS(SELECT 1 FROM links l WHERE l.id=d.id) ORDER BY 3 DESC,rowid''',(book,))
            return dict(docs=[dict(id=k,name=Path(p).name,linked=bool(on)) for k,p,on in rows])
        if op in ('new','pick','link'):
            if op!='link':
                value=self.picker(op,d.get('name',''))
                if not value:return {}
                path=Path(value).absolute()
                if path.suffix.lower()!='.docx' or path.name.startswith('~$'):
                    raise ValueError('请选择普通 DOCX 文档。')
                if op=='new':
                    from docx import Document
                    try:
                        with path.open('xb') as file:Document().save(file)
                    except FileExistsError:raise ValueError('已有同名文件。可选「关联已有文档」，或换一个文件名。')
                elif not path.is_file():raise ValueError('没有找到选择的文档。')
                with self.db:
                    self.db.execute('INSERT OR IGNORE INTO documents(id,path) VALUES(?,?)',(uuid.uuid4().hex,str(path)))
                    i=self.one('SELECT id FROM documents WHERE path=?',str(path))
            elif not self.one('SELECT 1 FROM links WHERE id=?',i):
                raise ValueError('请重新选择文档。')
            with self.db:self.db.execute('INSERT OR IGNORE INTO links VALUES(?,?)',(i,book))
            return {'id':i}
        if op=='unlink':
            with self.db:
                self.db.execute('DELETE FROM links WHERE id=? AND book=?',(i,book))
                self.db.execute('DELETE FROM documents WHERE id=? AND NOT EXISTS(SELECT 1 FROM links WHERE id=?)',(i,i))
            self.grant=None
            return {}
        path=self.one('SELECT path FROM documents JOIN links USING(id) WHERE id=? AND book=?',i,book)
        if not path:raise ValueError('这份文档尚未关联当前教材。')
        doc=self.live(i,path)
        if op=='open':
            if doc is None:doc=self.open_doc(i,path)
            if self.testing:return {'docked':False}
            doc.Activate()
            doc.Windows(1).Visible=True
            ok=False
            try:ok=self.dock(i,int(doc.Windows(1).Hwnd),d.get('tag'),d.get('also'))
            except Exception:pass
            return {'docked':bool(ok)}
        if doc is None:raise ValueError('请先从 Word 标签打开这份文档。')
        if op=='selection':return self.select(i,book,doc,d['mode'])
        if op=='replace':return self.replace(i,book,doc,d)
        if op=='insert':return self.insert(doc,d)
        raise ValueError('不支持此操作。')

    def live(self,i,path):
        doc=self.opened.get(i)
        if doc is None:return
        try:
            if Path(doc.FullName)==Path(path) and doc.Windows.Count:return doc
        except Exception:pass
        self.opened.pop(i,None)

    def open_doc(self,i,path):
        if not Path(path).is_file():raise ValueError('文档已移动，请重新关联。')
        import pythoncom
        from win32com.client import Dispatch,DispatchEx
        doc=None
        if not self.testing:
            try:
                moniker=pythoncom.CreateFileMoniker(str(path))
                obj=pythoncom.GetRunningObjectTable().GetObject(moniker)
                doc=Dispatch(obj.QueryInterface(pythoncom.IID_IDispatch))
                if Path(doc.FullName)!=Path(path):doc=None
            except Exception:doc=None
        if doc is None:
            try:
                if self.app is not None:_=self.app.Version
            except Exception:self.app=None
            if self.app is None:
                try:self.app=DispatchEx('Word.Application')
                except Exception:raise ValueError('无法启动桌面 Word，请检查 Microsoft Office 是否安装。')
                self.app.Visible=not self.testing
                if self.testing:self.app.DisplayAlerts=0
            try:
                doc=self.app.Documents.Open(FileName=path,ReadOnly=False,AddToRecentFiles=False,Visible=not self.testing,ConfirmConversions=False)
                point=self.one('SELECT cursor FROM documents WHERE id=?',i)
                if point:
                    try:doc.Range(point,point).Select()
                    except Exception:pass
            except Exception:raise ValueError('Word 未能打开文档，请查看 Word 窗口或确认文件未被占用。')
        self.opened[i]=doc
        return doc

    def remember(self):
        for i,doc in list(self.opened.items()):
            try:
                if Path(doc.FullName)!=Path(self.one('SELECT path FROM documents WHERE id=?',i)):continue
                sel=doc.Windows(1).Selection
                if sel.StoryType==1:
                    with self.db:self.db.execute('UPDATE documents SET cursor=? WHERE id=?',(int(sel.Start),i))
            except Exception:pass

    def close(self):
        self.undock()
        if self.app is not None:
            try:
                if self.testing or not self.app.Documents.Count:self.app.Quit(SaveChanges=0)
            except Exception:pass
        self.grant=None
        self.opened.clear()
        self.app=None
        self.db.close()


    def dock(self,i,hwnd,tag,also):
        if not isinstance(tag,str) or not re.fullmatch(r'Study-[0-9a-f-]{12}',tag):return False
        import win32api,win32gui,win32con
        handles=[]
        def check(h,_):
            if win32gui.GetClassName(h)=='Chrome_WidgetWin_1' and win32gui.IsWindowVisible(h) and tag in win32gui.GetWindowText(h):
                handles.append(h)
        desktop=int(os.environ.get('STUDY_APP_HWND','0'))
        if desktop and win32gui.IsWindow(desktop):
            handles.append(desktop)
        else:
            win32gui.EnumWindows(check,None)
        if len(handles)!=1 or not hwnd:return False
        reader=handles[0]
        if self.positions and set(self.positions)!={reader,hwnd}:self.undock()
        x,y,x1,y1=win32api.GetMonitorInfo(win32api.MonitorFromWindow(reader,2))['Work']
        split=round((x1-x)*(.64 if also else .53))+x
        import win32process
        try:
            for h,left,right in [(reader,x,split),(hwnd,split,x1)]:
                self.positions.setdefault(h,(win32process.GetWindowThreadProcessId(h),win32gui.GetWindowPlacement(h)))
                win32gui.ShowWindow(h,win32con.SW_RESTORE)
                win32gui.SetWindowPos(h,win32con.HWND_TOP,left,y,right-left,y1-y,win32con.SWP_SHOWWINDOW)
        except Exception:
            self.undock()
            return False
        return True

    def undock(self):
        self.grant=None
        self.remember()
        if self.positions:
            import win32gui,win32process
            for h,(pid,pos) in self.positions.items():
                try:
                    if win32gui.IsWindow(h) and win32process.GetWindowThreadProcessId(h)==pid:
                        win32gui.SetWindowPlacement(h,pos)
                except Exception:pass
            self.positions.clear()

    @staticmethod
    def selected(doc):
        rng=doc.Windows(1).Selection.Range
        if rng.StoryType!=1:raise ValueError('请在文档正文中选取文字。')
        if rng.Start==rng.End:raise ValueError('请在 Word 中先选中一段文字。')
        if rng.End-rng.Start>18000:raise ValueError('请选择一小段文字，最多 18000 个字符。')
        return rng

    @staticmethod
    def can_edit(doc,rng):
        if doc.ReadOnly or doc.ProtectionType!=-1:raise ValueError('文档是只读或受保护状态。')
        if (rng.OMaths.Count or rng.InlineShapes.Count or rng.Fields.Count or rng.ContentControls.Count
             or rng.Hyperlinks.Count or rng.Comments.Count or rng.Tables.Count or rng.Revisions.Count
             or rng.Information(44) or rng.Information(45)):
            raise ValueError('该选区含公式、对象、域或批注。为保留原排版，请只选普通文字，或改用只读讲解。')
        try:
            if rng.ShapeRange.Count:raise ValueError('选区含浮动对象，请仅选择普通文字。')
        except ValueError:raise
        except Exception:pass

    def select(self,i,book,doc,mode):
        self.grant=None
        if mode not in ('read','edit'):raise ValueError('请选择只读或修改。')
        r=self.selected(doc)
        if mode=='edit':self.can_edit(doc,r)
        text=r.Text or ''
        if not text.strip(' \t\r\n\x01\x07'):raise ValueError('选区没有可读文字。公式对象可改用教材框选。')
        key=''
        if mode=='edit':
            if re.search(r'[\x00-\x08\x0c\x0e-\x1f]',text):raise ValueError('选区包含特殊对象，无法按纯文本替换。')
            key=secrets.token_urlsafe(22)
            self.grant=(key,time.monotonic()+600,i,book,r.Start,r.End,hashlib.sha256(text.encode()).digest(),doc,text.endswith('\r'))
        return dict(text=text.replace('\r','\n'),grant=key)

    def replace(self,i,book,doc,d):
        grant,self.grant=self.grant,None
        error='本次授权已过期或选区已变化。请重新选择文字并发起修改。'
        if not grant:raise ValueError(error)
        key,expires,item,ref,start,end,digest,current,trailing=grant
        if (time.monotonic()>expires or i!=item or ref!=book or current is not doc
            or not secrets.compare_digest(key,str(d.get('grant','')))):raise ValueError(error)
        text=d.get('text','')
        if not isinstance(text,str) or not text.strip() or len(text)>80000:raise ValueError('请核对修改稿长度。')
        r=self.selected(doc)
        if (r.Start,r.End)!=(start,end):raise ValueError(error)
        self.can_edit(doc,r)
        if hashlib.sha256((r.Text or '').encode()).digest()!=digest:raise ValueError(error)
        text=text.replace('\r\n','\n').replace('\n','\r')
        if trailing and not text.endswith('\r'):text+='\r'
        r.Text=text
        return {}

    def return_url(self,d):
        src=parse_qs(urlsplit(d['link']).fragment)
        page=int(src['page'][0])
        if page<1 or src['book'][0]!=d['book']:raise ValueError('书页信息无效。')
        part={'book':d['book'],'page':page}
        if 'region' in src:
            nums=[float(v) for v in src['region'][0].split(',')]
            if len(nums)==4 and all(0<=n<=1 for n in nums):part['region']=','.join(f'{n:.6f}' for n in nums)
        return str(self.lib/'图书馆.html'),urlencode(part,safe=',')

    def insert(self,doc,d):
        self.grant=None
        if doc.ReadOnly or doc.ProtectionType!=-1:raise ValueError('文档是只读或受保护状态。')
        r=doc.Windows(1).Selection.Range
        if r.StoryType!=1:raise ValueError('请先将 Word 光标放在正文。')
        r.Collapse(0)
        if r.OMaths.Count or r.Information(44) or r.Information(45):raise ValueError('请把光标放在普通文字处。')
        kind=d['what']
        if kind=='text':
            content=d.get('text','')
            if not content.strip():raise ValueError('笔记正文为空。')
            r.InsertAfter(content.replace('\r\n','\n').replace('\n','\r'))
        elif kind in ('image','source'):
            address,fragment=self.return_url(d)
            if kind=='image':
                from desktop import picture
                raw=picture(d.get('image',''))
                with tempfile.TemporaryDirectory(prefix='Library-Snapshot-') as folder:
                    p=Path(folder)/'excerpt.png'
                    p.write_bytes(raw)
                    obj=doc.InlineShapes.AddPicture(FileName=str(p),LinkToFile=False,SaveWithDocument=True,Range=r)
                    obj.LockAspectRatio=-1
                    ps=doc.PageSetup
                    obj.Width=min(float(obj.Width),float(ps.PageWidth-ps.LeftMargin-ps.RightMargin),435)
                    r=obj.Range
                    r.Collapse(0)
                    r.InsertAfter('\r')
                    r.Collapse(0)
            link=doc.Hyperlinks.Add(Anchor=r,Address=address,SubAddress=fragment,TextToDisplay=str(d.get('label') or '返回教材')[:240])
            r=link.Range
        else:raise ValueError('请选择应插入的内容。')
        r.Collapse(0)
        r.Select()
        return dict(hint='已插入 Word，请核对后按 Ctrl+S 保存。')

    def sync(self,d):
        key=d['id']
        if not re.fullmatch(r'[a-zA-Z0-9_-]{1,90}',key):raise ValueError('笔记标识无效。')
        folder=self.one("SELECT value FROM preferences WHERE name='obsidian'")
        if d.get('choose') or not folder or not Path(folder).is_dir():
            folder=self.picker('folder','')
            if not folder:return dict(cancelled=True)
            folder=str(Path(folder).resolve())
            with self.db:self.db.execute("INSERT OR REPLACE INTO preferences VALUES('obsidian',?)",(folder,))
        name=clean_name(d['name'])
        folder=Path(folder)
        row=self.db.execute('SELECT path,digest FROM copies WHERE id=?',(key,)).fetchone()
        prior=row and Path(row[0]).parent==folder and Path(row[0]).suffix.lower()=='.md'
        path=Path(row[0]) if prior else folder/(name+'.md')
        value=d['text'].encode('utf-8')
        digest=hashlib.sha256(value).hexdigest()
        conflict=False
        if path.exists() or path.is_symlink():
            if not prior or path.is_symlink() or not path.is_file():
                conflict=True
            elif hashlib.sha256(path.read_bytes()).hexdigest() not in (row[1],digest):conflict=True
            else:
                with tempfile.NamedTemporaryFile(dir=folder,delete=False) as f:
                    tmp=Path(f.name)
                    f.write(value)
                try:
                    if hashlib.sha256(path.read_bytes()).hexdigest() not in (row[1],digest):conflict=True
                    else:os.replace(tmp,path)
                finally:tmp.unlink(missing_ok=True)
        if conflict or not path.exists():
            for n in range(1 if conflict else 0,5000):
                if n:path=folder/f'{name} · 图书馆 {n}.md'
                try:
                    with path.open('xb') as f:f.write(value)
                    break
                except FileExistsError:continue
            else:raise ValueError('请换一个笔记标题。')
        with self.db:self.db.execute('INSERT OR REPLACE INTO copies VALUES(?,?,?)',(key,str(path),digest))
        return dict(name=path.name,conflict=conflict)
