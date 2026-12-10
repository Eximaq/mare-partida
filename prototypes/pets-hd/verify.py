import hashlib,json,sys
from PIL import Image
from pathlib import Path
P=Path(sys.argv[1] if len(sys.argv)>1 else '.')
m=json.loads((P/'manifest.json').read_text())
PETS=m['pets']; W,H=m['cell']
assert m['fps']==24 and m['animationRevision']==3
assert m['directions']==['south','north','east','west']
mappings={p['id']:p['name'] for p in PETS}
assert len(mappings)==len(set(mappings.values()))==len(PETS)==10
assert mappings==m['namesById']
assert all(p['rank'] in ['D','C','B','A','S'] for p in PETS)
count=0
clean=0
preserved=0
expected={'chouchou':[2],**{i:list(range(4)) for i in ['hattori','suu','karoo','salome','komachiyo','onimaru']}}
old_dir=Path(sys.argv[2]) if len(sys.argv)>2 else None
old=json.loads((old_dir/'manifest.json').read_text()) if old_dir else None
def shape(i):
 a=i.getchannel('A')
 return a.crop(a.getbbox()).resize((48,48),Image.Resampling.NEAREST).point(lambda p:255 if p>=145 else 0).tobytes()
for pet in PETS:
 for d in range(4):
  for act in ['idle','move','gesture']:
   c=pet['clips'][act]
   n=c['frames']; C=c['cols']; R=c['rowsPerDirection']
   assert c['file']==f"sprites/{pet['id']}-{act}.webp"
   assert c['loop']==(act!='gesture') and n>12
   atlas=Image.open(P/c['file']).convert('RGBA')
   assert atlas.size==(W*C,H*R*4)
   def f(i):
    x=i%C*W;y=(d*R+i//C)*H
    return atlas.crop((x,y,x+W,y+H))
   fs=[f(i) for i in range(n)]
   for i,img in enumerate(fs):
    bb=img.getbbox()
    assert bb and bb[0]>0 and bb[1]>0 and bb[2]<W and bb[3]<H,(pet['id'],d,act,i,bb)
   hashes={hashlib.sha256(i.tobytes()).hexdigest() for i in fs}
   assert len(hashes)==c['uniqueFramesByDirection'][d]
   if act=='idle': idle=fs[0]
   elif act=='gesture':
    assert fs[0].tobytes()==fs[-1].tobytes()==idle.tobytes()
    assert shape(idle)!=shape(fs[n//2]),(pet['id'],d,'gesture without shape change')
   else:
    assert shape(fs[0])!=shape(fs[n//2]),(pet['id'],d,'movements are a translation')
   scoped=act!='idle' and d in expected.get(pet['id'],[])
   if scoped:
    seq=[hashlib.sha256(img.tobytes()).hexdigest() for img in fs]
    k=c['keyPoseFrames'][str(d)]
    assert len(set(seq))==4
    assert k==[0]+[i for i in range(1,n) if seq[i]!=seq[i-1]]
    assert len(k)==(4 if act=='move' else 5)
    clean+=1
   elif old:
    oc=next(p for p in old['pets'] if p['id']==pet['id'])['clips'][act]
    oat=Image.open(old_dir/oc['file']).convert('RGBA')
    assert oc['frames']==n
    for i,z in enumerate(fs):
     x=i%oc['cols']*W;y=(d*oc['rowsPerDirection']+i//oc['cols'])*H
     assert z.tobytes()==oat.crop((x,y,x+W,y+H)).tobytes(), (pet['id'],act,d,i)
    preserved+=1
   count+=n
assert clean==50
print(f'{clean} clipes reconstruídos com poses inteiras; {preserved} clipes fora do escopo comparados quadro a quadro.')
print(f'10 IDs e nomes únicos, 120 clipes em 4 direções, {count} frames sem recorte; poses-chave e volta dos gestos ao repouso verificadas.')
