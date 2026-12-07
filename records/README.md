# P15 — 대회 및 룸매치 기록 (v0.1.0)

기록 도메인은 엔진과 분리한다. 기존 계약 v0.1.0은 변경하지 않음. 개인 기록은 브라우저/로컬 파일 등 사용자 관리 저장소에 보관하고 공개 레포에는 합성 예시만 등록한다. 프로그램은 외부 전송·수집을 하지 않는다.

## 모델
| 컬렉션 | 역할 |
|---|---|
| events | 챔미/말오스 회차·코스·일정·서버·패치 |
| builds | 육성마 당시 스탯·적성·스킬·서포트·부모·시나리오 스냅샷 |
| competitions | 대회 최종 성적(그룹/단계/순위/칭호/점수/승패), 레이스가 없어도 기록 가능 |
| sessions | 대회 실전 또는 룸매치 묶음; 탐색/통제/과거 기록 및 교정/홀드아웃 분리 |
| races | 실제 레이스별 조건, 출전마, 팀, 순위, 시간, 마신, 점수 |
| predictions | core의 다인 결과와 실측 연결; 버전·요청 ID·해시·seed·표본·확률·슬롯 매핑 |

ID는 기록 내부 고유 식별자(컬렉션별). 게임 엔티티 ID와 로컬 ID 구분. builds는 과거 스냅샷이며 현재 데이터 업데이트에 따라 덮어쓰지 않는다. 수정/정정은 원본 백업을 보존한다. parentBuildIds는 외부 스냅샷 참조 가능(현재는 존재 여부 미강제). ID 없는 옛 기록은 label과 null로 남긴다. 모르는 값은 null, 관측한 0은 0. rank는 게임에 표시된 착순(동착 표현은 허용), marginFromWinnerLengths는 승자 대비 비음수 마신(표시값/환산값 구분은 notes에). 점수는 실제 표시값만 기록하고 임의 계산하지 않는다. 일부 결과만 아는 경우 rosterComplete/resultComplete=false. 시간은 초. 실제 경기/참가자 이름, 계정 ID, 스크린샷 등은 공개 레포에 올리지 않는다.

## 기록 사용 흐름
1. 이벤트와 육성마를 저장한다. 옛 대회 최종 성적만 있으면 competitions만 기록 가능.
2. 룸매치 세션 생성 후 레이스마다 관측 내용을 추가. 미확인 필드 null 허용.
3. 엔진 완성 뒤 동일 조건의 core simulationRequest/Result에서 prediction을 연결. sessionSummary는 실측 성적만 집계하며 미상 착순을 패배로 세지 않는다.
4. controlled ROOM, 명시된 실험 계획, calibration/holdout 분리, 동일 버전/코스/조건, 완전한 출전마 스냅샷이 있는 결과만 비교 후보. holdout은 관측 전 예측 등록 필수. eligibility는 구조적 후보 판정이며 요청 원문 해시, 상대 구성, 실제 조건·독립성 검증은 P17에서 별도 수행. 동일 말 여러 출전은 개별 엔트리 표본으로 집계하고 독립성은 보장하지 않는다.

## 구현
- archive.schema.json: 구조 계약(독립 JSON Schema 2020-12).
- archive.mjs: 브라우저/Node 호환 ES module. 외부 의존성 없음. newArchive, validateArchive, importArchive, exportArchive, sessionSummary, comparisonEligibility.
- examples/archive.json: 챔미/말오스/부분 룸매치 합성 데이터. 실제 유저·대회 기록 없음.
- selftest.mjs: 합성 스냅샷 기반 회귀 테스트. Node에서 `node records/selftest.mjs` 실행.
- import/export는 JSON 문자열 기준, 실제 파일 선택·다운로드·영속 저장 UI는 P16에서 연결. validator는 이 스키마에서 사용하는 키워드와 의미 규칙만 지원하며 범용 JSON Schema 검증기 아님.
- 사전 등록 시간은 사용자 기록으로 증빙된 값이지 변경 불가 외부 타임스탬프가 아님. 예측 파일 및 레이스 원본 보존과 통계 검정은 P17. 자동 OCR/게임 클라이언트 수집 미구현.

- T05 compare.mjs: 기존 comparisonEligibility를 활용한 descriptive 비교 및 별도 exploratory T04 룸매치 대조. 미인증 연구 결과는 P17에 포함하지 않음.
