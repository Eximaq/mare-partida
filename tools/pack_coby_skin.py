#!/usr/bin/env python3
"""Pack real generated Coby poses without resampling or painting source pixels.

Input: one 8-column / 3-row RGBA source per clip (south, north, east).
Foreground components, rather than equal-cell cuts, retain extended weapon tips.
West is an exact per-pose horizontal mirror. Scaling is constant for a whole
clip/direction and uses its standing endpoint poses, preserving crouch/recoil.
"""
import argparse
import hashlib
import json
import shutil
import statistics
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT=Path(__file__).resolve().parents[1]
DIRECTIONS=('south','north','east','west')
LOADOUTS=[
 {'id':'sword_sabre','classId':'sword','name':'Sabre de Convés','prop':'sabre'},
 {'id':'brawler_bare','classId':'brawler','name':'Punhos do Aprendiz','prop':'bare'},
 {'id':'gunner_rifle','classId':'gunner','name':'Mosquete do Grumete','prop':'rifle'},
 {'id':'rogue_dual_daggers','classId':'rogue','name':'Facas de Convés','prop':'dual_daggers'},
 {'id':'cyborg_cannon','classId':'cyborg','name':'Canhão de Oficina Naval','prop':'cannon'},
 {'id':'strategist_staff','classId':'strategist','name':'Vassoura do Convés','prop':'broom'},
 {'id':'healer_staff','classId':'healer','name':'Lanterna do Grumete','prop':'lantern_staff'},
]
EXTRA=[
 ('special_sword_tide','sword_sabre','special'),
 ('special_sword_horizon','sword_sabre','special'),
 ('guard_brawler_bare','brawler_bare','guard'),
 ('burst_gunner_rifle','gunner_rifle','burst'),
 ('dance_rogue_dual_daggers','rogue_dual_daggers','dance'),
 ('taunt_cyborg_cannon','cyborg_cannon','taunt'),
 ('guard_cyborg_cannon','cyborg_cannon','guard'),
 ('channel_strategist_staff','strategist_staff','channel'),
 ('channel_healer_staff','healer_staff','channel'),
 ('bless_healer_staff','healer_staff','bless'),
 ('cast_palm_shared','brawler_bare','cast'),
]
SKILLS={
 'sword':[{'name':'Corte de Maré','clip':'special_sword_tide','vfx':'corteMare'},{'name':'Arco do Horizonte','clip':'special_sword_horizon','vfx':'arcoHorizonte'}],
 'brawler':[{'name':'Impacto de Âncora','clip':'attack_brawler_bare','vfx':'impactoAncora','bodyShared':True},{'name':'Fôlego de Ferro','clip':'guard_brawler_bare','vfx':'folegoFerro'}],
 'gunner':[{'name':'Disparo Preciso','clip':'attack_gunner_rifle','vfx':'disparoPreciso','bodyShared':True},{'name':'Rajada de Estilhaços','clip':'burst_gunner_rifle','vfx':'rajadaEstilhacos'}],
 'rogue':[{'name':'Ataque ao Ponto Fraco','clip':'attack_rogue_dual_daggers','vfx':'pontoFraco','bodyShared':True},{'name':'Dança das Adagas','clip':'dance_rogue_dual_daggers','vfx':'dancaAdagas'}],
 'cyborg':[{'name':'Protocolo de Provocação','clip':'taunt_cyborg_cannon','vfx':'protocoloProvocacao'},{'name':'Blindagem Ativa','clip':'guard_cyborg_cannon','vfx':'blindagemAtiva'}],
 'strategist':[{'name':'Chama Concentrada','clip':'channel_strategist_staff','vfx':'chamaConcentrada','bodyShared':True},{'name':'Tempestade das Correntes','clip':'channel_strategist_staff','vfx':'tempestadeCorrentes','bodyShared':True}],
 'healer':[{'name':'Maré Restauradora','clip':'channel_healer_staff','vfx':'mareRestauradora'},{'name':'Bênção do Farol','clip':'bless_healer_staff','vfx':'bencaoFarol'}],
}

def sha(data): return hashlib.sha256(data).hexdigest()
def dump(path,data): path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def clip_specs():
 specs=[]
 for loadout in LOADOUTS:
  for kind in ('idle','walk','attack','hurt'):
   specs.append((kind+'_'+loadout['id'],loadout['id'],loadout['classId'],kind))
 for name,loadout,kind in EXTRA:
  cls=next(l['classId'] for l in LOADOUTS if l['id']==loadout)
  specs.append((name,loadout,'all' if name=='cast_palm_shared' else cls,kind))
 return specs

def main_components(im,name):
 a=np.asarray(im)
 mask=a[:,:,3]>=48
 labels,count=ndimage.label(mask)
 slices=ndimage.find_objects(labels)
 sizes=np.bincount(labels.ravel())
 candidates=[i for i in range(1,count+1) if sizes[i]>=1500]
 if len(candidates)<24:
  raise ValueError(f'{name}: only {len(candidates)} substantial silhouettes; expected 24')
 candidates=sorted(candidates,key=lambda i:sizes[i],reverse=True)[:24]
 def box(i):
  ys,xs=slices[i-1]
  return [xs.start,ys.start,xs.stop,ys.stop]
 boxes={i:box(i) for i in candidates}
 # Main connected figures dominate smaller disconnected blade/lantern details.
 ordered=sorted(candidates,key=lambda i:(boxes[i][1]+boxes[i][3])/2)
 rows=[sorted(ordered[r*8:(r+1)*8],key=lambda i:(boxes[i][0]+boxes[i][2])/2) for r in range(3)]
 result=[]
 for row in rows:
  result.append([boxes[i][:] for i in row])
 # Include disconnected small details when clearly nearest to their figure.
 for label in range(1,count+1):
  if label in candidates or sizes[label]<12: continue
  small=box(label);cx=(small[0]+small[2])/2;cy=(small[1]+small[3])/2
  def distance(b):
   return max(b[0]-cx,0,cx-b[2])**2+max(b[1]-cy,0,cy-b[3])**2
  rr,cc=min(((r,c) for r in range(3) for c in range(8)),key=lambda rc:distance(result[rc[0]][rc[1]]))
  b=result[rr][cc]
  if distance(b)<(im.width/25)**2:
   b[:]=[min(b[0],small[0]),min(b[1],small[1]),max(b[2],small[2]),max(b[3],small[3])]
 # A crop may include its own antialiasing fringe, never another figure.
 for r,row in enumerate(result):
  for c,b in enumerate(row):
   b[:]=[max(0,b[0]-2),max(0,b[1]-2),min(im.width,b[2]+2),min(im.height,b[3]+2)]
   foreign=sum(np.count_nonzero(labels[b[1]:b[3],b[0]:b[2]]==i) for i in candidates if i!=rows[r][c])
   if foreign>24: raise ValueError(f'{name}: overlapping crop at {r}/{c}: {foreign} foreign pixels')
 return result

def landmarks(frame):
 a=np.asarray(frame).astype(np.int16);r,g,b,alpha=(a[:,:,i] for i in range(4))
 opaque=alpha>=80
 pink=opaque&(r>g+25)&(b>g+12)&(r>100)&(b>70)
 py,px=np.nonzero(pink)
 if len(px)<100: raise ValueError('Missing recognizable pink hair')
 head_top=int(py.min());head_size=(int(px.max()-px.min()+1)+int(py.max()-py.min()+1))/2
 yy=np.arange(a.shape[0])[:,None]
 shoe=opaque&(r>125)&(g>120)&(b>100)&(r>=b)&(np.maximum(np.maximum(r,g),b)-np.minimum(np.minimum(r,g),b)<65)&(yy>head_top+.76*(a.shape[0]-head_top))
 sy,sx=np.nonzero(shoe)
 if len(sx)<15: raise ValueError('No clear white shoe anchor')
 left,right=int(sx.min()),int(sx.max())
 near=opaque.copy();near[:max(0,int(sy.max())-5),:]=False;near[:, :max(0,left-3)]=False;near[:,min(a.shape[1],right+4):]=False
 fy,fx=np.nonzero(near)
 foot_y=int(fy.max())+1 if len(fy) else int(sy.max())+2
 return {'anchor':[(left+right)/2,foot_y],'bodyHeight':foot_y-head_top+2,'headSize':head_size}

def read_sheet(path):
 im=Image.open(path).convert('RGBA')
 boxes=main_components(im,path.stem)
 rows={}
 for ri,direction in enumerate(DIRECTIONS[:3]):
  frames=[]
  for box in boxes[ri]:
   frame=im.crop(box)
   frames.append({'image':frame,'sourceRect':box,'landmarks':landmarks(frame)})
  rows[direction]=frames
 return rows

def build(source,out,partial=False):
 specs=clip_specs();missing=[name for name,_,_,_ in specs if not(source/(name+'.png')).exists()]
 if missing and not partial: raise ValueError('Missing source clips: '+', '.join(missing))
 out.mkdir(parents=True,exist_ok=True)
 atlas={'version':1,'skinId':'visual_completo_coby','title':'Coby — Tripulação da Alvida','sourceCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),'approved':True,'productionEnabled':not missing,'cosmeticOnly':True,'worldBodyHeight':96,'worldPresentation':{'mirrorWest':True},'directions':list(DIRECTIONS),'loadouts':LOADOUTS,'sources':{},'clips':{},'skills':SKILLS,'notes':['Approved Coby design: early Alvida era.','One thematic cosmetic appearance per class; functional equipment and attributes are unchanged.','Source poses are generated images; west is an exact mirror of east.','Pixels are cropped and translated without resizing, repainting or palette changes.']}
 source_records={};parsed={};errors=[]
 for name,loadout,cls,kind in specs:
  file=source/(name+'.png')
  if not file.exists():continue
  try:parsed[name]=read_sheet(file)
  except ValueError as e:
   if not partial:raise
   errors.append(str(e))
   continue
 for name,loadout,cls,kind in specs:
  if name not in parsed or 'idle_'+loadout not in parsed:continue
  native=parsed[name];idle=parsed['idle_'+loadout]
  source_hash=sha((source/(name+'.png')).read_bytes())
  size=512 if kind in ('idle','walk') else 640;pivot=(size//2,448 if size==512 else 552)
  clip={'id':name,'loadout':loadout,'classId':cls,'kind':kind,'framesPerDirection':8,'loop':kind in ('idle','walk'),'fps':5 if kind=='idle' else 8 if kind=='walk' else 12,'contactFrame':None if kind in ('idle','walk','hurt','guard','taunt','bless') else 4,'directions':{},'frames':{},'complete':True}
  packed={};source_records[name]={'sourceSha256':source_hash,'sourceFile':name+'.png','grid':[8,3],'frames':{}}
  for direction in DIRECTIONS[:3]:
   frames=native[direction]
   # Every action was authored with neutral/ready poses at frames 0 and 7.
   # Hair silhouettes change between sheets; they are not a reliable ruler.
   # Keep one scale over the full cycle so recoil/crouches stay visibly lower.
   calibration=frames if kind in ('idle','walk') else [frames[0],frames[7]]
   body_height=round(statistics.median(f['landmarks']['bodyHeight'] for f in calibration),3)
   canvas=Image.new('RGBA',(size*4,size*2));metadata=[];cells=[]
   for i,f in enumerate(frames):
    image=f['image'];ax,ay=f['landmarks']['anchor'];dx=round(pivot[0]-ax);dy=round(pivot[1]-ay)
    if dx<0 or dy<0 or dx+image.width>size or dy+image.height>size:raise ValueError(f'{name}/{direction}/{i}: does not fit without clipping')
    cell=Image.new('RGBA',(size,size));cell.paste(image,(dx,dy));cells.append(cell)
    rect=[(i%4)*size,(i//4)*size,size,size]
    canvas.paste(cell,(rect[0],rect[1]))
    visible=cell.getchannel('A').point(lambda v:255 if v>=48 else 0).getbbox()
    metadata.append({'rect':rect,'anchor':list(pivot),'visibleBounds':list(visible),'rgbaSha256':sha(cell.tobytes())})
   packed[direction]={'canvas':canvas,'cells':cells,'metadata':metadata,'bodyHeight':body_height,'pivot':pivot}
   source_records[name]['frames'][direction]=[{'sourceRect':f['sourceRect'],'landmarks':f['landmarks']} for f in frames]
  east=packed['east'];west=Image.new('RGBA',(size*4,size*2));west_frames=[]
  for i,(cell,meta) in enumerate(zip(east['cells'],east['metadata'])):
   mirrored=cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
   rect=meta['rect'];west.paste(mirrored,(rect[0],rect[1]));l,t,r,b=meta['visibleBounds']
   west_frames.append({'rect':rect,'anchor':[size-1-pivot[0],pivot[1]],'visibleBounds':[size-r,t,size-l,b],'rgbaSha256':sha(mirrored.tobytes())})
  packed['west']={'canvas':west,'metadata':west_frames,'bodyHeight':east['bodyHeight'],'pivot':(size-1-pivot[0],pivot[1])}
  target=out/'atlases'/name;target.mkdir(parents=True,exist_ok=True)
  for direction,p in packed.items():
   file=target/(direction+'.png');p['canvas'].save(file,optimize=True)
   key=name+'__'+direction
   atlas['sources'][key]={'file':file.relative_to(out).as_posix(),'sha256':sha(file.read_bytes()),'size':list(p['canvas'].size),'sourceSha256':source_hash,'sampling':'original RGBA pixels, translation and exact west mirror; no resampling'}
   clip['directions'][direction]={'source':key,'scale':96/p['bodyHeight'],'bodyHeight':p['bodyHeight'],'frameSize':[size,size],'pivot':list(p['pivot'])}
   clip['frames'][direction]=p['metadata']
  atlas['clips'][name]=clip
 if errors:atlas['productionEnabled']=False
 atlas['counts']={'classes':7,'loadouts':7,'physicalClips':len(atlas['clips']),'sourceSheets':len(atlas['clips']),'sourceFrames':len(atlas['clips'])*24,'atlases':len(atlas['sources']),'frames':len(atlas['clips'])*32,'mirroredFrames':len(atlas['clips'])*8}
 dump(out/'atlas.json',atlas)
 if (source/'icon.png').exists():shutil.copyfile(source/'icon.png',out/'icon.png')
 manifest={'skinId':atlas['skinId'],'title':atlas['title'],'approved':True,'productionEnabled':atlas['productionEnabled'],'cosmeticOnly':True,'counts':atlas['counts'],'files':[{'file':s['file'],'sha256':s['sha256'],'size':s['size']} for s in atlas['sources'].values()]}
 if (out/'icon.png').exists():manifest['icon']={'file':'icon.png','sha256':sha((out/'icon.png').read_bytes())}
 dump(out/'manifest.json',manifest)
 dump(out/'provenance.json',{'tool':'image_gen.imagegen','designApproval':'User approved the Coby turnaround on 2026-12-01.','character':'Coby / Koby, early Alvida crew era, One Piece','referenceUrls':['https://one-piece.com/character/Coby/index.html','https://one-piece.com/anime/1/index.html'],'rights':'AI-generated fan-game artwork for the requested project; character rights remain with their respective owners.','processing':'Connected-silhouette extraction, original pixels, foot translation, per-clip constant scale, exact east-to-west mirror. No generated poses counted twice as originals.','sources':source_records})
 print(json.dumps({'counts':atlas['counts'],'productionEnabled':atlas['productionEnabled'],'missing':missing,'errors':errors},ensure_ascii=False))

if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('--source',type=Path,required=True)
 parser.add_argument('--output',type=Path,default=ROOT/'assets/skins/visual-completo/coby')
 parser.add_argument('--partial',action='store_true')
 args=parser.parse_args();build(args.source.resolve(),args.output.resolve(),args.partial)
