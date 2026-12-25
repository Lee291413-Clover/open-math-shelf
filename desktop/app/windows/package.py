"""Build the Windows x64 host and bundle its Python runtime. No holdings in the build."""
import argparse
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import urllib.request
import zipfile

SRC = Path(__file__).absolute().parent
WB = SRC.parent
SDK = '1.0.4443.33'
SHA = 'a570cb0767db31c525040c4f889aa32cedbd71ff92d5fc2e0e98b85f9530d44b'
args = argparse.ArgumentParser()
args.add_argument('build', type=Path, help='An isolated build directory outside the library')
args.add_argument('--host-only', action='store_true')
opts = args.parse_args()
work = opts.build.absolute()
work.mkdir(parents=True, exist_ok=True)
out = work/'dist'/'DeskService'
os.chdir(work)


def freeze():
    subprocess.run([sys.executable, '-m', 'PyInstaller', '--noconfirm', '--onedir', '--noupx',
                    '--console', '--name', 'DeskService', '--log-level', 'WARN',
                    '--paths', str(WB), '--collect-data', 'docx',
                    '--add-data', f'{WB / "reading.yml"};.',
                    '--add-data', f'{WB / "ocr.ps1"};.',
                    '--hidden-import', 'win32timezone', '--hidden-import', 'win32com.client',
                    '--exclude-module', 'numpy', '--exclude-module', 'pandas', '--exclude-module', 'IPython',
                    '--exclude-module', 'matplotlib', '--exclude-module', 'pytest', '--exclude-module', 'scipy',
                    '--exclude-module', 'PyQt5', '--exclude-module', 'PySide6',
                    str(SRC/'service.py')], check=True)


def host():
    pkg = work/'webview2.zip'
    if not pkg.is_file():
        urllib.request.urlretrieve(f'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/{SDK}/microsoft.web.webview2.{SDK}.nupkg', pkg)
    if hashlib.sha256(pkg.read_bytes()).hexdigest() != SHA:
        raise ValueError('WebView2 SDK 校验失败。')
    with zipfile.ZipFile(pkg) as z:
        for entry in ['build/native/x64/WebView2Loader.dll','lib/net462/Microsoft.Web.WebView2.Core.dll',
                      'lib/net462/Microsoft.Web.WebView2.WinForms.dll','LICENSE.txt']:
            dst = out / ('WebView2-LICENSE.txt' if entry == 'LICENSE.txt' else Path(entry).name)
            dst.write_bytes(z.read(entry))
    icon = work/'shelf.ico'
    csc = Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    icon_builder = work/'IconBuilder.exe'
    subprocess.run([str(csc),'/nologo','/r:System.Drawing.dll','/out:'+str(icon_builder),str(SRC/'IconBuilder.cs')],check=True)
    subprocess.run([str(icon_builder),str(icon)],check=True)
    flags = [str(csc),'/nologo','/platform:x64','/target:winexe','/optimize+','/codepage:65001',
             '/win32icon:'+str(icon),'/win32manifest:'+str(SRC/'app.manifest'),
             '/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.Web.Extensions.dll',
             '/r:'+str(out/'Microsoft.Web.WebView2.Core.dll'),'/r:'+str(out/'Microsoft.Web.WebView2.WinForms.dll')]
    subprocess.run(flags+['/out:'+str(out/'学习工作台.exe'),str(SRC/'App.cs')],check=True)


if not opts.host_only:
    freeze()
host()
print(out)
