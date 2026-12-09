"""Pack generated 4x2 action sheets; never rescale individual poses.

Usage: python tools/pack_world_actions.py /path/to/generated_images
Source filenames and prompts are recorded in the asset provenance file.
The only image operations are exact cell extraction and uniform nearest-neighbor
2:1 reduction. Foot registration changes translation, never body proportions.
"""
from pathlib import Path
import json
import sys
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {
    'smith': 'exec-9ac2deac-e9b5-44dc-b9df-3e36f9c87792.png',
    'fisher': 'exec-5d068ac6-374d-4faf-954a-2d1e525a7998.png',
    'cook': 'exec-e35c0408-b393-42f7-bf9b-f9b99dde96a5.png',
    'porter': 'exec-bc7b7323-5fa2-4c3c-bb53-e92fabb03db0.png',
}
# Authoring coordinates are LOCAL to each original 384x512 cell. Metadata is
# converted once to the packed 192x256 grid. neutralHeight excludes raised tools.
SPECS = {
    'smith': dict(neutralHeight=398, feet=[(160,482)]*8,
        ms=[700,180,230,65,80,160,300,260],
        phases=['inspect','brace','anticipation','strike','contact','rebound','inspect','settle'],
        contacts={'hammer':[(292,350)]*8},
        events=[dict(frame=4,kind='hammer',contact='hammer',duration=.52)]),
    'fisher': dict(neutralHeight=351, feet=[(164,465),(163,465),(163,465),(163,465),(163,466),(163,466),(163,466),(163,466)],
        ms=[650,180,140,180,190,400,180,260],
        phases=['watch','bite','hook','reel','reel','catch','cast','settle'],
        contacts={'rod':[(350,279),(330,250),(343,91),(332,93),(326,76),(318,49),(360,176),(350,279)]},
        events=[dict(frame=1,kind='fisher-reel',contact='rod',duration=.69),
                dict(frame=5,kind='fisher-catch',contact='rod',duration=.35),
                dict(frame=6,kind='fisher-cast',contact='rod',duration=5.2)]),
    'cook': dict(neutralHeight=384, feet=[(192,472),(172,476),(161,476),(155,477),(167,457),(167,457),(182,455),(179,455)],
        ms=[450,200,90,170,110,120,400,460],
        phases=['stir','anticipation','toss','follow','receive','catch','stir','taste'],
        contacts={'pan':[(255,291),(229,343),(297,250),(317,129),(314,278),(259,300),(243,278),(231,270)]},
        events=[dict(frame=2,kind='cook-toss',contact='pan',duration=.49)]),
    'porter': dict(neutralHeight=420, feet=[(192,461),(194,461),(190,461),(190,461),(170,460),(188,460),(190,461),(190,461)],
        ms=[650,180,220,100,450,180,260,320],
        phases=['hold','brace','lower','contact','release','grasp','lift','settle'],
        contacts={'crate':[(247,284),(243,307),(258,424),(252,464),(246,464),(252,464),(255,318),(251,282)]},
        events=[dict(frame=3,kind='porter-unload',contact='crate',duration=.5)]),
}

def build(source_dir):
    atlas = Image.new('RGBA', (1536,1024), (0,0,0,0))
    clips = {}
    for row,(name,filename) in enumerate(SOURCES.items()):
        source = Image.open(source_dir/filename).convert('RGBA')
        assert source.size == (1536,1024), (name,source.size)
        spec = SPECS[name]
        frames = []
        for i in range(8):
            x,y = (i%4)*384,(i//4)*512
            cell = source.crop((x,y,x+384,y+512)).resize((192,256),Image.Resampling.NEAREST)
            # A visually meaningful opaque pixel may not touch a cut boundary.
            opaque = cell.getchannel('A').point(lambda v:255 if v>16 else 0)
            box = opaque.getbbox()
            assert box and min(box[:2])>0 and box[2]<192 and box[3]<256, (name,i,box)
            atlas.paste(cell,(i*192,row*256))
            frames.append(dict(rect=[i*192,row*256,192,256],
                foot=[v/2 for v in spec['feet'][i]], ms=spec['ms'][i],phase=spec['phases'][i],
                contacts={key:[v/2 for v in points[i]] for key,points in spec['contacts'].items()}))
        clips[name] = dict(neutralHeight=spec['neutralHeight']/2,idleFrame=0,rest=[2,4],
                          frames=frames,events=spec['events'])
    output = ROOT/'assets/world-living/occupational-actions-v2.webp'
    atlas.save(output,'WEBP',quality=92,method=6,exact=True)
    data = dict(version=2,image='assets/world-living/occupational-actions-v2.webp',width=1536,height=1024,
                humanHeight=105,clips=clips)
    encoded=json.dumps(data,ensure_ascii=False,separators=(',',':'))
    (ROOT/'world-ambient-actions-data.js').write_text(
        '/* Authored poses: local frame coordinates, fixed body scale and explicit contacts. */\n'
        "'use strict';\n((root)=>{\n const data="+encoded+';\n'
        " root.MareAmbientActionData=data;if(typeof module!=='undefined')module.exports=data;\n})(globalThis);\n")
    print(json.dumps(dict(file=str(output),bytes=output.stat().st_size,frames=32,decodedBytes=1536*1024*4,
                         neutralHeights={k:v['neutralHeight'] for k,v in clips.items()})))

if __name__=='__main__':
    build(Path(sys.argv[1]))
