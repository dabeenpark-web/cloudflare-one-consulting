# Cloudflare One 컨설팅 서비스 · v0.1

Cloudflare Workers + D1 + R2 + Browser Run 기반의 **단일 고객 계정용 MVP 소스**입니다. Cloudflare One의 설정을 읽기 전용 API로 조회하고 진단 결과, 예외, 개선 권고를 제공합니다. Cloudflare 공식 제품은 아닙니다.

## 구현 범위
- 기존 Excel A/B 규칙 70개(ID 유지)를 `src/catalog.js`에 등록. C/D 33개는 미포함.
- `src/engine.js`에 자동 판정 후보 38개 구현(Overview 3개는 수동 수량 입력 기반). 나머지 32개는 `검증 대기`로 명시. API 실패, 권한 부족, 필드 누락 시 `확인 불가`. `미탐지`는 구현한 좁은 조건에 한정하며 안전을 보증하지 않음.
- `다시 알리지 않음`은 규칙 ID + 리소스 ID 기준으로 D1에 저장. 재스캔 후에도 유지하고 알림 복원 가능. 보고서의 별도 예외 목록에 기록. 이 기능은 UI의 탐지 표시 제외이며 메일 알림을 발송하지 않음.
- 기본 60분, 설정 화면에서 5/10/15/30/60/120/180/360/720/1440분 변경. 5분 Cron이 마지막 실행 시작 시각을 비교하며 중복 스캔 방지용 SQL 잠금 적용.
- PDF: 경영진 요약, 진단 범위, 상세 근거·개선 권고·메뉴 경로, 알림 제외, 전체 규칙 상태 및 한계. Browser Run binding으로 실제 PDF 생성, 비공개 R2 보관. 최근 20개 보고서 목록 및 다운로드.
- 단일 고객 단위로 배포. 모든 사용자 권한은 Access에서 허용한 동일한 관리자 역할이며, 고객별 권한 분리/멀티테넌트는 미구현.

## 배포 순서
이 소스는 실제 Cloudflare 계정에 배포하거나 API를 호출해 확인하지 않았습니다. Node.js 22 이상, 신규 Cloudflare CLI(cf)와 Vite 플러그인 v2 beta 기준의 예시입니다. 설치한 CLI의 help 및 공식 문서로 정확한 명령 옵션을 확인하세요.

1. 압축 해제 후 `npm install` 및 `npm test`.
2. 배포 계정에서 Cloudflare CLI 인증 (`npx cf login`). 현재 설치된 CLI의 `npx cf --help` 확인.
3. Cloudflare Dashboard > Workers & Pages에서 D1 `one-consulting-db`, R2 비공개 bucket `one-consulting-reports` 생성(동일 이름으로 binding 설정). Browser Run 활성화. `cloudflare.config.ts`의 binding 이름 및 실제 resource를 확인. D1 콘솔에서 `migrations/0001.sql` 실행. 개발 환경과 프로덕션 DB를 분리하세요.
4. Cloudflare Access에서 서비스 도메인을 Self-hosted application으로 등록하고 엔지니어만 Allow. Application AUD와 팀 도메인 확인. Worker Secrets에 `CF_ACCOUNT_ID`, `CF_API_TOKEN`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` 설정. UI는 JWT 서명, issuer, audience, 만료를 확인하며 인증 실패 시 차단합니다. 운영 도메인은 Access 뒤에 두고 불필요한 workers.dev/preview 경로 비활성화. `.dev.vars.example`을 참조하되 실제 토큰을 소스에 포함하지 마세요. CLI에서 secrets 명령 지원 여부를 `npx cf cli search "worker secret"`으로 확인하거나 대시보드에서 설정하세요.
5. `npm run deploy` (`cf deploy`). 배포 후 bindings와 Cron(`*/5 * * * *`) 적용 확인. UI 접근 → 설정 → 고객사명·승인 이메일 도메인·필수 Logpush Dataset 입력 → 지금 스캔. 변경 권한 없는 API Token만 사용합니다.
6. 실제 API 응답 샘플로 각 규칙의 필드와 결과를 검수하세요. PDF 한글 출력 확인: Browser Run 환경의 한글 폰트 미지원 시 사용 권한 있는 한글 WOFF2 파일을 R2의 `assets/report-korean.woff2`에 직접 업로드하세요(소스에 폰트 미포함). PDF 생성 후 표지/본문/페이지 번호를 검수합니다.

## API Token
대상 Cloudflare 계정 하나로 scope를 제한. Zero Trust/Access 정책·사용자·서비스 토큰, device profiles·registrations, Gateway, DLP payload 설정, Cloudflare Tunnel, Account Members, Logpush 읽기 권한을 해당 endpoint 문서에 맞춰 부여. API별 정확한 permission 이름과 플랜 제공 여부는 계정에서 확인. 모든 스캔 요청은 GET만 사용. PDF는 Browser Run binding으로 생성하므로 스캔 토큰에 Browser Run Edit 권한을 추가하지 않습니다.

## 파일 구조
```
cloudflare.config.ts      D1/R2/Browser/Assets 및 Cron
vite.config.ts            Vite 설정
migrations/0001.sql       D1 schema
src/catalog.js            원본 70개 규칙
src/engine.js             판정 로직 및 개선 권고
src/collector.js          REST API 수집·페이지 처리
src/index.js              Worker API, 인증, 스캔, 상태 및 PDF
src/report.js             보고서 HTML 템플릿
index.html, src/ui.js, src/style.css  대시보드
 test/engine.test.js      Node 단위 테스트
```

## 실환경 검증 및 주요 제한
- Overview의 수량은 대시보드의 할당/사용 Seat를 직접 입력할 수 있으나 **자동 조회용 공개 API 매핑은 확인되지 않았습니다**. 입력일이 근거에 포함되며 자동 갱신되지 않습니다. 계정/플랜별 공개 API에서 같은 지표 확인 후 collector의 seat adapter 교체 필요. 실제 계약 데이터는 별도 요구하지 않음.
- 규칙 38개 중에도 API 필드/응답 형태와 업무 의도 확인이 필요. `DEV-004` 등 32개는 미구현이며 검증 대기. 일부 검사는 단순 휴리스틱(예: 광범위 IPv4 /8 이하, DNS-only, 전체 조건 표현식, 중복 정책)이고 전체 정책 평가 엔진이 아님. IPv6 범위 정밀 분석 미구현. 승인 외부 계정, 공개 서비스, DNS-only 목적, 운영/테스트 Tunnel, 고객의 필수 로그 등은 고객 검토 필요. 등록 장치 개수는 미철회 등록의 고유 device ID 기준이며 접속 중 장치 수가 아님. 장치 기본 설정 필드, 세션 duration, 토큰, DLP, Connector 응답은 실제 계정에서 교차 검증 필요.
- 로컬 관리 Tunnel configuration은 공개 API에서 확인할 수 없을 수 있음. 데이터 집합 부분 수집 오류는 해당 규칙 전체를 확인 불가로 처리. 대형 계정(리소스 150개 또는 페이지 40개 초과)은 스캔 분할/Queues 도입 필요. Workers paid 플랜 및 API/Browser/D1/R2 비용과 한도 확인.
- R2는 PDF 저장용이며 원본 설정 전체나 민감한 DLP payload 저장은 하지 않음. D1의 진단 근거에 이메일 등 개인정보가 포함될 수 있어 저장소 보안, 보존 기한, 삭제 절차 및 고객 승인을 운영 전에 마련해야 함. 자동 정리/암호화 키 관리/다중 고객 권한 격리는 별도 개발.
- Cron은 정확한 시간 보장이 아니며 오래 걸리는 대형 스캔에는 Workflows/Queues 분리 권장. PDF 생성/배포/스캔 전체는 실환경에서 미검증. Cloudflare API 토큰 및 Access 환경값은 제공되지 않아 샘플 데이터 단위 테스트만 수행.

## 공식 문서
- https://developers.cloudflare.com/cf/projects/cloudflare-config/
- https://developers.cloudflare.com/workers/configuration/cron-triggers/
- https://developers.cloudflare.com/d1/
- https://developers.cloudflare.com/r2/
- https://developers.cloudflare.com/browser-run/quick-actions/pdf-endpoint/
- https://developers.cloudflare.com/api/resources/zero_trust/
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
