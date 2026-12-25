"""Pipe lifetime is owned by the Windows window. No idle timeout when minimized."""
import ctypes
from contextlib import closing
import json
import os
import secrets
import sys
import threading
import time
from http.server import ThreadingHTTPServer
from pathlib import Path
import desktop
from disk_store import DiskStore


class App:
    def __init__(self):
        self.store = DiskStore(desktop.HOME)
        self.transfer = {'state': 'idle'}

    def migrate(self):
        if self.transfer['state'] == 'pending':
            return self.transfer
        if not self.store.call('can-migrate', {}):
            raise ValueError('桌面版已经有阅读记录。请使用旧版的备份工具，避免覆盖现有资料。')
        server = ThreadingHTTPServer(('127.0.0.1', 0), desktop.Handle)
        server.key = secrets.token_urlsafe(32)
        transfer = self.transfer = {'state': 'pending'}
        progress = time.monotonic()

        def receive(op, d):
            nonlocal progress
            progress = time.monotonic()
            if transfer['state'] != 'pending':
                raise ValueError('迁移会话已结束。')
            if op == 'store/ready':
                return {'ready':True}
            if op == 'store/upload':
                return self.store.call('upload', d, server.key)
            if op == 'store/save':
                self.store.call('save', d, server.key)
                transfer.update(state='done')
                return {'saved': True}
            if op in ('store/empty', 'store/cancel'):
                transfer.update(state=op.split('/')[-1])
                return {}
            raise ValueError('此入口只接收旧图书馆的资料。')

        def run():
            server.timeout = 1
            try:
                while transfer['state'] == 'pending' and time.monotonic() - progress < 300:
                    server.handle_request()
                if transfer['state'] == 'pending':
                    transfer.update(state='timeout')
            finally:
                server.server_close()

        server.dispatch = receive
        uri = (desktop.LIB/'图书馆.html').as_uri()+f'#move={server.server_port}.{server.key}'
        try:
            desktop.browser(uri)
        except Exception:
            server.server_close()
            transfer.update(state='cancel')
            raise ValueError('无法打开旧图书馆。')
        threading.Thread(target=run, daemon=True).start()
        return transfer

    def dispatch(self, op, d):
        if op == 'store/move':
            return self.migrate()
        if op == 'store/move-state':
            return self.transfer
        if op.startswith('store/'):
            return self.store.call(op[6:], d)
        if op == 'open-pdf':
            # Open a local copy with the registered PDF viewer, never a web page.
            key = d.get('id')
            with self.store.lock, closing(self.store.connect()) as db:
                row = db.execute('SELECT name FROM files WHERE id=?', (key,)).fetchone()
            if not row or not (self.store.files/row[0]).is_file():
                raise ValueError('找不到该 PDF 文件。')
            os.startfile(self.store.files/row[0])
            return {}
        return desktop.api(op, d)


def main():
    if getattr(sys, 'frozen', False):
        # Do not propagate the bundled library path to Office and the clients.
        ctypes.windll.kernel32.SetDllDirectoryW(None)
    desktop.LIB = Path(os.environ['STUDY_LIBRARY'])
    app = App()
    with ThreadingHTTPServer(('127.0.0.1', 0), desktop.Handle) as server:
        server.dispatch = app.dispatch
        port = server.server_port
        print(f'{port}.{desktop.SECRET}', flush=True)
        end = threading.Event()
        def watch():
            try:
                sys.stdin.buffer.read(1)
            finally:
                end.set()
        threading.Thread(target=watch, daemon=True).start()
        server.timeout = 0.4
        while not end.is_set():
            server.handle_request()
            now = time.monotonic()
            for key, job in list(desktop.jobs.items()):
                if job['done'] and now-job['created'] > 480:
                    desktop.jobs.pop(key, None)
    for job in list(desktop.jobs.values()):
        job['stop'].set()
    if desktop.access is not None:
        desktop.access.call('shutdown', {})
    app.store.call('snapshot', {})


if __name__ == '__main__':
    main()
