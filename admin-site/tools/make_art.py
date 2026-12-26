"""Makes ../public/app/lib/art.js: the tag's fixed words, logo and code letters as outlines, taken from the final logo files.
Run: python3 make_art.py ../public/app/lib   (needs LOGO_LIB, the logo-source/formats folder), then put "export " before each const.
Numbers are in 1/1000 mm for the words and logo, and 1/1000 of the letter size for the code letters."""
import os,sys,json,xml.etree.ElementTree as X,re
sys.path.insert(0,os.environ.get('LOGO_LIB','/mnt/project-files/logo-source/formats'))
import lib as L
from fontTools.svgLib.path import parse_path
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.basePen import BasePen
from fontTools.misc.transform import Transform

class Out(BasePen):
    def __init__(s,k): super().__init__(None);s.o=[];s.k=k
    def n(s,*pts): return ' '.join(str(round(v*s.k)) for p in pts for v in p)
    def _moveTo(s,p): s.o.append('M'+s.n(p))
    def _lineTo(s,p): s.o.append('L'+s.n(p))
    def _curveToOne(s,a,b,c): s.o.append('C'+s.n(a,b,c))
    def _closePath(s): s.o.append('Z')
    def _endPath(s): pass

def tf(t):
    m=Transform()
    for f,a in re.findall(r'(\w+)\(([^)]*)\)',t or ''):
        v=[float(q) for q in re.split(r'[ ,]+',a.strip())]
        if f=='translate': m=m.translate(*(v+[0])[:2])
        elif f=='scale': m=m.scale(v[0],v[-1])
        elif f=='rotate':
            import math; m=m.rotate(math.radians(v[0]))
        elif f=='matrix': m=m.transform(tuple(v))
        else: raise SystemExit('unknown '+f)
    return m
def flat(svg,k=1000):
    """[path text, even-odd?] of every path in an svg snippet, drawn in place"""
    out=Out(k);eo=False
    def walk(e,m):
        nonlocal eo
        m=m.transform(tf(e.get('transform')))
        if e.tag=='path':
            eo|=e.get('fill-rule')=='evenodd'
            parse_path(e.get('d'),TransformPen(out,m))
        for c in e: walk(c,m)
    walk(X.fromstring('<g>'+svg+'</g>'),Transform())
    return ''.join(out.o),eo
art={}
for n,s in dict(marahuyo=L.text(25,23.5,'MARAHUYO',4.6,'x','bb',tr=.1),voucher=L.text(25,30,'VOUCHER',4.6,'x','bb',tr=.1),keepsake=L.text(25,30,'YOUR KEEPSAKE',3.4,'x','bb',tr=.1),card=L.text(25,30,'GIFT CARD',4.6,'x','bb',tr=.1),scan=L.text(25,79,'SCAN ME',4,'x','bb',tr=.14)).items():
    art[n]=flat(s)
full=X.fromstring(L.full(25,46,34,'#111111','#222222'))
g=list(full);wrap=lambda e:f'<g transform="{full.get("transform")}">{X.tostring(e).decode()}</g>'
art['sun'],art['name']=flat(wrap(g[0])),flat(wrap(g[1]))
letters={}
for ch in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_':
    letters[ch]=[flat(L.text(0,0,ch,1,'x','bb',a='s'))[0],round(L.tw(ch,'bb',1)*1000)]
col={}
for n,h in dict(espresso='#2C1E16',cream='#F5EFE6',gold='#C9963B').items():
    col[n]=dict(hex=h,cmyk=list(L.cmyk(*[v/255 for v in L.rgb(h)])))
col['ink']=dict(hex='#2C1E16',cmyk=[0,0,0,1]);col['cut']=dict(hex='#8F7A62',cmyk=[0,0,0,.5])
open(os.path.join(sys.argv[1],'art.js'),'w').write('// Made by make_art.py from the final logo and font files. Do not edit by hand.\nconst ART = '+json.dumps({k:{'d':v[0],'eo':v[1]} for k,v in art.items()}).replace('}, ','},\n')+';\nconst LETTERS = '+json.dumps(letters).replace('], ','],\n')+';\nconst INKS = '+json.dumps(col)+';\n')
print({k:len(v[0]) for k,v in art.items()},col)
