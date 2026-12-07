# P04 — 레이스 계산 공식 연구 / 엔진 설계
기준일 2026-12-07 | 소유 엔진 마스터 | 상태: 연구 기준선, KR 패치 검증 대기
상위 계약: ../contracts/v0.1/README.md. 이 문서는 core 내부 연구이며 계약 변경이나 실서비스 승인 아님.

## 1. 출처 및 신뢰 수준
- S1 GameTora Race Mechanics Handbook https://gametora.com/umamusume/race-mechanics — 개념 및 구간, 버전 변천.
- S2 Umamusume Wiki, oldid 84028 (2026-12-04) https://umamusu.wiki/w/index.php?title=Game:Mechanics&oldid=84028 — 커뮤니티 역공학 수치. 원문 복제 대신 수식과 자체 구현 명세만 기록.
- S3 uma.guide https://uma.guide/guides/race-mechanics ; https://uma.guide/guides/race-hp ; https://uma.guide/guides/race-phases ; https://uma.guide/guides/race-stats — 상호 비교. 공통 원출처가 있어 독립 검증 아님.
- S4 Umalator https://kachi-dev.github.io/uma-tools/umalator-global/ — 단독 비교용, 다인 경합 정확도 보장 아님.
- S5 https://github.com/kachi-dev/uma-race-simulator — Rust, 소스 MIT, 게임 데이터는 MIT 제외. README의 1838개 리플레이 일치 주장은 제작자 자체 보고이며 KR 독립 검증이 아님.
- S6 https://github.com/kachi-dev/uma-race-simulator/blob/master/docs/race_mech_diffs.md — 리플레이 기반 차이 목록. 적용 패치와 커밋 SHA 고정 후 검증할 후보.
- S7 https://uma.guide/guides/target-speed ; https://uma.guide/guides/race-track-features ; https://uma.guide/guides/race-position-keep — 추가 검증 대상.

분류 A=공개 연구에 일치하는 기본 후보, B=버전 또는 출처 충돌, C=구현/실측 부족. A도 KR 확정 아님. 모든 규칙은 ruleSetId, server, patchId, 출처/근거 및 상태를 가진다. KR 패치 매핑 이전에는 benchmark 전용; current 요청에 자동 대입 금지.

## 2. 계산식 레지스트리 (후보)
D=코스 길이 m, x=진행거리 m, S/T/P/G/W=보정된 스피드/스태미나/파워/근성/지능, Wb=기초 지능, v=내부 속도 m/s. 시간 s. P,G,Wb는 양수.
| ID | 수식/기능 | 상태/출처 |
|---|---|---|
| F01 | B=20-(D-2000)/1000 | A S2,S3 |
| F02 | phase 경계 D/6, 2D/3, 5D/6; section 24등분. 스퍼트 상태는 phase와 별도 | A S1,S2 |
| F03 | VtargetBase=B*cPhase + (phase>=2 ? sqrt(500*S)*kDistanceSpeed*0.002 : 0) | A S2,S3; 계수 B |
| F04 | A=(uphill?0.0004:0.0006)*sqrt(500*P)*cAccel*kSurface*kDistanceAccel + skillAccel + dashAccel | A S2,S7 |
| F05 | HPmax=D+0.8*cHP*T | A S2,S3 |
| F06 | HP/s=20*((v-B+12)/12)^2*kStatus*kGround*(phase>=2?1+200/sqrt(600*G):1) | A S2,S3 |
| F07 | Vspurt=(VtargetBaseLate+0.01*B)*1.05+sqrt(500*S)*kDistanceSpeed*0.002+(450*G)^0.597*0.0001 | A S2,S3; 규칙 버전 확인 |
| F08 | Vmin=0.85*B+sqrt(200*G)*0.001 | A S2; 적용 범위 B S6 |
| F09 | skillRollProbability=clamp(1-90/Wb,0.2,1) | A S2; 예외 스킬 별도 |
| F10 | duration=baseDuration*D/1000; cooldown도 동일 길이 스케일 (예외 별도) | A S2 |
| F11 | 회복=maxHP*ratio, 상한 maxHP | A S1,S2 |
| F12 | uphill target delta=-200*gradePercent/P; downhill 진입확률/초=clamp(W*0.0004,0,1), 이탈 0.2, 진입 시 delta=0.3+abs(gradePercent)/10 | B S2,S7; 경사 단위 매핑 검증 |
| F13 | section 속도 난수 상한(비율)=W*log10(W*0.1)/550000, 하한=상한-0.0065; B 곱함 | B S2; 분포 및 난수 순서 검증 |
| F14 | start speed 3; dashAccel +24, 종료 속도 0.85*B; 시작 지연과 cap 별도 | B S1,S2 |
| F15 | phase 감속 -1.2,-0.8,-1.0; pace-down -0.5; HP=0 -1.2 | B S2 |
| F16 | 스퍼트 계획: 종반 진입 시 D-x-60m HP 예산, 속도 후보 0.1 간격, 완주예상시간 정렬, 선택확률 clamp(0.15+0.0005*W,0,1) | B S2,S3,S6; 재계산 위치 규칙 충돌 |

공통 내부 속도와 실제 이동 속도 분리. 목표속도 효과는 가속 과정을 거치고 즉시속도 효과는 이동속도에 직접 적용. 자연감속형은 만료 시 내부속도 변경까지 표현. 지능 통과와 실제 발동조건 성립은 별개. 상시/확정 발동/복합 효과 예외는 스킬 데이터가 지정한다.

## 3. 버전별 계수 초안 (순서는 초/중/종, A 이상적 기본 후보)
| 각질 | 목표속도 | 가속 | HP |
|---|---|---|---|
| front | 1/.98/.962 | 1/1/.996 | .95 |
| pace | .978/.991/.975 | .985/1/.996 | .89 |
| late | .93/.998/.994 | .975/1/1 | 1 |
| end | .931/1/미확정(1.0 또는 1.02) | .945/1/.967 | .995 |
| runaway (계약 확장 요청) | 1.063/.962/.95 | 1.17/.94/.956 | .86 |
S2,S3 비교: 추입 종반 목표속도 충돌을 기본값으로 은폐하지 않는다.
S~G 적성: 거리속도 [1.05,1,.9,.8,.6,.4,.2,.1], 거리 가속 [1,1,1,1,1,.6,.5,.4], 마장 가속 [1.05,1,.9,.8,.7,.5,.3,.1]. S2 후보.
HP 상태 배수: 흥분 1.6, 페이스다운 .6, 내리막 .4 (곱). 마장 HP 잔디 [1,1,1.02,1.02], 더트 [1,1,1.01,1.02] 순서 firm/good/soft/heavy. S2,S3 일치; S1 간략 설명과 더트 soft 차이 검토.
컨디션 [0.96,0.98,1,1.02,1.04] 후보(S2). S3 normal=0 표기는 명백한 충돌로 배제 후보; 원본 코드 및 KR 확인. 표시 스탯 1200 초과 보정, 시나리오/패시브/마장/코스 보정 적용 순서와 반올림은 별도 확인.

## 4. P06 단독 엔진 API (내부 초안, 언어 독립)
- resolveRules(server,patchId,datasetId) -> immutable ruleSet; 미매핑은 실패.
- normalizeRunner(runner,course,ruleSet) -> baseStats, adjustedStats, aptitudeCoefficients, skillPlan.
- compileCourse(course) -> distanceM, ordered segments, corner/straight/slope ranges, finalStraight, course thresholds.
- simulateSingle(normalizedRunner,compiledCourse,ruleSet,seed,options) -> finishTimeS, remainingHp, phase/spurt timing, sampled trace, skillEvents, assumptions/warnings.
- compareSingle(request,dataset,ruleSet) -> v0.1 simulationResult. 공용 입력 검증 먼저; baselineRunnerId 확인; 동일 trial별 난수 대응(공통 난수) 옵션 및 규칙 명시; 기준마 골인시 상대 위치 차이/마신 환산을 P07에서 비교, 평균 및 표본/CI 기록. 단독은 착순/승률로 표시 금지.
- 핵심 상태: t,x,internalSpeed,actualSpeed,targetSpeed,HP,phase,section,lane,statusTimers,spurtPlan,skillRuntime,seededRng.
- 순서 초안: 현재 코스/phase 갱신 → 발동/상태/스퍼트 평가 → 목표속도/가속/감속 → 속도 및 HP/거리 적분 → 이벤트 기록. 경계/골인 보간, 1/15s 후보와 더 작은 dt 수렴 비교; 실제 게임 업데이트 순서로 주장하지 않음.
- random windows는 길이/코너 선택 규칙까지 모델링; 조건 불명/순위 의존은 unsupported, 임의 true 금지. 단독에서 상대 의존 스킬은 강제 시나리오 옵션으로만 평가.
- RNG/해시/결과 형식은 계약 준수. 모듈 언어와 배포는 슈퍼 승인.

## 5. P08 다인 엔진 / 확인 대기
같은 코스와 시계, 모든 참가마 lane 및 상대관계 계산. 페이스메이커·위치 선정·추월·블록·자리싸움·추격·대도주·스태미나 온존·위치 조정·리드 확보 등 패치 feature flag. 스킬 조건은 순위/순위율/근접/블록/추월 이력/팀 및 상대 효과까지 상태 기반 평가. 챔미 9인, 말오스 12인 및 NPC 구성은 모드 설정/버전 검증 후 사용.
S6 주요 차이: 프레임 엔트리 순서, 스킬 목록과 우선순위, 페이스메이커 변경, 추격 경계값, 스퍼트 재계산 시작 위치 유지, 최저속도 적용 범위. 외부 엔진을 그대로 옮기기 전 KR 대응성·라이선스·난수 입력·리플레이 재현과 예측을 구분 검증. Rust 코드 채택/이식/자체 구현 결정은 비교 후 슈퍼 승인; 게임 데이터 복사 금지.

## 6. 검산 및 P07 검증안
가상 입력 손계산 기준값: D=2400 -> B=19.6, phase 400/1600/2000; T=1000, front -> HPmax=3160, pace ->3112; Wb=600 -> 발동 확률 .85; baseDuration 3 ->7.2s; P=1200, 중반, A/A, 평지 -> .464758 m/s²; v=B, 정상 중반 -> 20HP/s. 코드 테스트는 P06 이전 연구용 pure 함수로만 가능, 아직 실행 구현 없음.
P07: 거리/각질/스탯별 기본, 종반 가속 타이밍, 중반 속도 이월, 회복, 내리막, 지능 난수, 순위 조건 제외 케이스. 마신표의 기준마/스탯/발동 강제 여부/패치/마신 환산 및 난수 통제 없으면 수치 일치 주장 금지. 실제 비교값 확보 후 MAE·편향·분위수·표본수 산출; P17 독립 룸매치로 교정.
P04 종료 기준: 후보 레지스트리와 미확인 목록, API/검증안 리뷰. P06 current 엔진 착수에는 KR 스냅샷과 patchId, 코스·스킬 payload 필드 및 룰셋 대응 필요.

## 7. 데이터/슈퍼 전달 요청
데이터: 서버/patchId 및 적용일, 코스 구간과 경사 단위, 스킬 조건 원문/파싱 AST 및 효과 코드/크기/시간/쿨다운, 특수 조건, 모드별 출전 구성, 파라미터 출처와 패치 변경 이력. 단순 스킬 설명 텍스트만으로는 계산 불가.
슈퍼: runaway(대도주) 모델 방식, 내부 규칙 버전, unsupported 조건 표현, trace/마신 환산·표준오차 계약 확장 검토. 계약은 본 브랜치에서 수정하지 않음.
