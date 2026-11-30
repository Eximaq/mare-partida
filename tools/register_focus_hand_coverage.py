"""Rebuild signed focus-hand alpha runs without changing source PNGs or archives.

HD_ASSET_ROOT may point to an already materialized checkout. Use --check to
verify the embedded authority, or --mask-json PATH to inspect its provenance.
The original registration equations are retained; no estimated hand outlines.
"""
import argparse, ast, base64, json, hashlib, gzip, io, os, zipfile
from pathlib import Path
from functools import lru_cache
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CODE=Path(__file__).resolve().parents[1]
ROOT=Path(os.environ.get('HD_ASSET_ROOT', CODE))
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check', action='store_true')
parser.add_argument('--mask-json', type=Path)
args=parser.parse_args()
def read_json(p):
 return json.loads(p.read_bytes() if p.exists() else gzip.decompress(Path(str(p)+'.gz').read_bytes()))
def constants(file):
 out={}
 for n in ast.parse((CODE/'tools'/file).read_text()).body:
  if isinstance(n,ast.Assign):
   try:v=ast.literal_eval(n.value)
   except (ValueError,TypeError):continue
   for t in n.targets:
    if isinstance(t,ast.Name):out[t.id]=v
 return out
weapon=read_json(ROOT/'tools/rework-weapon-layers-hd/index.json')
pool={}
for folder in ['rework-weapon-layers-hd','rework-base-hd','rework-modular-outfits-hd']:
 d=ROOT/'tools'/folder
 for h,r in read_json(d/'archives/archive-index.json')['sources'].items():pool.setdefault(h,(d,r))
archives={}
def opened(p):
 if p not in archives:archives[p]=zipfile.ZipFile(p)
 return archives[p]
def reg(file):
 z=opened(ROOT/'tools/rework-combat-wardrobe'/file)
 name=next(n for n in z.namelist() if n in ['registration.json','register.json'])
 return json.loads(z.read(name))
@lru_cache(maxsize=140)
def source(h):
 if h in pool:
  d,r=pool[h];raw=opened(d/'archives'/r['archive']).read(r['path'])
 else:
  p=ROOT/'tools/rework-combat-wardrobe/assets'/f'{h}.png'
  if p.exists():raw=p.read_bytes()
  else:
   for name in ['north-staff-wardrobe.zip','north-focus-gloves.zip','staff-gloves.zip','orb-gloves.zip','scepter-profile-gloves.zip']:
    z=opened(ROOT/'tools/rework-combat-wardrobe'/name)
    if h+'.png' in z.namelist():raw=z.read(h+'.png');break
   else:raise ValueError('No source '+h)
 if hashlib.sha256(raw).hexdigest()!=h:raise ValueError('Source changed '+h)
 return np.array(Image.open(io.BytesIO(raw)).convert('RGBA'))
yy,xx=np.indices((640,640));masks={};sources={};staff_masks={};meta={}
def store(key,alpha,refs):
 alpha=np.asarray(alpha,dtype='uint8')
 flat=alpha.ravel();change=np.flatnonzero(np.diff(np.r_[0,flat,0])).tolist()
 runs=[]
 for a,b in zip(change,change[1:]):
  if flat[a]:runs.extend([int(a),int(b-a),int(flat[a])])
 masks[key]=runs;sources[key]=refs
 meta[key]={'pixels':int(np.count_nonzero(alpha)),'opaque':int(np.sum(alpha==255))}
 return key
def layer(d,name):return next(l for l in d['layers'] if l['id']==name)
def point(p,k):return np.array([p[k]['x'],p[k]['y']])*4

# Reuse the exact authored-hand ownership equations from north_focus_anatomy.
master=next(r for r in weapon['records'] if r['id']=='orb17-north-native-layers')
staff=next(r for r in weapon['records'] if r['id']=='relicary121-north-original-base17-native-item-candidate')
d=master['basePack']['pack']['directions']['north']; pins=reg('north-focus-gloves.zip')['pins']
for f,pose in enumerate(d['poses']):
 for side,joint in [('near','RIGHT'),('far','LEFT')]:
  sha=layer(d,'forearm-hand-'+side)['frames'][f];fore=source(sha)[:,:,3]
  wrist=point(pose,joint+' ARM');axis=point(pose,joint+' HAND CENTER')-wrist
  free=(xx-wrist[0])*axis[0]+(yy-wrist[1])*axis[1]>=-2*np.linalg.norm(axis)
  hands={'hand':np.where(free,fore,0)};refs=[sha]
  if side=='far' and f in (2,6):
   seam=np.interp(yy,[263,268,273,277,282,288,291],[376,373,371,372,376,378,381])
   fingers=(xx>=seam)&(xx<397)&(yy>=263)&(yy<=290)
   upper=layer(d,'upper-arm-far')['frames'][f];refs.append(upper)
   hands={'hand':np.where(fingers,fore,0),'behind':np.where(fingers,source(upper)[:,:,3],0)}
  for name,mask in hands.items():store(f'north/{side}/{f}/normal/{name}',mask,refs)
  if side=='near':continue
  if pins[f].get('open'):
   hand=(xx-379)*31+(yy-342)*5>=-2*np.hypot(31,5)
   border=np.interp(xx,[380,383,386,389,392,395,398,400,402,405,408,411,414,417],[332,335,338,340,341,343,346,347,346,343,342,339,337,336])
   hand&=~((xx>=381)&(xx<=416)&(yy<border))
   store(f'north/far/{f}/open/hand',np.where(hand,source(pins[f]['open'])[:,:,3],0),[pins[f]['open']])
  grip='152e48d2429016680d1fcff03fa5e64cfddda3ff69bdccc2e3fd2ddb85f5f085'
  dx,dy=[int(np.floor(n+.5)) for n in staff['states'][f]['attachment']['matrix'][4:]]
  for name,mask in hands.items():store(f'north/far/{f}/staff/{name}',mask,refs)
  store(f'north/far/{f}/staff/grip',np.roll(source(grip)[:,:,3],(dy,dx),(0,1)),[grip])

# Lateral staff and scepter preserve their registered distal hand ownership.
side_staff=reg('staff-gloves.zip'); cfg=constants('register_staff_gloves.py')
near_track=read_json(ROOT/'tools/rework-combat-wardrobe/staff-hand-registration.json')
for f,pin in enumerate(side_staff['pins']['east']):
 near=source(pin['grip'])[:,:,3];far=source(pin['forearm-hand-far'])[:,:,3]
 arm=np.subtract(cfg['TIPS'][f],cfg['WRISTS'][f]);w=cfg['WRISTS'][f]
 distal=(xx-w[0])*arm[0]+(yy-w[1])*arm[1]>=0
 owner=np.zeros((640,640),bool)
 for start,n in near_track[f]:owner.ravel()[start:start+n]=True
 store(f'side/staff/left/{f}',np.where(distal,far,0),[pin['forearm-hand-far']])
 store(f'side/staff/right/{f}',np.where(owner,near,0),[pin['grip']])
sc=constants('register_scepter_profile_gloves.py')
profiles=next(r['states'] for r in weapon['orderedAttackProfiles'] if r['id']=='authored-ordered-124-east')
for f,state in enumerate(profiles):
 painted=source(sc['BODY'][f]);ref=source(sc['REFERENCE'][f]);changes=np.any(painted!=ref,2)&(yy>215)
 far=Image.new('RGBA',(640,640))
 for p in state['layers']:
  if p['id']=='gear':break
  far.alpha_composite(Image.fromarray(source(p['sha256'])))
 exposed=np.any(painted!=np.asarray(far),2)&(painted[:,:,3]>0)
 hand=next(l for l in state['layers'] if l['id']=='grip');front=source(hand['sha256'])[:,:,3]
 distal=np.zeros_like(front)
 for start,n in near_track[f]:distal.ravel()[start:start+n]=front.ravel()[start:start+n]
 distal[changes]=np.where(exposed,painted[:,:,3],0)[changes]
 store(f'side/scepter/right/{f}',distal,[sc['BODY'][f],sc['REFERENCE'][f],hand['sha256']])

# The orb has its own open far palm and the same measured near wrist.
orb=next(r for r in weapon['records'] if r['id']=='orb17-east-native-layers')['basePack']['pack']['directions']['east']
ep=next(r for r in weapon['orderedAttackProfiles'] if r['id']=='authored-orb-17-east')
palms=constants('register_orb_gloves.py')['PALM']
for f,p in enumerate(orb['poses']):
 body=source(ep['states'][f]['layers'][0]['sha256']);near=layer(orb,'forearm-hand-near');sha=near['frames'][f]
 axis=point(p,'RIGHT HAND CENTER')-point(p,'RIGHT ARM');start=point(p,'RIGHT ARM')-.6*axis
 store(f'side/orb/right/{f}',np.where((xx-start[0])*axis[0]+(yy-start[1])*axis[1]>=0,source(sha)[:,:,3],0),[sha])
 behind=Image.new('RGBA',(640,640))
 for l in orb['layers']:
  if l['id'] in ('upper-arm-far','forearm-hand-far') or l['slot'] in ('face','headBase','hair'):continue
  behind.alpha_composite(Image.fromarray(source(l['frames'][f] if l.get('frames') else l['source'])))
 wrist,tip=map(np.array,palms[f]);vec=tip-wrist
 free=((xx-wrist[0])*vec[0]+(yy-wrist[1])*vec[1]>=0)&((xx-wrist[0])**2+(yy-wrist[1])**2<55**2)&(xx>=343)&(yy>=227)
 own=np.abs(body.astype(int)-np.array(behind).astype(int)).max(2)>4
 store(f'side/orb/left/{f}',np.where(free&own,body[:,:,3],0),[ep['states'][f]['layers'][0]['sha256']])

# NORTH staff ownership comes from the same signed palette and protected-hand
# field used by register_north_staff_wardrobe. Extra body protection is left of
# the center and therefore cannot enter the far-hand domain.
nb=reg('north-staff-wardrobe.zip')
for wid,track in nb['items'].items():
 for f,row in enumerate(track['frames']):
  h=row['pose'];p=source(h);a=p[:,:,3];r,g,b=[p[:,:,j].astype(int) for j in range(3)]
  sole=int(np.where((a>75)&(yy>470)&(xx>180)&(xx<405))[0].max())
  mid=int(np.where((a>75)&(yy>sole-10)&(xx>180)&(xx<405))[1].mean())
  rawskin=(r>g+13)&(g>b+2)&(a>12)
  blue=(b>r+4)&(g>r)&(b>g)&(a>0)&(abs(xx-mid)<58)&(yy>300)&(yy<450)
  m=Image.fromarray(blue.astype('uint8')).copy();x=int(min(np.where(blue[350])[0],key=lambda k:abs(k-(mid-12))));ImageDraw.floodfill(m,(x,350),2);cut=np.asarray(m)==2
  for _ in range(4):cut|=(np.array(Image.fromarray(cut.astype('uint8')).filter(ImageFilter.MaxFilter(3)))>0)&(a>0)&~rawskin
  seam=int(np.where(cut)[0].min());rank=source(row['head']['material'])[:,:,0]
  skin=(rank==1) if int(wid)<126 else (rank>0)&(rank<6)
  reserved=source(row['mask'])[:,:,2]>0
  far=skin&reserved&(xx>mid+28)&(yy<398)
  near=skin&(xx<mid-36)&(yy>seam-3)&(yy<seam+77)
  bottom=float(np.percentile(yy[near],99));near&=yy>=bottom-33
  assert 300<near.sum()<1260 and 350<far.sum()<1180,(wid,f,near.sum(),far.sum())
  key=store('staff/'+h,np.where(near|far,a,0),[h,row['mask'],row['head']['material']]);staff_masks[h]=key
  meta[key].update({'weapon':wid,'frame':f,'near':int(near.sum()),'far':int(far.sum())})

payload={'masks':masks,'staff':staff_masks,'sources':sources,'meta':meta}
if args.mask_json:
 args.mask_json.parent.mkdir(parents=True,exist_ok=True)
 args.mask_json.write_text(json.dumps(payload,separators=(',',':')))
keys={};unique=[];seen={}
def varint(n,b):
 while n>127:b.append((n&127)|128);n>>=7
 b.append(n)
for key,runs in masks.items():
 signature=tuple(runs)
 if signature not in seen:
  seen[signature]=len(unique);binary=[];end=0
  for i in range(0,len(runs),3):
   start,n,alpha=runs[i:i+3];varint(start-end,binary);varint(n,binary);binary.append(alpha);end=start+n
  unique.append(base64.b64encode(bytes(binary)).decode())
 keys[key]=seen[signature]
start='// BEGIN GENERATED FOCUS HAND AUTHORITY'
end='// END GENERATED FOCUS HAND AUTHORITY'
block=start+'\n// Native alpha ownership from tools/register_focus_hand_coverage.py.\n// Keys bind the original hand poses; packed runs are delta-start/length/alpha.\nconst focusHandAuthority='+json.dumps({'keys':keys,'runs':unique},separators=(',',':'))+';\n'+end
file=CODE/'player-rework-weapon-native-hd.js';existing=file.read_text()
a=existing.index(start);b=existing.index(end,a)+len(end)
if args.check:
 assert existing[a:b]==block,'Embedded hand authority differs from signed native sources'
else:file.write_text(existing[:a]+block+existing[b:])
print(json.dumps({'masks':len(masks),'staff_receivers':len(staff_masks),'unique_masks':len(unique),'checked':args.check}))
