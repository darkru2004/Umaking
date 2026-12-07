# J01 — 데이터 ↔ 엔진 연구용 공용 연결 규격 v0.1.0
기존 contracts/v0.1/schema.json은 변경하지 않는다. 이 규격은 J01 연구용 bridge이며 제품용 계약 v0.2 승인이 아니다. KR 실제 패치와 룰셋 확정 이전 current/future 결과를 절대 제공하지 않는다.

## 공용 데이터 흐름
원본/manifest SHA-256 → P03 record 후보 → courseReview/skillReview (원천 해시 및 정확한 원시 그룹에 묶인 개별 근거) → 정규화 SI/AST → P06 benchmark compareTrials → j01ResearchResult. 제품용 simulationResult는 patchId와 제품 검증 없이는 생성 금지.
J01은 raw GameTora 수치 변환과 경계 검증을 담당하며 레이스 수식은 core만 담당. 데이터마스터는 원천과 리뷰 자료, 엔진마스터는 룰셋 및 P06 계산, 슈퍼는 공용 규격과 통합 책임. P07은 이 결과를 사용하며 별도 raw 변환 공식을 만들지 않는다.

## 승인 범위 (연구만)
| 항목 | 변환/정책 | 근거 및 한계 |
|---|---|---|
| 거리·구간 | m 그대로, 범위 검사, 플래그 코스 거부 | P03; 혼합 마장 거부 |
| 경사 | raw / 10000 = % | 교토 10807의 15000 ↔ 1.5% 교차 대조. 코스별 리뷰와 raw 구간 확인 필요 |
| terrain | 1 turf / 2 dirt | P03 후보 및 해당 코스 대조, 그 외 차단 |
| 각질 | 1 front, 2 pace, 3 late, 4 end | 조건 사전의 기본 분류; P07 late_surger → late 명시 변환 필요. runaway 및 특수 각질은 차단 |
| 스킬 효과 | 27 targetSpeed(m/s), 31 acceleration(m/s²), 9 recovery(maxHP fraction), raw/10000 | 양수 고정·self 단일 효과, 상세 대상/배율/추가 효과 미지원은 차단 |
| 기본 지속시간 | raw/10000 초, 거리 비례 D/1000 | 1회 고정 효과만; 예외·스케일링·반복/쿨다운 미승인 |
| 조건 AST | running_style==1..4, slope==0..2, phase 0..2 비교, accumulatetime 비교, AND | 순위/상대/랜덤/OR/4번째 phase 등 무조건 차단. engine phase 모델은 3단계 후보 |
| 발동 | 연구자가 명시한 확률, 1회 | raw activation=1만; 확률 1은 강제 발동 비교 가정이지 실제 발동률 아님 |
| 스탯·적성·컨디션 | adjusted-research만 허용 | 표시값→보정 순서/적성·마장·컨디션·코스 보너스 공식 미승인. raw 자동 변환 금지 |
| 마신 | 기본값 없음, m/초 결과 우선 | 길이 인수는 명시적 연구 가정. 외부 표 환산과 동일한지 별도 검증 |

근거(2026-12-07 열람, 커뮤니티/원천 표시 비교, KR 확정 아님):
- https://gametora.com/umamusume/racetracks/kyoto ; https://xn--gck1f423k.xn--1bvt37a.tools/race/courses/10807
- https://umamusu.wiki/Module:Game/Skills/Data/Effects/Values ; https://umamusu.wiki/Module:Game/Skills/Data/Effects (효과 코드 및 fixed point)
- https://uma.guide/guides/skills (1000m 기준 지속시간)
- https://www.umareference.com/guide/skills/conditions-1 (조건 의미)
- https://umamusu.wiki/Game:Skills/201412 ; https://mihonostudios.com/database/skills (효과 크기와 다른 공개 지속시간, 구버전과 현재 혼합 금지)
- 기존 P04 연구 문서 및 P06 엔진 브랜치.

## 실행 및 실제 파일 파일럿
bridge.mjs: runJ01(input, engine), conditionAst, compileCourseRecord, normalizeSkill. 기존 P03 dataset envelope에 맞춘다. 필수 review는 recordId, 원천 key/full SHA256, 근거, 원시 그룹/경사와 일치하는 값, 대상·스케일·1회 발동·명시 확률. review는 사람의 연구 승인이며 그 자체로 게임 버전 증명이 아니다. engineRevision은 Git blob SHA; CLI가 실제 파일 해시를 대조. 연구 출력은 버전/원천/입력/시드/가정/결과를 보존한다. v0.1 제품 결과로 위장하지 않는다. 외부 MAE는 비교 가능한 근거가 확보되기 전 null.
run-local.mjs: `node contracts/j01/run-local.mjs MANIFEST COURSES KR_SKILLS ENGINE REVIEW`. 리뷰 JSON은 runJ01의 dataset 제외 필드(courseId, skillId, courseReview, skillReview, runner, rules, seed, trials, engineRevision, 선택 metersPerLength)를 갖는다. 실제 코스/스킬 JSON은 Manifest 경로의 해시와 일치해야 한다. 로컬 표준출력만 사용; 원천 데이터/리뷰 원문/개인정보는 공개 레포에 올리지 않는다.
`node contracts/j01/selftest.mjs [ENGINE_FILE]`: 합성 fixture. 엔진 #4 병합 전 브랜치의 race-benchmark.mjs를 로컬 경로로 전달. CLI 자체 종단 검증은 아직 수행하지 않았다.

실제 파일럿: Library 원천 5종의 SHA256을 로컬에서 검증했다. 교토 2000m 및 오래된 ko/skills 단독 파일에서 선택 필드를 확인하여 정확한 엔진 #4 blob과 bridge를 JS 실행환경에서 연결했다. 전체 P03 정규화 출력/파일 CLI를 실행한 것이 아니다. raw 후보와 최신 공개 스킬의 지속시간 차이가 있어 historical benchmark로 한정. 테스트 및 수치는 research-status.json. 원천 레코드 전체는 커밋하지 않았다.
다음 단계: 데이터마스터가 전체 P03 로컬 출력과 공식 KR 패치·스킬 조건 차이를 제공; 엔진마스터가 룰셋과 제품 어댑터, 랜덤·상대 조건 지원; 슈퍼가 계약 v0.2 승인 후 실서비스 전환. 실제 외부 비교는 P07 독립 검토 후.

## T05-S1 reviewed extension
기존 J01 legacy 호출은 유지. 개별 expectedGroup 및 출처 해시, 기존 self/단일 발동 검토에 추가로 conditionProfile/effectProfile을 명시한 경우만 연구 변환한다.
- conditionProfile.phaseModel=four-phase-reviewed: phase 0..3을 racePhase로 매핑. 이전 phase 0..2는 legacy 3구간 그대로.
- absoluteRank=one-based-reviewed: order 1..N을 rank로 변환, scope=multi/fieldSize=9 또는12 필수. solo 차단, relativeResearch/evidence 부여.
- distanceRate=percent-travelled-reviewed: distance_rate 0..100→distanceRatio/100. remainingDistance=meters-reviewed: remain_distance→remainingM. 원천 의미와 단위 별도 확인.
- effectProfile.compoundSelf=same-trigger-same-duration-reviewed: 동일 검토 그룹의 자기 효과 최대 4개. 동일 kind 중복 차단. instantSpeed=code21-reviewed: code21 후보. instantRecoveryInTimedGroup=reviewed: timed group 내 즉시 회복 별도 검토. raw target/level/scale/복수 조건 그룹/선행 조건/쿨다운/상대 디버프/code22/order_rate는 계속 차단.
- 위 값은 개별 근거 확인 후 작성하는 연구 리뷰 키이며 공식 한섭 승인 아님. 신규 실제 리뷰는 데이터마스터 제출 후 검토. 합성 테스트 11개 통과. 신규 실제 스킬 수 증가로 집계하지 않는다.
