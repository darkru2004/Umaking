# P01 공용 계약 v0.1.0

언어 독립 JSON Schema 2020-12를 채택한다. 계약 변경은 슈퍼 승인 후 버전업한다. 이 버전은 경계 계약이며 레이스 공식·엔티티 payload의 상세 규격은 P02~P05 연구 후 확정한다. 예제는 전부 가상 데이터다.

- schema.json: dataset / simulationRequest / simulationResult.
- data/kr, data/jp: 서버별 불변 스냅샷. shared: 공용 ID 매핑만. 서버별 실제 효과는 공유하지 않는다.
- 원천 수집본은 재배포 권한 확인 후만 커밋. 출처 라이선스 미확인 원문과 개인 기록은 로컬에 둔다.
- current 요청은 KR만 허용. future/benchmark는 서버 및 버전 명시. patchId 미상 데이터셋은 엔진 입력 불가.
- 단위: 스탯은 게임 표시값, 위치 m, 시간 s, 속도 m/s, 가속도 m/s². 마신 환산은 엔진 규칙/근거에 따름. meanMarginLengths는 기준마보다 앞이면 양수, 뒤면 음수. 비교 모드에서 baselineRunnerId 필수.
- 각질: front/pace/late/end는 도주/선행/선입/추입의 기본 분류. 특수 각질/기믹은 조사 후 명시 확장. 선수 적성 및 컨디션은 실제 게임 버전별 규칙을 연구한다.
- ID는 네임스페이스 문자열. 표시명으로 조인하지 않는다. sourceIds는 동일 데이터셋 source를 참조. release unknown 및 null의 사유는 evidence.notes에 기록. payload의 수치 단위·출처·추정 근거는 세부 계약에서 명시.
- JSON Schema 외 의미 검증: record/source/runner ID 중복 금지, source 참조 존재, 데이터셋/요청/결과 서버·patchId·datasetId 동일, course/character/skill ID가 동일 데이터셋 내 해당 종류로 존재, 현재 분석에는 실장된 레코드만, 비교 기준마가 runners에 존재, 결과 runner 집합 일치, 완료 시행 횟수 <= 요청 trials, sampleCount 일치, 확률 합계 1(허용오차 1e-6), 신뢰구간 하한<=상한, seed 및 requestId 일치. 이런 검증은 엔진/데이터 모듈 통합 시 구현한다.
- replay는 정규화된 입력과 설정의 SHA-256 및 RNG 버전을 기록하는 규약. 가상 예제는 해시를 계산하지 않았으므로 예외. 실제 구현에서 canonical JSON 및 RNG 정의를 고정한다.
- UI/optimizer는 core API를 호출. 개별 레이스 공식을 재구현하지 않는다.
- 모듈 언어/런타임/배포 프레임워크는 엔진 및 UI 연구 이후 결정. 현재 강제 CI나 배포 게이트는 없다.
