# 데이터 P02/P03 실행계획
기준: 2026-12-07. 통합 마스터 지침 우선. 데이터 팀 소유 경로만 수정.
- D01 출처 등록: sources.json. 원천 파일과 마신표는 공개 커밋 금지(권한 미확인).
- D02 Manifest 기반 로컬 캐시 수집: 첫 대상 스킬/코스/대회, 이후 캐릭터/서포트/인자. 실패 시 이전 스냅샷 보존. 해시 변경만 요청, 순차 다운로드.
- D03 외부 마신표 수집: 2026-12 삿포로 2600m LoH, 2027-01 교토 2000m CM 우선. 공개 CSV/TSV 또는 수동 내보내기 입력 지원. 원본 헤더, 출처, 표 작성일, 대상 서버, 패치, 코스/각질/스탯/난수/발동 가정 보존. 불명은 null. 스킬 이름 매핑 검토. 외부 수치는 실측이 아니라 외부 계산값으로 분류.
- D04 KR/JP 실장 분리: ko/skills, ko/layout_data, ko/events, ko/gacha 등과 공통 파일 및 JP 대응 파일 비교. 한국어 표기 자체는 실장 증거가 아님. 공식 공지와 날짜 및 밸런스 패치 교차검증. 미래시는 현재 계산에 섞지 않음.
- D05 엔진 우선 전달: 스킬 효과/조건/단위/버전, 코스 구간/경사, 대회 조건, 외부 마신표 비교용 메타데이터. 계약 수정은 슈퍼에게 제안.
- D06 마신표 자체 생성: 엔진 P06/P07 의존. 기존 제작기와 Umalator는 비교 기준, 코드 도입은 라이선스 검토 후 결정. 동일 seed 스킬 유무의 쌍 비교, 9/12인과 단독 구분. 외부 표/자체 표/룸매치 결과는 별도 유지. 동일 엔진 기반 표는 독립 검증으로 간주하지 않음.
- D07 육성 및 미래시 데이터 전달: 상성/인자/서포트/시나리오/실장 이력.
- D08 갱신 운영: 일 1회 제안, 변경 감지 후 로컬 저장/검증, 승인된 산출물만 게시. 자동 스케줄 미설치.
현재 J02: 원천 23종을 294-key manifest 고정 스냅샷으로 실제 가져오기 완료. P03 한/일 파일 재실행 SHA 일치. `python tools/ingest/gametora.py --manifest-file RAW/umamusume.json --import-dir RAW --cache PRIVATE_CACHE`로 복원하고 출력 rawDirectory를 normalize.py에 전달. `--key KEY --download`는 검토된 manifest 지정 필수. 결측은 개별 보고, 이전 스냅샷 보존. 교토 238행 확보; 삿포로 원본 미확보, 계산 조건과 마신 단위 미확정. 기존 한국 제작기 시간차×10과 J02 거리차/2.5m 구분. 원천과 파생 데이터 공개 금지. 연구 기반 ready, 제품 patchId 미확정.

## U01–U04 U-tools 외부 비교 데이터
- [수집 상태](utools_status.json): 삿포로 10105·교토 10807의 4각질 페이지 8개 웹 텍스트 확인. 직접 원본 다운로드는 실행환경 DNS 차단; API/JSON 및 계산 공식 미확인. 서로 다른 캐시 시점의 표를 동일 패치로 합치지 않는다.
- 로컬 PC: U-tools 대상 페이지에서 `tools/ingest/utools_capture.js` 전체 소스를 브라우저 개발자 콘솔에서 실행하면 공개 8페이지 HTML/텍스트를 하나의 JSON으로 다운로드한다. 업로드하지 않는다. HTML 내 행이 없거나 자동 수집 실패 시 ONLY_CURRENT=true로 바꾸어 각 페이지를 열고 렌더링 텍스트를 개별 저장. 브라우저 실동작은 아직 미확인. 출처 페이지의 이용 조건에 맞춰 사용한다.
- `node tools/ingest/run_utools.mjs PRIVATE/kr-dataset.json PRIVATE/utools-out CAPTURE_JSON [CAPTURE_JSON...]`로 8페이지 개별 P07 형태 참조 및 집계 생성. 출력은 Git 저장소 밖. 페이지 수, metricMatches, rejected, unparsedEfficiencyMarkers, reportedMarkers, 이름 매칭 분포와 원천 해시 확인. 전체 행 수/텍스트 추출 완전성은 수동 대조 전 미인증.
- 일본어 원명으로 P03 기본/진화/계승 후보 연결. 동일 이름의 부모/계승 ID 둘 다 유지. 효율 ×100 비용 일치는 후보 힌트만 사용. KR 명시 미실장 제외 후보 따로 표기, unknown은 실장 인증 아님. U-tools 자체 ID가 확보되지 않은 상태에서 resolvedSkillId는 항상 null.
- JP 외부 참고로 보존하고 KR 인증 데이터로 강제 변환하지 않는다. 기준 스탯·적성·컨디션·순위/상대·시행수·패치·마신 환산·백분율 의미 미확인. 기존 교토 KR 238행과 동일 원출처 가능성이 있어 독립 수치 비교 중복 금지. 현재 공식 비교 0, MAE null, simulationReady=false. 엔진·공용 bridge 변경 없음.
