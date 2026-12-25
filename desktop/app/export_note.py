"""Render only the AI note supplied in this request. No personal document is opened."""
from __future__ import annotations
import base64, os, tempfile
from functools import lru_cache
from pathlib import Path
from lxml import etree
from docx import Document
from docx.shared import Pt
from docx.oxml.ns import qn

MML_NS='http://www.w3.org/1998/Math/MathML'
OMML_NS='http://schemas.openxmlformats.org/officeDocument/2006/math'

@lru_cache(maxsize=1)
def converter():
    for name in ('ProgramFiles','ProgramFiles(x86)'):
        if not os.environ.get(name):continue
        for suffix in ('root/Office16','Office16','Office15'):
            path=Path(os.environ[name])/'Microsoft Office'/suffix/'MML2OMML.XSL'
            if path.is_file():
                return etree.XSLT(etree.parse(str(path)),access_control=etree.XSLTAccessControl.DENY_ALL)
    return None

def add_math(par,raw):
    if not raw:return False
    try:
        transform=converter()
        if transform is None:return False
        root=etree.fromstring(raw.encode('utf8'),etree.XMLParser(resolve_entities=False,load_dtd=False,no_network=True))
        if root.getroottree().docinfo.doctype or etree.QName(root).localname!='math':return False
        for el in list(root.iter()):
            if not isinstance(el.tag,str):return False
            name=etree.QName(el)
            if name.namespace not in (None,MML_NS):return False
            if name.localname in ('annotation','annotation-xml'):el.getparent().remove(el)
            elif not name.namespace:el.tag='{'+MML_NS+'}'+name.localname
        node=transform(root).getroot()
        if node is None or not any(s.text for s in node.iter('{'+OMML_NS+'}t')):return False
        par._p.append(node)
        return True
    except (ValueError,TypeError,etree.Error,AttributeError):return False

def make_doc(data):
    doc=Document()
    normal=doc.styles['Normal']
    normal.font.size=Pt(11)
    normal.font.name='Cambria'
    normal.element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'),'宋体')
    title=str(data.get('title') or '').strip()
    blocks=data.get('blocks') or []
    first=''.join(str(s.get('text','')) for s in blocks[0].get('spans',[])).strip() if blocks else ''
    if title and first!=title:doc.add_heading(title,0)
    fallback=False
    for block in blocks:
        kind=str(block.get('kind','P')).upper()
        if kind in ('H1','H2','H3','H4','H5','H6'):p=doc.add_heading('',int(kind[1]))
        elif kind in ('UL','OL'):p=doc.add_paragraph(style='List Bullet' if kind=='UL' else 'List Number')
        else:p=doc.add_paragraph()
        for sp in block.get('spans',[]):
            text=str(sp.get('text',''))
            if 'math' in sp:
                if add_math(p,sp['math']):continue
                text='$'+text+'$'
                fallback=True
            run=p.add_run(text)
            if sp.get('bold'):run.bold=True
            if sp.get('italic'):run.italic=True
            if sp.get('code'):
                run.font.name='Consolas'
                run.font.size=Pt(10)
    return doc,fallback

def as_pdf(src,out):
    from win32com.client import DispatchEx
    app=w=None
    try:
        app=DispatchEx('Word.Application')
        app.Visible=False
        app.DisplayAlerts=0
        w=app.Documents.Open(FileName=str(src),ReadOnly=True,AddToRecentFiles=False,Visible=False,ConfirmConversions=False)
        w.ExportAsFixedFormat(str(out),17)
    except Exception as e:
        raise ValueError('Word 未能生成 PDF，请检查是否安装桌面 Word。') from e
    finally:
        if w is not None:
            try:w.Close(SaveChanges=0)
            except Exception:pass
        if app is not None:
            try:app.Quit(SaveChanges=0)
            except Exception:pass

def export(data):
    fmt=data.get('format')
    if fmt not in ('docx','pdf'):raise ValueError('请选择 Word 或 PDF。')
    with tempfile.TemporaryDirectory(prefix='Library-Export-') as t:
        doc,fallback=make_doc(data)
        path=Path(t)/'note.docx'
        doc.save(path)
        if fmt=='pdf':
            as_pdf(path,path.with_suffix('.pdf'))
            path=path.with_suffix('.pdf')
        return {'file':base64.b64encode(path.read_bytes()).decode('ascii'),'fallback':fallback}
