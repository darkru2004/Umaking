#!/usr/bin/env python3
"""Local-only candidate datasets. Never certify a patch from a manifest hash."""
import argparse, copy, hashlib, json, re
from pathlib import Path
from datetime import date, datetime, timezone

KEYS = ('skills','ko/skills','character-cards','support-cards','racetracks','racetracks_extended','static/skill_conditions','static/skill_condition_values','static/skill_effect_values','ko/events/champions-meeting','ko/events/league-of-heroes','ko/layout_data')

def load(root):
    manifest=json.loads((root/'umamusume.json').read_bytes())
    data={}; sources={}
    for key in KEYS:
        h=manifest[key]; stem=key.split('/')[-1]+'.'+h
        matches=[p for p in root.glob(stem+'*.json') if re.fullmatch(re.escape(stem)+r'( \(\d+\))?\.json',p.name)]
        valid=[p for p in matches if hashlib.sha256(p.read_bytes()).hexdigest().startswith(h)]
        if not valid: raise ValueError('missing or hash mismatch: '+key)
        raw=valid[0].read_bytes(); data[key]=json.loads(raw)
        sources[key]={'id':'gametora:'+key,'title':key,'url':'https://gametora.com/data/umamusume/'+key+'.'+h+'.json','retrievedAt':datetime.fromtimestamp(valid[0].stat().st_mtime,timezone.utc).isoformat(),'license':None,'redistribution':'unknown','notes':'Local file mtime, not official publication date; SHA256 '+hashlib.sha256(raw).hexdigest()}
    return data,sources

def overlay(base, override):
    result=copy.deepcopy(base)
    for k,v in override.items():
        result[k]=overlay(result[k],v) if isinstance(v,dict) and isinstance(result.get(k),dict) else copy.deepcopy(v)
    return result

def record(kind, ident, name, keys, payload, status='unknown', note='Patch and availability not certified', released=None):
    src=['gametora:'+k for k in keys]
    return {'id':kind+':'+str(ident),'kind':kind,'name':name or str(ident),'sourceIds':src,'sourceRecordIds':{s:str(ident) for s in src},'availability':status,'releasedAt':released,'evidence':{'sourceIds':src,'status':'derived','notes':note,'confidence':'medium' if status!='unknown' else 'low'},'payload':payload}

def build(d,sources,server,asof):
    kr=server=='KR'; rows=[]; warnings=[]; old={r['id']:r for r in d['ko/skills']}; course={}; inherit={}
    for r in d['skills']:
        b={k:v for k,v in r.items() if k!='loc'}; ov=(r.get('loc') or {}).get('ko',{}) if kr else {}; eff=overlay(b,ov)
        status='unreleased' if kr and 'ko' in r.get('unreleased',[]) else 'unknown'
        keys=['skills']; historic=old.get(r['id']) if kr else None
        if historic is not None: keys.append('ko/skills')
        gene=eff.get('gene_version')
        if isinstance(gene,dict) and 'id' in gene: inherit.setdefault(str(gene['id']),[]).append(str(r['id']))
        rows.append(record('skill',r['id'],eff.get('name_ko') if kr else eff.get('jpname'),keys,{'candidate':eff,'overrideFields':sorted(ov),'standaloneKrConditionGroups':historic.get('condition_groups') if historic else None,'conditionConflict':historic is not None and historic.get('condition_groups')!=eff.get('condition_groups'),'baseTimeUnit':'raw/unverified','effectUnit':'raw/unverified','simulationReady':False},status))
    for key,kind,idkey in [('character-cards','character','card_id'),('support-cards','support','support_id')]:
        for r in d[key]:
            release=r.get('release_ko' if kr else 'release'); status='unknown' if not release else ('released' if date.fromisoformat(release)<=asof else 'unreleased')
            rows.append(record(kind,r[idkey],r.get('name_ko' if kr else 'name_jp'),[key],{'candidate':r,'releaseDate':release,'datePrecision':'day','simulationReady':False},status,'Source date only; official release and patch unverified'))
    names={str(r['id']):r for r in d['racetracks_extended']}
    for t in d['racetracks']:
        for c in t['courses']:
            ident=c['id']; issues=[]
            for field in ('corners','straights','slopes','phases','laps','noMansLand'):
                for x in c[field]:
                    if not 0<=x['start']<x['end']<=c['length']: issues.append({'field':field,'segment':x})
            course[ident]=(t,c,issues)
            if issues: warnings.append({'courseId':str(ident),'issues':issues})
            n=names.get(str(t['id']),{}); name=n.get('name_ko' if kr else 'name_ja',str(t['id']))+' '+str(c['length'])+'m'
            rows.append(record('course',ident,name,['racetracks','racetracks_extended'],{'trackId':str(t['id']),'geometry':c,'distanceUnit':'m','slopeUnit':'raw/unverified','issues':issues,'simulationReady':False},note='Shared geometry; server-specific historical version unknown'))
    if kr:
        for key,mode in [('ko/events/champions-meeting','CM'),('ko/events/league-of-heroes','LOH')]:
            for r in d[key]:
                race=r['race']; t,c,issues=course[race['course_set']]; mismatches=[a for a,b in [('distance','length'),('ground','terrain'),('turn','turn'),('tight_track','tight_track')] if race[a]!=c[b]]
                if str(race['track'])!=str(t['id']): mismatches.append('track')
                eid=mode+':'+str(r['id']); rows.append(record('event',eid,r.get('name',eid),[key,'racetracks'],{'event':r,'courseId':'course:'+str(c['id']),'mismatches':mismatches,'simulationReady':False},note='Source schedule; historical geometry/official rules not fully verified'))
                if mismatches: warnings.append({'eventId':eid,'mismatches':mismatches})
    for key in ('static/skill_conditions','static/skill_condition_values','static/skill_effect_values'):
        rows.append(record('rule',key,key,[key],{'candidate':d[key],'simulationReady':False},note='Reference dictionary, not executable game rules'))
    # Source IDs identify the actual upstream records, not our event namespace.
    for row in rows:
        if row['kind']=='course':
            payload=row['payload']
            row['sourceRecordIds']['gametora:racetracks']=payload['trackId']+'/'+str(payload['geometry']['id'])
            row['sourceRecordIds']['gametora:racetracks_extended']=payload['trackId']
        elif row['kind']=='event':
            for source in row['sourceIds']:
                row['sourceRecordIds'][source]=str(row['payload']['event']['race']['course_set'] if source=='gametora:racetracks' else row['payload']['event']['id'])
    assert len({r['id'] for r in rows})==len(rows)
    used={s for r in rows for s in r['sourceIds']}
    dataset={'type':'dataset','schemaVersion':'0.1.0','datasetId':'gametora:'+server+':candidate:'+asof.isoformat(),'server':server,'patchId':None,'gameVersion':None,'asOf':asof.isoformat()+'T00:00:00+09:00','unknownVersionReason':'Manifest hash identifies files, not a game patch. No official patch mapping. Research only.','sources':[v for v in sources.values() if v['id'] in used],'records':rows}
    return dataset,{'server':server,'recordCount':len(rows),'warnings':warnings,'inheritedParents':inherit,'jpEventsMissing':not kr}

def main():
    p=argparse.ArgumentParser(); p.add_argument('input',type=Path); p.add_argument('output',type=Path); p.add_argument('--as-of',type=date.fromisoformat,default=date(2026,12,7)); a=p.parse_args()
    repo=Path(__file__).resolve().parents[2]; out=a.output.resolve()
    if (repo/'.git').exists() and (out==repo or repo in out.parents): p.error('Output must be outside repository')
    d,s=load(a.input); out.mkdir(parents=True,exist_ok=True)
    for server in ('KR','JP'):
        dataset,audit=build(d,s,server,a.as_of)
        for name,obj in [('dataset',dataset),('audit',audit)]: (out/(server.lower()+'-'+name+'.json')).write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8')
        print(server,len(dataset['records']),len(audit['warnings']))
if __name__=='__main__': main()
