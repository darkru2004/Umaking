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

## T07 외부 마신표 자동 갱신 (2026-12-07)
- 상태: [t07_external_status.json](t07_external_status.json). 직접 원본, 공개 JSON 미러, 한국 에뮬레이터 결과를 혼합하지 않는다.
- U-tools 미러: `node tools/ingest/refresh_utools.mjs C:/UMAKING-private/mirror` (전체 공개 37코스/148파일), `--priority` (삿포로/교토 8파일). main commit 고정 → manifest/index SHA256 및 Git blob hash 확인 → 변경 blob만 다운로드 → 4각질 정합 검사 → 정상 완료 시 latest pointer 원자 갱신. 8파일 실제 읽기 939행/원본 rankedCount 3490. 백색 일반기 부분집합으로 전체 마신표 아님. 기존 UI 고정 버전 로더의 동적 캐시 연결은 슈퍼마스터 담당.
- U-tools 원본: `python tools/ingest/refresh_utools_full.py C:/UMAKING-private/original`는 우선 8개 페이지 HTML/텍스트 수집 후보. JS 렌더링/원본 변경으로 실패하면 #16의 브라우저 캡처 경로 활용. 원본 전체 등급 확인은 실제 표시 행과 대조 후에만 인증. #16 병합 전에는 해당 importer가 main에 없음. 원본 수집 성공 여부와 미러 성공 여부 분리.
- Windows 자동 갱신: `powershell -File tools/ingest/refresh_external.ps1 -PrivateCache C:/UMAKING-private -RegisterDaily -DailyAt 06:00`. 등록 없이 실행하면 1회 갱신. Windows Task Scheduler 사용자 계정으로 일일 실행; 실제 PC에서 등록 필요. 로그는 로컬 캐시, 오류 시 이전 스냅샷 유지. Node 20+와 Python 3 필요. 기존 정상 파일을 삭제하지 않는다. 실행정책 및 PATH는 사용자 PC에서 확인. 현재 자동 작업 등록/실행 미검증.
- 한국 에뮬레이터: [외부 에뮬레이터](https://ravenclaw5874.github.io/uma-emu/#/champions-meeting), [자동 마신표 제작기](https://github.com/Ravenclaw5874/Auto-Bashin-Table-Generator). 제작기 3.0.1 원본 TSV 첫 줄 16개 설정 및 스킬 id/마신을 보존하는 importer 작성. Tampermonkey 설치 후 코스/각질/스탯/적성/컨디션/기준 스킬/시행수를 지정하고 제작 시작. 생성 파일을 `node tools/ingest/import_kr_emu.mjs PRIVATE/kr-dataset.json PRIVATE/result.tsv 10105 runner PRIVATE/kr-emu`로 가져온다. 각질 runner/leader/betweener/chaser, 교토 10807. 사용자 입력/실제 실행 없이는 마신표가 생성되지 않는다. 생성 시 원본 TSV와 emulator/generator 버전 및 설정을 보관.
- 제작기 소스의 시간차 ×10은 UMAKING 거리차 ÷2.5m와 다르다. TSV provenance·패치·발동 모델 검토 전 비교 차단. ID와 이름은 후보만, 동명 및 동일 ID의 복수 발동 변형 보존. 적성 자체 비교 등 스킬 ID 없는 행은 별도 보존. 실제 TSV 생성 0, 기존 한국표 238행. 외부 정식 비교 0, MAE null, simulationReady=false. 공용 엔진/계약 수정 없음.
