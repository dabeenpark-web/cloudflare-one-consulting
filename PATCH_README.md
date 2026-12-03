# Cloudflare One Consulting v0.7 — 화면·보고서 관리 및 스캔 범위 설정 통합 패치

기준: v0.6 (55개 탐지 규칙). 기존 55개 규칙 ID 및 ruleSet 0.6 유지. 제품별 스캔 수집/판정 범위를 설정할 수 있도록 변경합니다. v0.6 또는 이전 v0.7 패치 위에 덮어씁니다. 기존 스캔/보고서는 보존하되 새 설정과 일치하는 스캔을 한 번 실행해야 현재 진단 결과 및 신규 PDF 출력이 가능합니다. 기존 package.json, lockfile, cloudflare.config.ts, Secrets, D1/R2 바인딩 유지.

## 배포 전 필수 D1 마이그레이션 (1회)
Cloudflare Dashboard > D1 > one-consulting-db > Console:

```sql
CREATE TABLE IF NOT EXISTS report_trash (report_id TEXT PRIMARY KEY, deleted_at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'trash' CHECK(state IN ('trash','purging')));
```

다음 SQL도 별도로 실행하세요 (기존 v0.7 마이그레이션을 완료했으면 위 SQL은 생략 가능).

```sql
CREATE TABLE IF NOT EXISTS scan_options (
    id INTEGER PRIMARY KEY CHECK(id=1),
    products TEXT NOT NULL DEFAULT '["ZTNA","SWG","DLP","CASB"]',
    company_email_domains TEXT NOT NULL DEFAULT ''
);
```

ZIP에 포함된 migrations/0002_report_trash.sql 및 migrations/0003_scan_scope.sql과 동일합니다. 기존 reports, scans 및 R2를 삭제하거나 재생성하지 마세요. 마이그레이션을 실행하기 전에 새 코드를 배포하면 상태 API에서 오류가 발생할 수 있습니다.

## PowerShell
```powershell
cd C:\projects\Cloudflare_One_Consulting
Expand-Archive -Path "$env:USERPROFILE\Downloads\Cloudflare_One_Consulting_v0.7_scope_update.zip" -DestinationPath . -Force
npm.cmd test
npx.cmd cf deploy --dry-run
git status
git add index.html src test migrations/0002_report_trash.sql migrations/0003_scan_scope.sql PATCH_README.md
git commit -m "Add product scan scope and company domain settings"
git push
```

## 추가 스캔 설정
- 초기값: ZTNA/SWG/DLP/CASB 모두 선택. 4개 모두 해제 가능. 제품별 규칙: ZTNA 9개(Access 및 전역/앱 MFA), SWG 10개, DLP 5개, CASB 3개. 공통 28개(개요, 장치/사용자, 재사용 목록, 통합, 네트워크/터널, Seat 제거 설정, 관리자)는 항상 평가. Cloud & SaaS 연동 상태 INT-005는 공통 통합에 포함. 선택 해제 제품 전용 API는 호출하지 않음. Gateway 정책 API는 공통 목록 참조 및 DLP에 필요하므로 계속 호출. Access 사용자/조직 API도 Seat 및 공통 설정 때문에 계속 호출.
- 스캔 설정에서 회사 이메일 도메인 입력(복수는 쉼표 구분, 정확히 일치, 하위 도메인 별도 입력). ADM-001 외부 Super Administrator에만 적용; 기존 개인 이메일 규칙에는 영향 없음. 기존 COMPANY_EMAIL_DOMAINS 환경 변수 및 company-policy.js의 값은 더 이상 사용하지 않음. 미입력 시 ADM-001 확인 불가.
- 제품 또는 고객사명, 회사 도메인 변경 시 이전 스캔은 이력에만 유지하고 새 스캔이 필요. 진행률·PDF·디버그에 실제 범위 적용. 주간 비교는 양쪽에 공통으로 존재하고 완전 판정된 규칙만 비교. 회사 도메인 기준이 바뀌거나 과거에 기록되지 않았다면 ADM-001 비교 제외.

## 기존 v0.7 변경 사항
- 동일 규칙 ID별로 탐지 목록을 한 행으로 집계하고 현재 필터에 맞는 고유 리소스 수 표시. 상세 창에서 이전/다음 버튼으로 각 리소스 조회. 제외/복원은 개별 리소스 기준. 브라우저 prompt 대신 서비스 내부 dialog에서 사유 입력.
- PDF 첫 페이지에 지난주 대비 변화. 현재 완료 스캔의 KST 달력 주(월~일) 직전 주에서 같은 고객사명/규칙 체계의 가장 최근 완료 스캔 선택. 양쪽 모두 확인 가능한 clear/finding 규칙만 비교. 중복 키 제거, 알림 제외 포함. 이전 탐지 미재현, 신규, 지속, 순감소율 표시. 미재현은 조치 완료를 보증하지 않으며 지난주 이력 없거나 이전 0건이면 비율 산정 불가. 계정 변경 시 기존 고객사명 재사용 금지(단일 계정 서비스 전제).
- PDF는 표지 전용 페이지와 정상 규칙의 전체 반복 목록을 제거하고 규칙별 이유/위험/권고/경로/공식 문서를 한 번, 각 대상별 근거는 모두 표로 보존. Seat와 알림 제외 및 제한 사유 유지. 기존 저장 PDF는 변경하지 않음.
- 보관함에서 개별 다운로드/삭제, 선택 및 전체 선택. 복수 다운로드는 브라우저에서 ZIP 생성(합계 128MB까지, 같은 날짜 파일은 UUID 접미사). 휴지통에서 복원/영구삭제. 서버는 20건씩 작업 요청을 받아 처리. 휴지통은 R2 파일 및 DB 문서 기록 유지. 영구삭제 시 R2 객체 삭제 후 D1 batch로 reports, report_trash, 관련 보고서 audit 행 삭제. R2 실패/DB 실패는 영구삭제 재시도 상태 유지, 복원 금지. D1 Time Travel/별도 백업 보존 정책까지 삭제하지 않으며 기존에 다운로드한 PDF에는 영향 없음. 스캔 이력은 주간 비교에 필요하므로 보존.
- 단위 테스트 67개 통과(기존 v0.7 60 + 신규 7, 16개 제품 조합 모의 API 호출 검증 포함), JS 구문 검사, 로컬 SQLite 및 모의 R2 삭제 테스트 통과, ZIP 압축 검증 통과. 브라우저 실행 환경 정책에 의해 실제 UI 클릭 테스트 미완료. Cloudflare 운영 배포, 실제 R2 삭제, PDF 렌더링 및 페이지 수 미검증. 먼저 테스트용 보고서로 삭제/복원/영구삭제를 검증할 것.
