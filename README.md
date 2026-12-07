# Umaking

우마무스메 한국 서버 챔피언스 미팅·리그 오브 히어로즈 분석 프로젝트.

**개발 시작 전 [통합 마스터 지침](UMA_TRAINER_MASTER.md)을 읽을 것.**

- 현재: P00~P01 완료, P15 기록 기반 선행 완료. [공용 계약 v0.1.0](contracts/v0.1/README.md) 등록.
- 한국 서버 기준 분석, 일본 서버 미래시 분리.
- 마신표·시뮬레이션·실제 룸매치는 독립적으로 비교.
- 공개 저장소에는 개인 식별 기록, 인증정보 및 재배포 권한이 없는 원천 자산을 저장하지 않음.

| 경로 | 소유자 |
|---|---|
| contracts/ | 슈퍼 |
| data/, tools/ingest/ | 데이터 |
| core/ | 엔진 |
| optimizer/, apps/ | 트레이너 |
| records/ | 슈퍼 |
| ui/ | UI |
| benchmarks/, tests/ | 검증 |

공용 계약 변경과 최종 통합은 슈퍼마스터 담당. 본 문서는 현황과 진입점만 제공하며 세부 규칙은 통합 마스터 지침을 따른다.

- [대회·룸매치 기록 모듈](records/README.md)

- [J02 연구 계약 v0.2](contracts/v0.2/README.md) · [UI 프리뷰](ui/README.md). 제품 인증 및 사이트 배포 미완료.

- [서비스 통합 및 사용법](ui/README.md) · 루트 정적 앱/PWA. Pages 설정 후 게시.
