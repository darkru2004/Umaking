#!/usr/bin/env python3
"""Local research indexes; preserve source data and unknown server/patch semantics."""
import argparse, collections, datetime as dt, hashlib, itertools, json, re
from pathlib import Path
KEYS=('factors','evolutions','support_effects','scenarios','ko/db-files/succession_relation','ko/db-files/succession_relation_member','ko/foresight/timeline','ko/foresight/predicted_releases','character-cards','support-cards','skills','db-files/succession_relation','db-files/succession_relation_member','static/scenario_factors')
KST=dt.timezone(dt.timedelta(hours=9))
def build(root,asof):
    m=json.loads((root/'umamusume.json').read_bytes()); d={}; sources={}
    for k in KEYS:
        h=m[k]; assert re.fullmatch('[0-9a-f]{8}',h)
        stem=k.rsplit('/',1)[-1]+'.'+h
        files=[p for p in root.glob(stem+'*.json') if re.fullmatch(re.escape(stem)+r'( \(\d+\))?\.json',p.name)]
        valid=[p for p in files if hashlib.sha256(p.read_bytes()).hexdigest().startswith(h)]
        if not valid: raise ValueError('missing or invalid '+k)
        raw=valid[0].read_bytes();d[k]=json.loads(raw);sources[k]={'sha256':hashlib.sha256(raw).hexdigest(),'redistribution':'unknown'}
    def index(rows,key):
        out={str(r[key]):r for r in rows}
        if len(out)!=len(rows): raise ValueError('duplicate '+key)
        return out
    chars=index(d['character-cards'],'card_id'); supports=index(d['support-cards'],'support_id'); skills=index(d['skills'],'id'); effects=index(d['support_effects'],'id'); scenarios=index(d['scenarios'],'id')
    weights={str(r['relation_type']):r['relation_point'] for r in d[KEYS[4]]}; groups=collections.defaultdict(set); membership=collections.defaultdict(set)
    for r in d[KEYS[5]]:
        g,c=str(r['relation_type']),str(r['chara_id']); assert g in weights; groups[g].add(c);membership[c].add(g)
    pairs=collections.defaultdict(int)
    for g,cs in groups.items():
        for a,b in itertools.combinations(sorted(cs),2): pairs[a+'|'+b]+=weights[g]
    def date(ts):return dt.datetime.fromtimestamp(ts,KST).date().isoformat() if ts is not None else None
    factors={str(r['id']):{'category':k,'raw':r} for k,rows in d['factors'].items() for r in rows}; assert len(factors)==sum(map(len,d['factors'].values()))
    evo={}; missing=[]; effect_missing=[]
    for r in d['evolutions']:
        owner='character:'+str(r['card_id']) if 'card_id' in r else 'scenario:'+str(r['scenario_id'])
        for e in r['evolutions']:
            ident=str(e['new']); assert ident not in evo
            for k in ('old','new'):
                if str(e[k]) not in skills: missing.append([ident,k,e[k]])
            evo[ident]={'owner':owner,'raw':e,'KR': 'source_listed' if 'ko' in e['servers'] else 'future_candidate' if 'ko' in e.get('future',{}) else 'not_listed','JP':'source_listed' if 'ja' in e['servers'] else 'not_listed','krFutureDate':date(e.get('future',{}).get('ko'))}
    support_index={}
    for ident,r in supports.items():
        support_index[ident]=[]
        for row in r['effects']:
            eid=str(row[0]); definition=effects.get(eid)
            if definition is None: effect_missing.append([ident,eid])
            support_index[ident].append({'effectId':eid,'rawValues':row[1:],'definitionId':eid if definition else None})
    timeline=[{'id':k+':'+str(r['id']),'category':k,'dateKST':date(r['display_start']),'sourceStatus':'estimated' if r['is_estimated'] else 'source_not_estimated','raw':r} for k,rows in d[KEYS[6]].items() for r in rows];timeline.sort(key=lambda r:(r['dateKST'],r['id']))
    predictions={}; conflicts=[]; unmatched=[]
    for k,rows in d[KEYS[7]].items():
        base={'char_cards':chars,'support_cards':supports,'scenarios':scenarios}[k]
        for ident,r in rows.items():
            card=base.get(ident); actual=(date(card.get('start_ko')) if k=='scenarios' else card.get('release_ko')) if card else None
            if card is None: unmatched.append([k,ident])
            if actual and actual!=r['release_date']:conflicts.append([k,ident,actual,r['release_date']])
            predictions[k+':'+ident]={'raw':r,'sourceStatus':'source_confirmed' if r.get('is_confirmed') else 'estimated_or_unspecified','isPastOrToday':r['release_date']<=asof,'baseKrDate':actual,'officialVerified':False}
    audit={'factors':len(factors),'relationGroups':len(weights),'groupsWithMembers':len(groups),'relationMembers':len(d[KEYS[5]]),'affinityCharacters':len(membership),'pairCandidates':len(pairs),'evolutions':len(evo),'krListedEvolutions':sum(e['KR']=='source_listed' for e in evo.values()),'missingEvolutionSkills':missing,'supportEffectTypes':len(effects),'missingSupportEffects':effect_missing,'scenarios':len(scenarios),'timelineEntries':len(timeline),'estimatedTimelineEntries':sum(r['sourceStatus']=='estimated' for r in timeline),'predictions':len(predictions),'predictionConflicts':conflicts,'unmatchedPredictions':unmatched,'missingAffinityCharacterIds':sorted({str(r['char_id']) for r in chars.values()}-membership.keys()),'missingSources':[k for k in ('static/scenario_factors','db-files/succession_relation','db-files/succession_relation_member') if k in m]}
    result={'asOf':asof,'patchId':None,'researchOnly':True,'sources':sources,'shared':{'factors':factors,'evolutions':evo,'supportEffectDefinitions':effects,'supportEffectsByCard':support_index,'scenarios':scenarios},'KR':{'relationWeights':weights,'membership':{k:sorted(v) for k,v in membership.items()},'pairSharedGroupPointsCandidate':dict(pairs),'timeline':timeline,'predictions':predictions},'JP':{'affinity':None,'reason':'JP affinity files absent'},'limitations':['Pair candidate sums shared groups only; not pedigree total or inheritance probability. Missing pair is not automatically zero unless both memberships known.','Raw factor values and evolution conditions are not executable formulas or certified KR patches.','Future schedule never overrides current release data. Source confirmed is not official verification.','Scenario factor catalog mapping and JP affinity absent; scenario training mechanics not supplied.']}
    # JP affinity is independent of KR, including known zero-score pairs.
    jw={str(r['relation_type']):r['relation_point'] for r in d['db-files/succession_relation']}
    jm=collections.defaultdict(set); jg=collections.defaultdict(set)
    for r in d['db-files/succession_relation_member']:
        c,g=str(r['chara_id']),str(r['relation_type'])
        if g not in jw: raise ValueError('JP unknown relation group '+g)
        jm[c].add(g); jg[g].add(c)
    jp=collections.defaultdict(int)
    for g,cs in jg.items():
        for a,b in itertools.combinations(sorted(cs),2): jp[a+'|'+b]+=jw[g]
    common=sorted(membership.keys() & jm.keys())
    comparisons=['|'.join(x) for x in itertools.combinations(common,2)]
    result['JP']={'relationWeights':jw,'membership':{k:sorted(v) for k,v in jm.items()},'pairSharedGroupPointsCandidate':dict(jp)}
    audit['jpAffinity']={'groups':len(jw),'groupsWithMembers':len(jg),'members':len(d['db-files/succession_relation_member']),'characters':len(jm),'pairCandidates':len(jp),'commonCharacters':len(common),'commonPairs':len(comparisons),'differentCommonPairs':sum(pairs.get(k,0)!=jp.get(k,0) for k in comparisons)}
    # Full factor ID vs catalog ID: suffix 01 matches candidate base IDs only.
    labels={1:'speed',2:'stamina',3:'power',4:'guts',5:'wisdom',6:'pt'}
    mappings={}; mismatches=[]; unresolved=[]
    for r in d['static/scenario_factors']:
        sid=str(r['id']); entries=[]
        for x in r['factors']:
            fid=str(x['id']); candidate=fid[:-2] if fid.endswith('01') else None
            factor=factors.get(candidate)
            if not factor or factor['category']!='scenario':
                unresolved.append(fid); candidate=None
            actual=[labels.get(e['type'],str(e['type'])) for e in factor['raw']['effects']] if candidate else []
            expected=['wisdom' if x[k]=='wits' else x[k] for k in ('effect_1','effect_2')]
            conflict=bool(candidate and sorted(actual)!=sorted(expected))
            if conflict: mismatches.append({'scenarioId':sid,'factorId':fid,'catalogEffects':actual,'mappingEffects':expected})
            entries.append({'raw':x,'catalogIdCandidate':candidate,'effectConflict':conflict,'verified':False})
        mappings[sid]={'raw':r,'links':entries}
    result['shared']['scenarioFactorMappings']=mappings
    audit['scenarioFactorMapping']={'scenarios':len(mappings),'links':sum(len(r['links']) for r in mappings.values()),'unresolved':unresolved,'conflicts':mismatches,'unmappedScenarioIds':sorted(scenarios.keys()-mappings.keys(),key=int)}
    audit['missingSources']=[]
    result['limitations'][-1]='Scenario factor ID mapping is a candidate; effect conflicts retained. No training mechanics or final inheritance formula certified.'
    return result,audit
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('input',type=Path);p.add_argument('output',type=Path);p.add_argument('--as-of',required=True,type=dt.date.fromisoformat);a=p.parse_args();repo=Path(__file__).resolve().parents[2];out=a.output.resolve()
    if (repo/'.git').exists() and (out==repo or repo in out.parents):p.error('private output outside repository required')
    result,audit=build(a.input,a.as_of.isoformat());out.mkdir(parents=True,exist_ok=True)
    for name,obj in [('training-extra',result),('training-extra-audit',audit)]: (out/(name+'.json')).write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(audit,ensure_ascii=False))
