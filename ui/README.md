# S01–S08 서비스 통합 / 2026-12-07
- 루트 index.html: 6탭(홈/대회/도감/계산실/육성/기록), 모바일 대응. 구 UI 경로는 루트 이동.
- 도감: 개인 로컬 P03 KR/JP dataset import, 이름/ID/종류/실장 상태 검색·페이지·상세. 원천/파생 JSON 비공개. 공식 patch/실장 인증 아님.
- 기록: P15 schema와 archive.mjs 그대로 사용. 육성마/대회/최종 성적/세션/개별 레이스 추가·수정·삭제, 복수 출전마, 참조/스키마 검증, 실제 표본 집계, JSON 백업/복원. 원본 보호: 복원 확인 및 참조 삭제 차단. 개인 데이터 IndexedDB, 외부 전송 없음. 저장 실패는 알림. 예측 생성/교정 UI 미구현.
- 계산실: v0.2 결과 import/저장/검색 가능한 스킬 이름/연구 표, 공용 J02+P06+P07 직접 연결(해당 draft 모듈 main 병합 후 사용; 브라우저 64쌍/16스킬 제한). 공식 패치·P08 미완으로 live/다인 차단. 연구 config 직접 생성 UI 미구현.
- 육성: 기존 optimizer의 optimizeParents/planGrandparents를 로컬 training/extra/roster JSON으로 직접 실행. 입력 파일 필요. 서포트·본육성·미래시 투자 제품 구현은 담당 PR 대기.
- PWA: 상대 경로 manifest, PNG 192/512 및 SVG, service worker 정적 shell 캐시. 최초 접속 온라인 필요. 기기별 실제 설치 검증 미수행.
- 배포: GitHub Pages main / root 설정 시 서비스 가능(.nojekyll). Pages 관리 API는 연결에서 미지원. Settings → Pages → Deploy from a branch → main → /(root) → Save. 사이트 실제 공개 여부 별도 확인.
- S08: 합성 model 함수 9개 점검 통과(실행 환경), P06 실제 전체 파일 CLI 결과는 #9의 담당자 검증 보고에 기반. 브라우저 E2E/기기 설치/실전 룸매치 독립 검증 미수행. S01~S07은 기반/기능 구현, S05/P16/P17/P18 최종 완료 아님.

- 후속 #10 연구 API 병합 및 UI 연결: P09 targets/research, P10 attempts, P11 deck/skills/plan, P14 timeline/budget. 입력 JSON 편집/불러오기 및 결과 JSON 백업. 기존 부모/조부모 전용 입력 UI 유지. 인증 엔진을 요구하는 P09.evaluate/P12.cm/P13.loh는 차단. 기능별 전용 폼 및 브라우저 E2E 미완. UI 모델 9개 검증 및 JS 문법 검사 통과.

## PC 우선 UI 운영 원칙 (사용자 지시)
- 분석 업무의 기본 화면은 PC 데스크톱(1280×720 이상, 1440p/와이드 대응). 좌측 고정 내비게이션, 넓은 테이블, 고정 헤더, 정보 밀도와 동시 비교를 우선한다. 모바일은 작은 화면용 별도 반응형 레이아웃으로 유지하며 PC를 모바일 기준에 맞춰 축소하지 않는다.
- 이번 반영: 900px 이상 좌측 메뉴/전체 가용 폭/표 헤더 고정/폼 확장, 모바일 하단 메뉴 유지. 실제 브라우저 화면 검수 및 다중 패널 세부 설계는 후속 작업.
- Pages 최초 설정: https://github.com/darkru2004/Umaking/settings/pages 에서 Source=Deploy from a branch, Branch=main, Folder=/(root), Save. Actions의 pages build and deployment 성공 및 https://darkru2004.github.io/Umaking/ 접속으로 배포 확인. 별도 도메인 불필요.

## T01/T02 연구 통합 및 로컬 폴더
- #1/#3/#5/#6/#8 및 #11 연구 기준선 main 통합. #11 문서 충돌은 기존 P06 실데이터 감사와 P08 섹션 모두 보존하여 merge commit. P07 모듈 main 포함. 최신 엔진 blob cd2d8a2ea9a056ca30f818bbdce64f92df5c00bf. 제품 인증 및 외부 비교 미완료.
- Chrome/Edge PC: 홈/도감에서 정규화 데이터 폴더 1회 연결, 읽기 권한이 유지되면 다음 접속 시 자동 로드. 권한 만료 시 새로고침 버튼에서 재승인. 기존 캐시 보존, 정상 파일만 갱신. 데이터 외부 전송 없음. 원격 자동 업데이트는 미설치.
- 로컬 명령: `python tools/ingest/prepare_local.py RAW_DIR PRIVATE_OUTPUT --as-of 2026-12-07`. 기존 3개 정규화 도구 실행 후 성공한 경우 출력 갱신. kr-dataset.json/jp-dataset.json/kr-training.json/jp-training.json/training-extra.json, 선택 research-config.json/research-report.json. RAW_DIR은 기존 수집기의 해시 검증 원천, PRIVATE_OUTPUT은 Git 밖. 개인 roster는 별도 입력. 로컬 명령 및 브라우저 E2E 미실행.

- T03: 육성마 등록에서 캐릭터/스킬/서포트 이름 검색과 선택(서포트 picker 최대 6), 보유 육성마 최대 4마리 스탯 비교/목표 부족분, 인자작 시행수, SP 후보 편성 폼. 공용 trainer API 직접 호출. 고급 JSON 입력 유지. 브라우저 실검수 및 부모/조부모·서포트 최적화·대회/미래시 전용 폼 후속.

- 생성 슈발그랑풍 아이콘 128px 압축 WebP 썸네일을 브랜드/파비콘/SVG PWA manifest에 적용. 원본 고해상도 PNG 교체·브라우저 설치 검증은 후속.

## T04 연구 편성 API
- #12 보고서 병합. P08 1000경기 안정성 보고(실제 정확도 검증 아님). T04 `apps/multi-research.mjs`와 trainer facade P12.research/P13.research: 연구 전용 9/12인, 내 팀 3인, 공용 P06 스탯 후보 및 P08 커널 사용. 가상 코스 무스킬 또는 실제 KR 후보+J02 최신 리뷰 config, 미지원 스킬 차단. 1~32회, 1/15 연구 dt. P12.cm/P13.loh 제품 호출은 변경하지 않음. 사용자 지정 12위 점수표의 선형 기댓값만, 보너스 제외. `ui/race-worker.mjs`에서 실행. 합성 9/12인 및 차단 테스트 12개 통과, 실제 브라우저/전체 파일 T04 검증 미완료.

- T04-C/D/E: 대회 탭에 PC 9/12인 연구 편성, 내 말 3인 보관함 가져오기, 직접 입력 스탯/적성/각질/컨디션, 검토 스킬 선택, 1~32회 Web Worker 계산 및 중단, 사용자 입력 LoH 순위점수, 팀 1착비율/착순분포/대표 경기 착순·HP·스퍼트·차단/추월·이벤트 로그/JSON 백업. 실제 구간 위치·속도 시계열은 core에 미구현. 가상 코스 무스킬과 KR reviewed를 분리. 공식 한섭 제품 결과 아님. 문법 점검만 완료, 브라우저 실사용/전체 실제 파일 T04 검증 미완.

## T05-S2~S5 UI
- 도감의 지원 현황: 고유 스킬 전체/실장/충돌/검토 통과/미검토, 9/12인 scope 및 조건/효과 빈도, 이유·필터·페이지·내보내기. 실제 local dataset+config 필요. 새 실제 리뷰 아직 없음.
- 대회: 내 팀과 접이식 상대 편성 분리, 모든 주자 보관 스냅샷 선택. 대표 경기 이벤트 시간축 그래프; 임의 위치/속도 보간 금지. trace 소비 계약 sample.trace={version:'t05-trace-v1',frames:[{t:seconds,runners:[{id,distanceM,speedMps,hp,rank}]}]}, 동일 출전마 전원, 시간 단조 증가, 초당/구간 실제 엔진 표본. 2~10000 프레임. engine trace 출력은 엔진마스터 인계 후 연결.
- 기록→룸매치·세션: 기존 P15 예측 객체 import, 구조 적합성 대조, 순위 MAE/1착 multiclass Brier/승률 오차, 제외 사유 및 백업. T04 실제 후보 연구 보고서는 모든 출전마 보관 스냅샷/전체 스킬 일치 및 통제 세션/코스/마장/데이터 일치일 때만 탐색적 비교. 패치/사전등록 미인증으로 P17 검증 집계 금지. 실제 관측 기록은 없음.
- 검사: 비교 합성 5개 + 이전 변환 11개, JS 문법 검사. 브라우저 실제 실행/실측 비교 미완료.

## T06-1~3
- #13/#14/#15 병합, 엔진 지문 갱신. order_rate 명시 검토 9/12인 half-up 및 code22 expiry 연구 후보 추가. 상대 대상/타이머 및 개별 실제 리뷰 미승인. T05 기믹 opt-in, 100m trace API 연결. 구 config는 최신 지문과 검토 재확인 필요. 경계 3개 및 JS 문법 검사, 실제 전체 데이터/브라우저 미검증.

- T06-3/5: 대회 화면 T05 기믹 선택, 100m 실제 엔진 표본의 속도/HP/착순/선두차/누적시간 차트, 삿포로 LOH 전용 진입 및 코스 ID 검증. 기본 legacy 유지. 이전 config는 신규 엔진 리뷰 필요. 문법 검사 통과, 브라우저 E2E 미실행.

- T06-4/5: 대회 탭 전략 연구실, 보관 육성마 3~7 후보/기준 3인 선택, 상대 각질 3편성/스탯/가중치, 시드/게이트/최악 가중치, 사용자 점수표, 스탯 탐색 및 SP 후보 묶음, Web Worker 실행/중단/결과 표/JSON 백업. 삿포로 기본 연구 대상. 경기 1200개 상한. 상대 무스킬 합성 조건. 입력 매핑 합성 검사와 문법 검사 통과; 전체 실제 데이터와 브라우저 실행 미확인.

### U-tools 공개 JSON 대체 경로
- Tsuyuchan-jp/umamusume-data 공개 데이터 미러 commit 8f6f60d94ff9e803ad1ef70643c946257d7499ea, manifest v0.1.16: 140코스/37 효과 코스/149파일. 실제 10105/10807 × 4각질 JSON 8개 읽기 확인. 원표 rankedCount 합 3490, 실제 공개 skills 배열 939행(백색 공통), fetchedAt 2026-08-29 UTC. 원표 전체나 현재 한섭으로 간주 금지.
- apps/utools-public-reference.mjs: 고정 commit raw URL 직접 fetch, Git blob SHA1 및 식별/행수 검증, 숫자 스킬 ID로 로컬 KR 연결, 외부 원값/자체 값 별도 표기. 원천 파일 저장소 복제 없음. 계산실 수동 버튼. 원격 브라우저 CORS/실행 확인 미완. 자체 연구 비교 인증0/MAE null. #16 전체 HTML 캡처/검증 경로 유지, 데이터마스터 소유 파일 미변경.

### T07-5A/B
- 브라우저 시작 시 GameTora 3종 고정 원천 SHA256 검증 및 IndexedDB 캐시로 KR/JP 검색 도감 자동 로딩. 실패 시 일본 공개 미러의 3종 파일 SHA256 검증, JP만 표시(서포트 일부). 공개 도감 type=publicCatalog, 엔진 P03 데이터/패치로 사용 금지. 기존 로컬 데이터 우선. 원천 복제 없음. 실제 CORS 브라우저 검수 미실시.
- U-tools 계산실 진입/코스·각질 변경 자동 로드, 기존 8개 blob 검증 유지, raw bytes 캐시 검증/오프라인 fallback, 경쟁 요청 방지. 데이터 설정 탭 추가. 합성 KR/JP 상태/격리 테스트 및 문법 검사.

### T07-5C~F
- prepare_online.py: 고정 registry 23종 원천 자동 수집/전체 SHA 검증/기존 canonical Python 변환 호출. 원본 manifest 아닌 명시 subset, 개인 폴더 한 번 연결. PC 실제 다운로드/실행 미검증.
- 외부 참조 보고서 external 하위 폴더 자동 읽기/저장, 코스·각질별 한섭 보고서 선택 및 일섭/한섭/자체 값 통합 표. 단위/패치 미확정으로 비교 인증0. ID 후보와 복수값 유지, SP 정렬은 일섭 참고값만. 신규 트레이너 추천 API 미연결. 고급 JSON 입력은 유지, 일반 도감/외부표는 자동. JS 문법 및 합성 join 검사. 브라우저 CORS/E2E 미확인. #16/#17 Draft 미병합.

### T08-1~3
- #18 외부 추천, #19 외부 비교 연구 병합. 삿포로 전용 진입 탭, 기존 T07 API로 각질/출처/육성 대상/보유·사용 서포트 선택, 스킬 후보·구매 근거/비용/선행·습득 확인·SP 조합, 차단 사유/백업. 정규화 P03 없으면 추천 차단, 도감 전용 데이터 대체 금지. 기존 다인 전략/기록 진입 링크. 실제 #19 28행×300쌍 탐색 MAE .055572, 삿포로12행 .018047; 공식 비교0. 합성 입력 매핑 및 차단/문법 체크. 실제 사용성 및 브라우저 검증 후속. #16/#17 Draft 보존.

- T08-4/5: 삿포로 탭 안에서 외부표/추천/12인 레이스/자동 편성·스탯 전환, 코스 고정 선택. 타지역/미확인 스킬은 명시 opt-in(기본 off). 데이터 기준 변경 시 이전 추천/구매 검토 초기화. 신규 추천 회귀14, probe8, UI 요청→optimizer 실제 합성 실행1 통과. 실제 브라우저 E2E/현지 데이터/실전 인증 미완; 정식 운영 보류. #16/#17 Draft 유지.
