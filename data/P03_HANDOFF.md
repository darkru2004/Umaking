# P03 / B 데이터 인계 (2026-12-07)
A의 PR #1과 별개로 최신 main에서 분기. 공개 저장소에는 변환 코드와 검증 집계만 게시. 원본/변환 데이터는 로컬 전용.
실행: python tools/ingest/normalize.py <manifest와 업로드 JSON 폴더> <저장소 외부 출력 폴더>
계약: 0.1.0 dataset 외피, 문자열 ID, 원천 SHA256, 서버별 KR/JP 분리. patchId/gameVersion=null, simulationReady=false. payload는 연구용 후보이며 엔진 세부 계약 승인은 별도.
KR 3022 (skill1976, character276, support572, course138, event57, rule3), JP 2965 (동일하나 JP 이벤트 미확보). KR 미실장 명시 226스킬, 나머지 스킬의 현재 실장/습득 확인 미완료. 카드 실장일 명시 KR 219+475, 미상 57+97. 일자만 존재하므로 releasedAt=null, payload.releaseDate 보존. 날짜 기반 released는 출처 주장, 공식 확정 아님.
loc.ko 재귀 객체 병합/배열 교체는 잠정 후보 규칙. standalone KR 399개 조건 비교 유지. 상위 스킬 1976개, 계승 ID는 부모별 중첩 보존(중복 부모 공유 ID 22개), 자동 중복 제거 금지. versions는 연관 ID이며 시간순 패치 아님. 효과/시간/경사 raw 단위 보존. 
코스 138개, KR 대회 57개 전부 코스 연결. 거리/노면/방향/트랙 일치. 11619/11707 직선 종점 초과, CM 8/12/20/23/28/34/41/43 tight_track 불일치. 원본 보존, 수치 임의 보정 금지. 한국 과거/현재 코스 버전 일치 미검증.
2026-12 LoH 삿포로 2600 및 2027-01 CM 교토 2000은 공지 재게시와 일치: https://m.ruliweb.com/news/board/320108/read/2296372 ; 공식 고객센터 https://kakaogames.oqupie.com/portals/1576 에서 12/4 LoH 일정 교차확인. 전체 스킬 및 카드 공식 패치 대조 미완료.
마신표: 교토2000 선입 238개 값 열람, https://docs.google.com/spreadsheets/d/1vvCcVrpD8z4m83KV0rie74CQCc4aVQI4k4GcPtrQ4C0/edit#gid=1359498161 ; 스탯/패치/발동 가정 미확인, 원본 미보관, 독립 benchmark 확정 금지. 삿포로 마신표 미확보.
실행 확인: 실제 12종 입력, KR/JP 생성, ID 중복 없음, 이벤트 연결, KR 오버라이드 분리, 명시 미실장 수, 소스 참조 일관성 및 미확정 실행 플래그 확인. 완전한 JSON Schema 검증 및 엔진 연결 테스트 미수행. 슈퍼에게 payload 세부 계약 승인, 엔진에게 원시 단위/조건 해석 및 패치 매핑 공동 확정 요청.

## J02 재검증
- 실제 원천 12종, P02 23종 스냅샷으로 재실행. normalize.py blob af972fee4c9b9e26cc2f014e7232f6f6de123d54. KR 3022 SHA256 20e290ad0e370282d4538d5675815af9976bdf19e09e5d4aa3f3333c7fe01be9; JP 2965 SHA256 3b2b0885283c215e9b7fef5489efa97ceae9d70eb6dd530d76d05a8237332287. 이전 결과 및 #9 엔진 입력과 일치.
- data/kr/release_verification.json에 12/3 비블로스 출시 근거 및 미래시 분리. 원본 불변, patchId=null. 전체 실장 공식 인증 아님.
- J02 계약과 #9 실제 전체 파일 종단 실행의 동일 입력 확인. raw→SI/AST는 공용 bridge만 사용. 181 조건 충돌/2 코스/8 이벤트 격리. 외부 수치 비교 0/MAE null. 연구용 병합 ready.
