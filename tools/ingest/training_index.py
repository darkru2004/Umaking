#!/usr/bin/env python3
"""Build local trainer candidate indexes; no release or formula certification."""
import argparse, hashlib, json, re, collections, datetime
from pathlib import Path

CORE=('skills','character-cards','support-cards','ko/layout_data')
EXTRA=('factors','evolutions','support_effects','scenarios','static/scenarios','static/scenario_factors','scenario-names','ko/db-files/succession_relation','ko/db-files/succession_relation_member','db-files/succession_relation','db-files/succession_relation_member','ko/foresight/model','ko/foresight/predicted_releases','ko/foresight/timeline','ko/gacha/char-standard','ko/gacha/support-standard','training_events/char','training_events/char_card','training_events/friend','training_events/group','training_events/scenario','training_events/shared','training_events/sr','training_events/ssr')

def read(root,manifest,key):
    h=manifest.get(key,''); stem=key.rsplit('/',1)[-1]+'.'+h
    if not re.fullmatch(r'[0-9a-f]{8}',h): return None
    for p in list(root.glob(stem+'*.json'))+[root/(key+'.'+h+'.json'),root/'payloads'/(key+'.'+h+'.json')]:
        if not p.is_file(): continue
        if not re.fullmatch(re.escape(stem)+r'( \(\d+\))?\.json',p.name): continue
        raw=p.read_bytes()
        if hashlib.sha256(raw).hexdigest().startswith(h): return json.loads(raw),hashlib.sha256(raw).hexdigest()
    return None

def build(root,asof):
    m=json.loads((root/'umamusume.json').read_bytes()); loaded={k:read(root,m,k) for k in CORE+EXTRA}
    if any(loaded[k] is None for k in CORE): raise ValueError('Missing or invalid core input')
    skills,chars,supports,layout=[loaded[k][0] for k in CORE]
    skillids={str(s['id']) for s in skills}; inherited=collections.defaultdict(set)
    for s in skills:
        if isinstance(s.get('gene_version'),dict): inherited[str(s['gene_version']['id'])].add(str(s['id']))
    allids=skillids|set(inherited); audit={}; results={}
    for server in ('KR','JP'):
        kr=server=='KR'; cs={}; ss={}; reverse=collections.defaultdict(list); issues=[]; timeline=[]
        def release(r):
            dt=r.get('release_ko' if kr else 'release'); return dt, ('unknown' if not dt else 'source_released' if dt<=asof else 'source_scheduled')
        def links(owner,groups):
            out={}
            for group,values in groups.items():
                out[group]=[str(v) for v in values]
                for v in out[group]:
                    reverse[v].append({'owner':owner,'via':group})
                    if v not in allids: issues.append({'owner':owner,'via':group,'skillId':v})
            return out
        for r in chars:
            ident=str(r['card_id']); dt,status=release(r); owner='character:'+ident
            groups={k:r.get(k+'_ko',r[k]) if kr else r[k] for k in ('skills_unique','skills_innate','skills_awakening','skills_event')}
            cs[ident]={'characterId':str(r['char_id']),'releaseDate':dt,'availability':status,'skills':links(owner,groups),'aptitude':r['aptitude'],'baseStats':r['base_stats'],'statBonus':r['stat_bonus'],'rawCard':r}
            timeline.append({'id':owner,'date':dt,'availability':status,'jpReleaseDate':r.get('release'),'name':r.get('name_ko' if kr else 'name_jp')})
        for r in supports:
            ident=str(r['support_id']); dt,status=release(r); owner='support:'+ident
            ss[ident]={'characterId':str(r['char_id']),'releaseDate':dt,'availability':status,'type':r['type'],'rarity':r['rarity'],'skills':links(owner,{'event':r['event_skills'],'hint':r['hints']['hint_skills']}),'effectRows':r['effects'],'unique':r.get('unique'),'rawCard':r}
            timeline.append({'id':owner,'date':dt,'availability':status,'jpReleaseDate':r.get('release'),'name':r.get('name_ko' if kr else 'name_jp')})
        timeline.sort(key=lambda r:(r['date'] is None,r['date'] or '',r['id']))
        results[server]={'server':server,'asOf':asof,'patchId':None,'researchOnly':True,'characters':cs,'supports':ss,'skillSources':dict(reverse),'inheritanceParents':{k:sorted(v) for k,v in inherited.items()},'evolutionCandidates':{str(s['id']):s['evo'] for s in skills if 'evo' in s},'timeline':timeline,'upcomingSource':layout.get('right_nav_upcoming') if kr else None,'notes':['Dates are source claims, not official confirmation. Missing KR date is unknown, not a prediction.','JP and KR candidate skill availability and effect patches not certified. Raw support effect column meanings not verified.','Inherited IDs map to skills, not a compatibility or factor probability formula.']}
        audit[server]={'characters':dict(collections.Counter(r['availability'] for r in cs.values())),'supports':dict(collections.Counter(r['availability'] for r in ss.values())),'linkedSkillIds':len(reverse),'linkCount':sum(map(len,reverse.values())),'unresolvedLinks':issues,'inheritanceIds':len(inherited),'evolutionParents':sum('evo' in s for s in skills)}
    inventory={k:{'hash':m.get(k),'sha256':v[1] if v else None,'status':'verified_local' if v else 'missing','url':'https://gametora.com/data/umamusume/'+k+'.'+m[k]+'.json' if k in m else None} for k,v in loaded.items()}
    return results,{'asOf':asof,'sources':inventory,'audit':audit}

def main():
    p=argparse.ArgumentParser();p.add_argument('input',type=Path);p.add_argument('output',type=Path);p.add_argument('--as-of',required=True,type=datetime.date.fromisoformat);a=p.parse_args()
    out=a.output.resolve();repo=Path(__file__).resolve().parents[2]
    if (repo/'.git').exists() and (out==repo or repo in out.parents): p.error('private output must be outside repository')
    results,audit=build(a.input,a.as_of.isoformat());out.mkdir(parents=True,exist_ok=True)
    for key,obj in [('kr-training',results['KR']),('jp-training',results['JP']),('training-audit',audit)]:
        (out/(key+'.json')).write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({k:{**v,'unresolvedLinks':len(v['unresolvedLinks'])} for k,v in audit['audit'].items()},ensure_ascii=False))
if __name__=='__main__':main()
