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
