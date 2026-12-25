"""Build a fresh Windows desktop release without opening an installed library."""

import argparse
import base64
from hashlib import sha256
from importlib.metadata import distribution
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
MODULES = ROOT / "node_modules"
OUTPUT = ROOT / "dist"
VERSION = "1.0.0"
ZIP_NAME = f"StudyDesk-{VERSION}-windows-x64.zip"
BOOT_URL = "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
BOOT_DIGEST = "63e5bf691a7ef836950a28ab98dca63a0572bdadabe15a69588e61cf7f1812a1"
WORKBENCH = ("author.js", "disk.js", "chat-context.js", "translate.js",
             "study.js", "notebook.js", "study.css")
VENDOR = ("dompurify-LICENSE-MPL.txt", "dompurify-LICENSE.txt", "katex-LICENSE.txt",
          "katex.min.css", "katex.min.js", "markdown-it-LICENSE.txt",
          "markdown-it.umd.min.js", "purify.min.js")
DOCS = {"START.txt": "00-先读我.txt", "installation.pdf": "01-安装说明.pdf",
        "usage.pdf": "02-使用说明.pdf", "AI-SETUP.md": "03-交给AI安装与验收.md",
        "exercise.pdf": "04-体验用书.pdf"}


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def copy(src, dst):
    if not src.is_file() or src.is_symlink() or src.is_junction():
        raise ValueError(f"Expected a regular file: {src}")
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


def text(path):
    return path.read_text(encoding="utf-8")


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(data, encoding="utf-8", newline="\n")


def serialize(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def pdf_engine():
    folder = MODULES / "pdfjs-dist"
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name in ("build/pdf.min.mjs", "build/pdf.worker.min.mjs", "LICENSE"):
            z.writestr(name, (folder / name).read_bytes())
        for subdir in ("cmaps", "standard_fonts", "wasm", "iccs"):
            for f in sorted((folder / subdir).iterdir()):
                if f.is_file():
                    z.writestr(subdir + "/" + f.name, f.read_bytes())
        z.writestr("fflate/LICENSE", (MODULES / "fflate/LICENSE").read_bytes())
    return base64.b64encode(buffer.getvalue()).decode("ascii")


def render(stage):
    """Create the renderer from code and category definitions only."""
    source = BASE / "shelf"
    target = stage / "Library"
    parts = ("ui", "library", "store", "shelf", "editor", "pdf", "reader", "backup", "events")
    js = "\n".join(text((ROOT if name in {"ui", "editor"} else source) / (name + ".js"))
                   for name in parts)
    css = "\n".join(text(ROOT / (name + ".css"))
                    for name in ("shelf", "dialogs", "reader", "small", "changes"))
    cats = json.loads(text(ROOT / "categories.json"))
    if not all(set(c) == {"id", "name", "color", "glyph"} for c in cats):
        raise ValueError("Invalid category metadata")
    state = dict(version=1, books=[], cats=cats, rev=0, release="desktop-1")
    data = dict(BOOKS=serialize(state), ART="{}", HOLDINGS="{}", STYLES=css,
                PDFPACK=pdf_engine(), FFLATE=text(MODULES / "fflate/umd/index.js"), SCRIPT=js)
    html = text(source / "shelf.html")
    for key, value in data.items():
        marker = "%%" + key + "%%"
        if html.count(marker) != 1 or "</script" in value.lower():
            raise ValueError(f"Invalid template content: {key}")
        html = html.replace(marker, value)
    write(target / "图书馆.html", html)
    for name in WORKBENCH:
        copy(BASE / "workbench" / name, target / "工作台" / name)
    vendor = BASE / "workbench/vendor"
    dest = target / "工作台/vendor"
    for name in VENDOR:
        copy(vendor / name, dest / name)
    for f in sorted((vendor / "fonts").glob("KaTeX_*.woff2")):
        copy(f, dest / "fonts" / f.name)


def notices(stage):
    loc = stage / "Licenses"
    copy(ROOT / "LICENSE", loc / "OpenShelf-MIT.txt")
    copy(MODULES / "pdfjs-dist/LICENSE", loc / "PDFjs.txt")
    copy(MODULES / "fflate/LICENSE", loc / "fflate.txt")
    copy(Path(sys.base_prefix) / "LICENSE.txt", loc / "Python.txt")
    for name in ("pywin32", "python-docx", "lxml"):
        package = distribution(name)
        found = 0
        for entry in package.files or []:
            if (".dist-info/licenses/" in str(entry) and
                    "license" in entry.name.lower() and ".." not in entry.parts):
                destination = loc / entry.parts[0].removesuffix(".dist-info")
                copy(Path(package.locate_file(entry)), destination.joinpath(*entry.parts[2:]))
                found += 1
        if not found:
            raise ValueError(f"Missing license for {name}")


def bundle(stage, work):
    """The stage is new and contains no application profile or test outputs."""
    import docx
    items = []
    excluded = {".pdf", ".doc", ".json", ".sqlite", ".sqlite3", ".db", ".txt~",
                ".log", ".md", ".png", ".jpg", ".lnk", ".py", ".pyc", ".env", ".pdb"}
    with zipfile.ZipFile(work / "payload.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=8) as z:
        for p in sorted(stage.rglob("*")):
            if p.is_symlink() or p.is_junction():
                raise ValueError(f"Unexpected filesystem link: {p}")
            if p.is_dir():
                continue
            key = p.relative_to(stage).as_posix()
            if key == "_internal/docx/templates/default.docx":
                if digest(p) != digest(Path(docx.__file__).parent / "templates/default.docx"):
                    raise ValueError("Unexpected Word template")
            elif p.suffix.lower() in excluded | {".docx"} or p.name in {"Probe.exe", "library.txt"}:
                raise ValueError(f"Unexpected file: {key}")
            items.append(f"{digest(p)}  {key}")
            z.writestr(key, p.read_bytes())
    write(work / "items.txt", "\n".join(items) + "\n")


def setup(work, bootstrapper):
    boot = work / "WebView2Setup.exe"
    if bootstrapper:
        copy(bootstrapper, boot)
    else:
        urllib.request.urlretrieve(BOOT_URL, boot)
    if digest(boot) != BOOT_DIGEST:
        raise ValueError("WebView2 bootstrapper changed. Verify the Microsoft signature and review the new SHA-256 before updating BOOT_DIGEST.")
    install = BASE / "installer"
    source = text(install / "Setup.cs").replace("@@ZIP@@", digest(work / "payload.zip"))
    write(work / "Generated.cs", source.replace("@@WEB@@", BOOT_DIGEST))
    csc = Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    exe = work / "安装学习工作台.exe"
    subprocess.run([str(csc), "/nologo", "/platform:x64", "/optimize+", "/target:winexe",
                    "/codepage:65001", "/win32icon:native/shelf.ico",
                    "/win32manifest:" + str(BASE / "app/windows/app.manifest"),
                    "/r:System.Drawing.dll", "/r:System.Windows.Forms.dll",
                    "/r:System.IO.Compression.dll", "/r:Microsoft.CSharp.dll",
                    "/resource:payload.zip,payload", "/resource:items.txt,items",
                    "/resource:WebView2Setup.exe,webview", "/out:" + str(exe),
                    "Generated.cs", str(install / "Wizard.cs")], cwd=work, check=True)
    subprocess.run([str(exe), "--check"], check=True, timeout=90)
    return exe


def release(exe, archive):
    files = {exe.name: exe.read_bytes()}
    for source, name in DOCS.items():
        path = BASE / "docs" / source
        if name.endswith(".pdf"):
            files[name] = path.read_bytes()
        else:
            data = text(path)
            if source == "AI-SETUP.md":
                data, count = re.subn(r"(?m)^\$expected = '[A-Fa-f0-9]{64}'$",
                                      "$expected = '" + digest(exe).upper() + "'", data)
                if count != 1:
                    raise ValueError("Missing installer hash in AI guide")
            files[name] = data.replace("\n", "\r\n").encode("utf-8-sig")
    hashes = "".join(f"{sha256(data).hexdigest().upper()}  {name}\r\n" for name, data in files.items())
    files["SHA256.txt"] = hashes.encode("utf-8")
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=7) as z:
        for name, data in files.items():
            z.writestr(name, data)
    with zipfile.ZipFile(archive) as z:
        if z.testzip() is not None or set(files) != set(z.namelist()):
            raise ValueError("Invalid ZIP")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--bootstrapper", type=Path, help="Cached official WebView2 bootstrapper")
    parser.add_argument("--sdk", type=Path, help="Cached WebView2 SDK NuGet package")
    args = parser.parse_args()
    if sys.platform != "win32" or sys.version_info[:2] != (3, 13) or sys.maxsize <= 2**32:
        parser.error("Use 64-bit Python 3.13 on Windows")
    OUTPUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="sd-", dir=OUTPUT) as tmp:
        work = Path(tmp)
        native = work / "native"
        if args.sdk:
            copy(args.sdk, native / "webview2.zip")
        subprocess.run([sys.executable, "-B", str(BASE / "app/windows/package.py"), str(native)], check=True)
        stage = native / "dist/DeskService"
        render(stage)
        notices(stage)
        write(stage / "StudyDesk.release", f"StudyDesk.Windows.x64\n{VERSION}\n")
        bundle(stage, work)
        exe = setup(work, args.bootstrapper)
        archive = work / ZIP_NAME
        release(exe, archive)
        os.replace(archive, OUTPUT / ZIP_NAME)
    print(OUTPUT / ZIP_NAME)
    print("SHA-256", digest(OUTPUT / ZIP_NAME))


if __name__ == "__main__":
    main()
