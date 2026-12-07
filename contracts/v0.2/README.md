# J02 공용 연구 계약 v0.2.0
상태: 연구 계약 승인, 제품용 v0.1.0 계약 유지. `patchId=null`, `simulationReady=false` 결과를 제품 승률 또는 최신 한섭 마신표로 표시하지 않는다.

## 단일 책임
- P03: 데이터 후보/출처/실장/충돌. J01 `bridge.mjs`: raw→SI/AST의 유일한 공용 변환기. J02 `research.mjs`: 연구 요청, provenance, 계획과 결과 외피. core: 계산. P07: 테이블 생성/비교. optimizer: 계승 계획.
- 기존 core/j01-adapter와 data #8 adapter는 연구 검산 레거시로 유지. 새 서비스나 배치 경로는 J01+J02를 사용. 각 담당이 자기 변환기를 확장하지 않는다.
- 기존 제품 v0.1 patch 필수와 제품 어댑터는 변경하지 않음. 실제 승인 후 별도 제품 계약. 대도주/순위/상대 조건/복합 효과/정확한 4개 구간/패시브 및 스탯 보정은 미승인.
- `prepareResearchPlan(ds,config,engine,engineRevision)`: P03 KR dataset 외피, null patch, 정확한 ID, source key+full SHA(출처 notes와 대조), 코스 전체 검토값, case별 원시 그룹/효과 검토, 조정된 가상 스탯, 명시 마신 환산 근거, seed/trials. 원천 bytes 자체는 별도 manifest 검증 필요. 코스/skill review는 원천 제한 때문에 로컬에서 작성/보관.
- 추가 조건 지원: is_last_straight==1(finalStraightReviewed), distance_type==1..4(expectedDistanceType 코스/스킬 일치), phase_random==1(randomWindowPolicy='uniform-middle-phase-research'). 마지막은 중반 1/6~2/3 균등 위치 연구 가정, 정확한 클라이언트 모델 아님. 쿨다운 1회만 계산. 공통/standalone KR 조건 차이 차단.
- `runResearch(ds,config,engine,engineRevision,table)`은 P07 generateTable을 그대로 호출. 보고서 스키마 research-report.schema.json, 실제 수치 비교 0/MAE null 고정. raw bytes/정규화 데이터 비공개 원칙 유지.
- Node CLI: `node contracts/v0.2/run-research.mjs DATASET CONFIG [ENGINE] [P07_TABLE]`. CONFIG: purpose=benchmark, mode=comparison, server=KR, patchId=null, datasetId, engineRevision(blob SHA), courseId, courseReview(J01 + expectedGeometry 전체 및 필요 시 expectedDistanceType), runner(statsKind=adjusted-research, stats, strategy, dt), rules(certified=false), seed,trials,metersPerLength,marginEvidence,conditions(연구 가정), cases[{skillId,review(J01)}]. 코스 검토 전 원천 SHA 확인. CLI는 stdout만 사용하며 이 턴 실제 전체 파일 CLI 실행 미완료.
- 이번 테스트: 최신 main의 정확한 엔진 및 optimizer 코드를 JS 실행환경에서 재검증. J01 로컬 과거 원천 선택 필드 1개 + #4/#8의 3개 검토 패턴 투영 + 합성 차단 사례 2개를 #6 고정 draft blob의 P07 함수에 전달. 전체 실제 P03 파일이나 실제 최신 KR 스킬 4종을 시험한 것은 아님. research-status.json에 수치/한계 기록. 시험 데이터 원문 미커밋.
- Draft PR #1/#3/#5/#6/#8은 작성자 준비 선언 전 그대로 유지. #4/#7은 연구 기준선으로 병합. P07 table 모듈 main 미포함이면 CLI에는 해당 고정 브랜치 파일 경로 필요.

- T05: prepareResearchPlan 선택 options={scope:'multi',fieldSize:9|12}. 기본 solo 유지; runResearch는 solo만. 다인 plan에 검토된 절대 순위 조건 전달. apps/skill-coverage.mjs는 실제 dataset+config로 검토 통과 수 분류. 신규 실제 리뷰 및 공식 패치 인증 대기.
