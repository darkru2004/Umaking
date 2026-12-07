# Trainer P05/P10 — 연구용 계승·인자 플래너
2026-12-07 / 연구 기준선, KR 실서비스 미인증

## 상태와 근거
- 데이터마스터 #5의 로컬 kr-training.json / jp-training.json / training-extra.json 출력 형식 사용. 공개 저장소에 원본·생성 데이터·개인 육성 기록을 올리지 않음.
- 상성: 같은 관계 그룹의 점수 합. 부모는 육성마와의 2자, 부모끼리의 2자, 육성마/부모/각 조부모 3자 관계를 계산. 조부모와 육성마가 동일 캐릭터면 그 관계는 0점. 표시 총점은 7개 관계의 합이며 개별 판정용 상성과 다름.
- 중상 보너스: 2주년 이후 가설, 부모끼리 및 부모-조부모 공통 G1 고유 승리당 3점. 이전 패치의 G2/G3/칭호 계산은 사용하지 않음. 동일 레이스 반복은 1번만. KR 공식 패치 적용 시점 미검증.
- 개별 인자 발동률: 별별 기본률 × (1+개별 상성/100), 0~1 제한. 적인자 1성 1%/2%의 상충 근거를 redVariant one/two로 분리. 두 계승 이벤트 및 개별 발동 독립은 추정 가정. 시작 시 계승과 4월 계승 분리. 적성 시작 최대 A, 적성 상승 4단계 제한.
- 인자 생성 후보: 청인자 선택과 스탯별 별 확률, 적인자 적성 개수별 선택, 백/녹인자 평가점수별 별, 백인자 보유 조상 수와 스킬 등급별 생성 후보. 실제 시나리오/패치별 적용 조건 및 녹인자 해금, 600/1100 경계 확인 필요. 발동 확률과 생성 확률은 별개.
- 근거: https://uma.guide/guides/sparks ; https://uma.guide/guides/parenting-in-umamusume ; https://note.com/herohero_3/n/n3516b3322d76?hl=ko ; https://umas.gg/tools/inherit ; 비교 기준 https://gametora.com/ko/umamusume/compatibility . 모두 커뮤니티 연구/계산기, 공식 KR 인증 아님.
- 육성 턴·훈련 보너스·서포트 이벤트·시나리오 12~15 인자 및 확률 보정은 미확정. 임의 공식 금지. P05는 연구 기반 구축, 전 육성 공식 완료 아님.

## 실행
`node optimizer/selftest.mjs` (합성 케이스)
`node apps/inheritance.mjs /private/kr-training.json /private/training-extra.json /private/roster.json`
JS ESM, 의존성 없음. roster 형식은 optimizer/example-roster.json 참고. 실제 카드 및 인자 ID와 canonical G1 ID는 데이터마스터 산출물에 맞춰 입력. factor category 매핑 불명 시 해당 후보 거부; 원천 category의 실제 값은 데이터마스터와 통합 검증 필요. 지원하지 않는 개별 인자 유형/조건은 추정하지 않음.
- 입력: targetCardId, candidates(완성 부모의 instanceId, cardId, borrowed, factors, g1Wins 및 조부모 두 명), goals(인자 ID/type/weight/required, startStars 목표 minStars), limit, redVariant.
- 목표: 시작 청/적 별 수, 직계 고유기 확보, 4월 인자 발동 후보. 필수 목표는 확보 여부를 검사하며 inherit 필수는 보유 여부이지 확정 발동 아님. 목표별 가중치는 명시 입력, 기본 마신 가중치 없음.
- 결과: 목표별 별/확률/개별 상성, 공통 G1, 표시 총점 후보, 가중 점수 및 탈락 사유. 소유/대여 구분(대여 최대 1), 육성마와 동일한 부모 및 같은 캐릭터 부모 금지. 서버별 실장 후보만 허용. 데이터 없는 상성은 0으로 대체하지 않음.
- 보유 완성 부모 프로필 최대 500개에서 모든 두 조합을 평가, 상위 1~100개. 동점은 총 상성 및 ID 순. 조부모는 부모 프로필에 고정. 가상 조부모 조합은 아래 별도 플래너에서 평가; 실제 보유마 조합 최적화와 구분.
- P10 연구용 실행 기반 구현. KR 실데이터/실측 검증 및 실제 서비스 통합 미완료. current 요청 차단. v0.1 공용 계약/core/data 변경 없음.

## 신규 부모 인자작 계획 (P10)
`planGrandparents({training,extra,targetCardId,parentCardId,pool,goals,affinityWeight,limit})`는 특정 본육성마/목표 부모 카드에 대해 기존 조부모 후보를 전수 조합한다. pool 원소: instanceId, cardId, borrowed, factors; goals 원소: factorId, weight. 본육성 시 3자 상성 및 실제 조부모 보유 별을 사용자 지정 가중치로 평가하며, 부모 육성→실제 결과 기록→완성 부모 최적화 순서를 제시한다. 미생성 부모 인자/우승 이력은 확정하지 않는다. 대여 제한은 해당 육성 단계에 적용한다. 부모 카드 후보 자동 선택과 전체 세대 공동 최적화, 기대 육성 횟수는 아직 미구현.

## P09~P14 앱/API 선행 구현 (2026-12-07)
- 공용 엔진 v0.1 제품 요청 및 응답 계약 사용. J02 v0.2는 개별 스킬 연구 보고서 조회 전용; 개별 마신 합산, 스탯→레이스 자체 공식, 가상 승률 금지. 현재 main에는 인증된 제품 엔진 및 다인 API가 없음. patchId=null은 제품 요청 차단. current KR는 데이터 simulationReady=true와 엔진 capabilities.currentKR=true가 모두 필요. 이 플래그는 슈퍼/엔진이 승인한 외부 어댑터에서만 제공해야 하며 UI나 입력 JSON으로 인증 대체 금지.
- `apps/trainer.mjs`의 `analyze(action,input,{engine})` 호출. 외부 engine은 {capabilities:{contractVersion:'0.1.0',modes:['comparison','race'],currentKR:boolean},simulate(request):Promise<simulationResult>} 인터페이스. 이는 트레이너 측 주입 포트이며 core가 현재 제공한다는 뜻 아님. 공용 계약 변경 없음.
- CLI: `node apps/run-trainer.mjs ACTION PRIVATE_INPUT_JSON [PRODUCT_ENGINE_MODULE]`. JSON 출력만, 개인 데이터 파일은 저장소 외부. 엔진 모듈은 승인된 로컬 경로만 지정. 예제 입력은 가상 데이터만 사용.

| action | 입력 주요 필드 | 결과/제한 |
|---|---|---|
| P09.evaluate | dataset, context, runner, baseline | 엔진 마신, 구간, 표본, provenance; 제품 엔진 대기 |
| P09.targets | runner, targets:{stats,skillIds} | 사용자 목표 대비 부족분, 레이스 판정 아님 |
| P09.research | report (J02) | 개별 스킬 연구 결과, 합산 금지 |
| P10.parents / grandparents | 기존 P05/P10 형식 | 기존 계승 최적화 유지 |
| P10.attempts | probability,confidence,evidence | 독립 시행 가정하 기대 횟수, 입력 확률 검증 별도 |
| P11.deck | training,targetCardId,scenarioId,profiles,goals,weights,requiredSkills,typeLimits | 6장/동일 캐릭터/대여 제한, 명시 검토 지표 기반 전수 탐색 |
| P11.skills | options,budget,alreadyLearned,required | SP 내 선행 스킬/상호 배타 제약과 입력 가치 최대화 |
| P11.plan | targetCardId,scenarioId,targets,current,deck,skills,inheritance | 계승→서포트→본육성→스킬→완성마 평가, 스탯 예측 없음 |
| P12.cm | dataset,context,candidates,opponentFields | 3인/6명 상대, 상대 분포 가중 팀 1착 확률 |
| P13.loh | P12 형식, 상대 9명, rankPoints[12] | 입력 순위 점수의 선형 기대값, 보너스/공동 상위 착순 확률 없음 |
| P14.timeline | training,extra,until | KR 출처 예정/추정/충돌/미상과 JP 참고 분리 |
| P14.budget | asOf,until,balance,reserve,income,projects,allowEstimated | 날짜별 수지, 예비비, 선택 우선순위, 추정 일정 opt-in |

context = {purpose,courseId,seed,trials,settings}; runner는 v0.1 runner. opponentFields 원소 {id,weight,runners}. 검색 공간이 maxTeams/maxRequests를 넘으면 후보를 좁히도록 중단; 후보 일부를 임의로 숨기지 않음. 팀 점수는 같은 레이스의 서로 배타적인 1착 확률 합, 말오스는 순위별 점수 기댓값 합. 결과에서 신뢰구간 결합 불가시 null; 샘플 기반 공동 순위 확률은 P08 확장 대기. 동일 runnerId와 characterId 중복 팀 제외.
P11 profiles 원소 {profileId,cardId,borrowed,level,limitBreak,scenarioId,evidence,metrics}; typeLimits는 support type ID별 {min,max}. 지표는 카드 레벨 및 시나리오 기준으로 사용자가 검토하여 제공. support raw 효과를 임의 해석하지 않음. 스킬 options 원소 {skillId,cost,value,evidence,requires?,exclusiveGroup?}; 가치가 마신표라 해도 합산 승률/마신으로 표시하지 않음. P14 income {date,amount,evidence}, projects {id,date,cost,priority,status,evidence,exclusiveGroup?}. status official-confirmed는 공식 근거를 입력한 경우만, source-scheduled/estimated는 별도 허용. 예상 일정과 비용·재화 유입 가정은 UI에 노출.
검증: 합성 함수 호출 P09/P12/P13 9개 및 P10/P11/P14 7개 통과. 실제 ESM 파일 실행, 개인 원본/실제 KR 데이터, 제품 P08 엔진 통합 및 실측 검증은 별도. 기존 P05/P10 모듈 수정 없음. 실제 지원 카드별 훈련 효과 및 시나리오 턴 로직, 세대 공동 최적화, LOH 실제 점수/특수 규칙, 미래 일정 공식 확인은 아직 미완.

## T05 전략 연구 고도화 (2026-12-07)
- `analyze('T05.teams'|'T05.stats'|'T05.skills',input)` → apps/strategy-research.mjs → 기존 T04 runTeamResearch. 공용 core, J01/J02, T04 변경 없음. 오직 연구 경로. 실제 제품 API와 인증 구분, patchId=null, simulationReady=false, 외부 비교 0/MAE null.
- 공통 input: eventMode CM/LOH, base(T04 입력에서 runners/seed/ground 제외, purpose benchmark, patchId null, source fixture/reviewed, dataset/config, trials 1~32), fields(최소 3개, 각 {id,weight,ground,runners}; CM 6명/LOH 9명), seeds(1~16), gateOffsets(기본 0,1,2), worstWeight(기본 .5), maxRaces(기본 10000, T04 대표 경기까지 포함). target:'sapporo2600'이면 LOH와 reviewed course:10105 2600m turf 강제. LOH는 base.rankPoints[12] 및 pointEvidence 필수. 상대 각질 분포 3종 이상, 가중치는 명시; 실제 메타 빈도는 제공해야 한다. 다른 마장/강도/게이트를 추가 평가할 수 있음. 단일 필드 거부.
- runner: T04 id,name,strategy,displayed 5종,mood,aptitudes,skillIds + 내 후보 canonical characterId(동일 캐릭터 중복 금지); 서로 다른 빌드/각질은 고유 id로 입력. own은 모듈 설정. 상대 팀 순서는 T04 규칙을 유지하면서 내 게이트를 바꾼다. 같은 필드/seed/gate 배치를 모든 변경 후보에 공통 사용.
- T05.teams: candidates, maxTeams(기본100), limit. 가능한 후보 3명 전수 조합, 중복 캐릭터 탈락, CM 팀 1착/LOH 선형 순위 점수 평가. 평균·최악·표준편차·최대 후회값(max regret) 및 각질 구성별 최상위 제공. robust=(1-worstWeight)×가중평균+worstWeight×최악 필드. 순위는 입력 후보/가정 안에서만 유효. 미지원 스킬·실패 필드는 해당 팀 전체 탈락, partial은 최적이라고 표시 금지. 검색 예산 초과는 중단.
- T05.stats: team,runnerId,grids(스탯별 수치 배열),jointProfiles(선택, {id,displayed}),maxFieldLoss(목표 지표 단위, 기본0). 기존 팀에서 한 스탯만 바꾸고 모든 상대 필드 재계산. 각 필드 손실이 허용치 이하인 최저 시험 스탯 제시. 비단조 곡선 허용. 다섯 스탯의 독립 최저치를 무조건 합치면 안 되며 jointProfiles로 재검증. 능력치 합이 실제 육성 가능성을 뜻하지 않음.
- T05.skills: team,runnerId,options([{id,skillIds,cost,evidence,requires?}]),budget. 명시 SP 비용/선행 조건/16개 한도 검토, baseline 대비 팀 목적값의 실제 T04 재실행 차이/100 SP와 최악 필드 차이. 단일/번들 비교, 음수 효율도 보존; 개별 이득 합산 금지. 미검토 J02 스킬은 T04가 차단. 힌트·습득 가능성·동시 보유 제약은 별도 입력/검증 필요. 점수는 실제 레이스 효과 연구의 목적값 차이이지 마신과 동일하지 않다.
- CLI: 기존 node apps/run-trainer.mjs T05.teams PRIVATE_INPUT_JSON (stats/skills도 동일). `node optimizer/strategy-research.selftest.mjs`; `node apps/run-sapporo-strategy.mjs PRIVATE_T04_JSON` (로컬 dataset/config, P06 승인 2개 스킬 review 필요, 결과 stdout만). 합성 원천/스탯과 가정 점수표 사용, 해당 점수표를 실제 말오스 점수라 부르지 않음.
- 삿포로 파일럿: 프로젝트 원천의 course:10105 및 P06에서 이미 검토된 skill:202792/210292 선택 필드를 private J02/T04 입력에 투영, exact main 함수 실행. LOH 세 작업 216경기, CM fixture 24경기, 총240(분포156/대표84), 실패0. 전체 원천 bytes SHA 재검증·전체 P03 파일 Node CLI 실행은 이번 턴 미실시. 합성 4명/3필드/2seed/2trial/1gate, 가상 점수표, 스킬 강제발동. 자세한 결과 및 한계: optimizer/t05-pilot-status.json. 데이터 원문 및 리뷰 config 미커밋.
- 분석 결과는 후보 조합 내 참고값이며 외부 실측, 공식 KR 패치, 실제 LOH 점수 및 실제 상대/회복·디버프 스킬 검토 전 제품 추천 아님. 실전용은 복수 게이트/독립 시드·별도 holdout 필드 및 더 큰 표본으로 재평가. UI 연결은 슈퍼 담당.

- 독립 합성 holdout: 다른 상대 각질 3편성(양호 고정, 상대 speed/stamina 분산), seed731/20261208, gate 0/1/2, 4trial, 팀별 필드당24표본. 360경기(분포288/대표72) 실패0. 4팀 순위가 첫 연구와 동일, 도주/선행/추입이 두 조건 집합 모두 최상위. 후보 4팀에 한정되며 실제 메타/최적 각질 확정 아님. 초기+holdout 파일럿 총600경기(분포444/대표156), 별도 회귀 체크13개 통과. CLI는 PRIVATE_T04_JSON 입력 후 holdout도 실행. 전체 데이터 재해시와 Node CLI 파일 실행 미실시.
