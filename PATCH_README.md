# Cloudflare One Consulting v0.6 — 규칙 재정비

## 적용
v0.5 프로젝트 루트(C:\projects\Cloudflare_One_Consulting)에 이 ZIP을 덮어씁니다. `cloudflare.config.ts`, `package.json`, `package-lock.json`, 기존 D1/R2/Access 설정은 포함하지 않으며 변경하지 않습니다.

- 70개 중 14개 제외 및 2개 통합(ACC-011→ACC-002, GW-009→GW-010), SET-005 분리 신규: 55개 활성 규칙, 55개 초기 판정 구현. 규칙 ID는 재사용하지 않음.
- GW-004: 사용자/그룹 identity 제한이 없는 활성 Do Not Inspect. 모든 트래픽 무조건 예외는 기존 GW-008에서 별도 탐지하여 중복 방지.
- GW-010: Info. Malware 117, Phishing 131, Command and Control & Botnet 80. 조건 없는 활성 DNS/HTTP Block의 지원 표현식 기준. 복합/조건부 적용 범위는 확인 불가로 표시하며 정책 실효성 보증 아님.
- DLP-001: 활성 Gateway HTTP 정책의 Custom Profile 참조만 확인. CASB/SaaS 사용 여부는 범위 밖. 알 수 없는 참조식은 확인 불가.
- SET-004 전역 MFA 구성 여부, SET-005 앱/Allow 정책의 명시적 MFA disable. Cloudflare 자체 MFA 기준, IdP MFA 별도.
- TUN-008: inactive/down 또는 조회 가능한 ingress와 사설 경로 모두 부재. 로컬 관리 터널은 상태만 진단 가능하거나 경로 확인 제한. TUN-005와 상태 관련 일부 중복 가능.
- DEV-006 / TUN-002: 최신 Stable보다 낮고 설치 버전의 공식 출시일부터 90일 이상. OS별 Client 공식 다운로드/변경 이력 및 GitHub cloudflared 공개 releases API(최대 100개 이력)를 스캔할 때 조회. 비공개 계정 인증 정보는 외부 릴리스 요청에 보내지 않음. 출시일/OS/릴리스 목록이 불명확하면 확인 불가. 특히 모바일/오래된 버전은 공개 공식 이력의 범위에 따라 확인 제한 가능. 실제 운영 환경 네트워크 응답 미검증.
- ACC-002: 대표 개인 이메일 직접 Include 또는 Everyone Allow + One-time PIN IdP 허용(Require/Exclude 없음). 그룹 재귀 평가, 복합 정책 실효성은 범위 밖.
- ADM-001: 회사 소속을 추정하지 않음. Worker `COMPANY_EMAIL_DOMAINS` (예: `example.com,example.co.kr`) 또는 `src/company-policy.js`의 `companyEmailDomains` 배열에 진단 대상 고객사의 실제 도메인 지정. 미지정 시 ADM-001만 확인 불가. 직접 역할명 Super Administrator - All Privileges를 기준으로 진단하며 그룹 상속 역할 확인 제한 가능. 스캔 설정 UI는 고객사명/주기만 유지. `--force` 사용 환경에서 Dashboard 변수 유지가 불확실하면 소스의 배열에 지정. 고객사마다 값 변경 필요.
- ADM-004/005 제외: Logpush API 호출 제거, 추가 Logs Write 권한 불필요.
- Seat 자동 수집(v0.5 Entitlement 매핑)은 그대로. 실제 Overview 수치 대조 필요.
- 신규 스캔에 ruleSet=0.6 기록. 이전 진단 로그와 PDF는 보존. 신규 보고서 생성 및 현재 결과 조회에는 새 스캔 필요. D1 스키마 변경 없음.

## PowerShell
```powershell
cd C:\projects\Cloudflare_One_Consulting
Expand-Archive -Path "$env:USERPROFILE\Downloads\Cloudflare_One_Consulting_v0.6_update.zip" -DestinationPath . -Force
npm.cmd test
npx.cmd cf deploy --dry-run
git status
git add index.html src public test PATCH_README.md
git commit -m "Refine consulting rules and add release age checks"
git push
```
검증: Node.js 단위 테스트 53개 및 JavaScript 구문 검사. 실제 Cloudflare 배포, Vite 빌드 및 계정 API 통합 검증은 미수행. 배포 완료 후 반드시 새로운 스캔을 실행하고 디버깅 JSON 확인.
