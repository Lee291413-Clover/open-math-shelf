"""Durable storage for the Windows app. The web control's profile is disposable."""
import base64
import datetime
import json
import os
import re
import sqlite3
import threading
import uuid
from contextlib import closing
from pathlib import Path


def pack(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def valid_id(value):
    if not isinstance(value, str) or not re.fullmatch(r'[\w-]{1,100}', value, flags=re.ASCII):
        raise ValueError('无效的记录编号。')
    return value


class DiskStore:
    def __init__(self, home):
        self.home = Path(home)
        self.files = self.home / '新增PDF'
        self.stage = self.home / '写入暂存'
        self.snapshots = self.home / '自动备份'
        self.path = self.home / '图书馆.sqlite3'
        for p in (self.files, self.stage, self.snapshots):
            p.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.uploads = {}
        with closing(self.connect()) as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS library(id INTEGER PRIMARY KEY CHECK(id=1), rev INTEGER, body TEXT);
                CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY, body TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, name TEXT NOT NULL, bytes INTEGER NOT NULL);
                CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
            """)
            self.snapshot(db)
        # Only clear incomplete streams created by an older app process.
        for p in self.stage.glob('*.part'):
            if re.fullmatch('[a-f0-9]{32}.part', p.name):
                try:
                    p.unlink()
                except OSError:
                    pass

    def connect(self):
        db = sqlite3.connect(self.path, timeout=15)
        db.execute('PRAGMA synchronous=FULL')
        return db

    def snapshot(self, db):
        day = datetime.date.today().isoformat()
        out = self.snapshots / ('图书馆-' + day + '.sqlite3')
        if out.exists() or not db.execute('SELECT 1 FROM library UNION ALL SELECT 1 FROM items LIMIT 1').fetchone():
            return
        tmp = out.with_suffix('.tmp')
        try:
            with closing(sqlite3.connect(tmp)) as dest:
                db.backup(dest)
            os.replace(tmp, out)
            old = sorted(self.snapshots.glob('图书馆-????-??-??.sqlite3'))
            for p in old[:-7]:
                if re.fullmatch(r'图书馆-\d{4}-\d{2}-\d{2}\.sqlite3', p.name):
                    p.unlink()
        except (OSError, sqlite3.Error):
            # A backup failure must not prevent opening the original library.
            return

    def upload(self, d, owner):
        key = d.get('key')
        if not key:
            key = uuid.uuid4().hex
            self.uploads[key] = (owner, d['size'])
        if self.uploads.get(key) != (owner, d['size']):
            raise ValueError('导入会话已失效。')
        path = self.stage / (key + '.part')
        buf = base64.b64decode(d['data'], validate=True)
        if not buf or len(buf) > 3 * 1024 * 1024:
            raise ValueError('无效的文件分段。')
        with path.open('ab') as f:
            if f.tell() != d['offset'] or f.tell() + len(buf) > d['size']:
                raise ValueError('文件传输不完整，请重试。')
            f.write(buf)
            if f.tell() == d['size']:
                f.flush()
                os.fsync(f.fileno())
        return {'key': key}

    def uploaded(self, key, owner):
        if key not in self.uploads or self.uploads[key][0] != owner:
            raise ValueError('找不到要保存的临时文件。')
        path = self.stage / (key + '.part')
        if path.stat().st_size != self.uploads[key][1]:
            raise ValueError('文件传输尚未完成。')
        return path

    def record(self, db, item, delete=False, importing=False):
        key = valid_id(item['id'])
        if delete:
            db.execute('DELETE FROM items WHERE id=?', (key,))
        else:
            if item.get('kind') not in ('chat', 'prefs', 'note'):
                raise ValueError('工作台记录类型错误。')
            verb = 'IGNORE' if importing else 'REPLACE'
            db.execute(f'INSERT OR {verb} INTO items VALUES (?,?)', (key, pack(item)))

    def commit(self, db, d, owner):
        receiving = owner != 'app'
        old = db.execute('SELECT rev FROM library WHERE id=1').fetchone()
        if receiving and old:
            raise ValueError('桌面版已有阅读记录，已停止迁入以保留现有资料。')
        if (old[0] if old else 0) != d.get('expected'):
            raise ValueError('书库已发生变化。请重开工作台再试。')
        catalog = d['catalog']
        books = {valid_id(b['id']): b for b in catalog['books']}
        if not isinstance(catalog.get('cats'), list) or not isinstance(catalog['rev'], int):
            raise ValueError('无效的书架资料。')
        # Publish immutable files before committing their names. A failed import
        # cannot leave a previous catalogue pointing to partial or replaced data.
        prepared = []
        for book, key in d.get('files', []):
            valid_id(book)
            if key is None:
                prepared.append((book, None, 0))
                continue
            path = self.uploaded(key, owner)
            size = path.stat().st_size
            with path.open('rb') as f:
                if b'%PDF-' not in f.read(1024) or size != books[book]['file']['size']:
                    raise ValueError('导入的 PDF 不完整。原资料未替换。')
            prepared.append((book, key, size))
        if d.get('replace'):
            db.execute('DELETE FROM files')
        for book, key, size in prepared:
            if key is None:
                db.execute('DELETE FROM files WHERE id=?', (book,))
            else:
                name = f'{book}-{key}.pdf'
                os.replace(self.uploaded(key, owner), self.files / name)
                self.uploads.pop(key)
                db.execute('INSERT OR REPLACE INTO files VALUES (?,?,?)', (book, name, size))
        for b in books.values():
            f = b.get('file')
            if f and not f.get('asset') and not db.execute('SELECT 1 FROM files WHERE id=? AND bytes=?', (b['id'], f['size'])).fetchone():
                raise ValueError('有新增 PDF 未传输完成，原书库保持不变。')
        db.execute('INSERT OR REPLACE INTO library VALUES (1,?,?)', (catalog['rev'], pack(catalog)))
        if receiving:
            for item in d['items']:
                self.record(db, item, importing=True)
            self.settings(db, d.get('settings', {}), importing=True)
            db.execute("INSERT OR REPLACE INTO settings VALUES ('migrated','1')")
        return {'saved': True}

    @staticmethod
    def settings(db, values, importing=False):
        for key, value in values.items():
            if key not in ('math-books-layout-v1', 'shelf-provider', 'shelf-author-scope', 'wb-width-toc', 'wb-width-pane'):
                continue
            if isinstance(value, str) and len(value) <= 1024:
                verb = 'IGNORE' if importing else 'REPLACE'
                db.execute(f'INSERT OR {verb} INTO settings VALUES (?,?)', (key, value))

    def call(self, op, d, owner='app'):
        with self.lock, closing(self.connect()) as db:
            if op == 'upload':
                return self.upload(d, owner)
            if 'payloadFile' in d:
                path = self.uploaded(d['payloadFile'], owner)
                payload = json.loads(path.read_text('utf8'))
                path.unlink()
                self.uploads.pop(d['payloadFile'])
                d = payload
            with db:
                if op == 'load':
                    row = db.execute('SELECT body FROM library').fetchone()
                    return {'catalog': json.loads(row[0]) if row else None,
                            'items': [json.loads(r[0]) for r in db.execute('SELECT body FROM items')],
                            'settings': dict(db.execute('SELECT key,value FROM settings')),
                            'directory': str(self.home)}
                if op == 'file':
                    row = db.execute('SELECT name,bytes FROM files WHERE id=?', (valid_id(d['id']),)).fetchone()
                    if not row:
                        return {'size': 0}
                    path = self.files / row[0]
                    if not path.is_file() or path.stat().st_size != row[1] or not 0 <= d['offset'] < row[1]:
                        raise ValueError('新增 PDF 缺失或不完整，请检查数据目录。')
                    with path.open('rb') as f:
                        f.seek(d['offset'])
                        return {'size': row[1], 'data': base64.b64encode(f.read(3 * 1024 * 1024)).decode('ascii')}
                if op == 'save':
                    return self.commit(db, d, owner)
                if op == 'record':
                    self.record(db, d['item'], bool(d.get('delete')))
                    return {}
                if op == 'settings':
                    self.settings(db, d)
                    return {}
                if op == 'directory':
                    os.startfile(self.home)
                    return {}
                if op == 'can-migrate':
                    return not db.execute('SELECT 1 FROM library').fetchone()
                if op == 'snapshot':
                    self.snapshot(db)
                    return {}
            raise ValueError('无效的存储操作。')
