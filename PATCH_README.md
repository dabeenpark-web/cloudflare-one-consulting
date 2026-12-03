# Cloudflare One 컨설팅 서비스 v0.3 패치

## 적용
기존 v0.2 프로젝트의 루트에 ZIP을 덮어씁니다. cloudflare.config.ts, package.json, package-lock.json, .gitignore, SQL 마이그레이션은 변경하지 않습니다. 기존 D1/R2와 Secrets, CI/CD 설정을 그대로 유지합니다.

```powershell
cd C:\projects\Cloudflare_One_Consulting
Expand-Archive -Path "$env:USERPROFILE\Downloads\Cloudflare_One_Consulting_v0.3_patch.zip" -DestinationPath . -Force
npm.cmd test
npx.cmd cf deploy --dry-run
git add index.html src test PATCH_README.md
git commit -m "Improve scan accuracy and menu-specific UI"
git push
```
배포 후 새 스캔을 실행하십시오. 기존 스캔 기록은 재계산하지 않습니다.

## 변경 사항
- 70개 규칙 유지, 초기 자동 판정 38→53개 (신규 15개), 미구현 17개. 실계정 API 응답에 따라 확인 불가 또는 해당 없음이 발생할 수 있습니다.
- Split Tunnel 모드별 include/exclude 수집, Gateway inspection.mode 매핑, DLP payload logging 설정 검사 개선.
- 로컬 관리 Tunnel을 개별적으로 구분하여 원격 관리 Tunnel 판정까지 차단하지 않습니다.
- 개인 이메일 규칙 USR-003/ACC-002/ADM-002: 고정 20개 도메인 정확히 일치 검사. src/personal-domains.js에서 관리. 국내/해외 각 10개 대표 및 레거시 주소이며 실제 사용량 순위로 검증된 목록은 아닙니다. 고객사 설정은 변경하거나 차단하지 않습니다.
- Seat 사용량은 가능한 경우 Access 사용자 seat 플래그로 집계. 할당량 자동 조회는 미검증이므로 수동 입력 유지; 실제 Overview와 비교 필요.
- Logpush HTTP 403은 권한/기능 제한으로 표시; 읽기 전용 원칙상 Token 권한을 자동으로 확대하지 않습니다.
- UI 진행률은 진단 결과 화면에서 스캔 중에만 표시. 문서 출력은 컨설팅 문서 메뉴에만 표시. 스캔 설정에는 지금 스캔 버튼 유지.
- 진단 로그: 개별 원인, 해당 없음/미구현/부분 수집 구분 개선. 신규 API 6개 수집 단계 포함 (총 23단계).

## 검증 범위
Node 단위 테스트 25개 및 JS 구문 검사. 실제 Cloudflare 계정 통합 테스트 및 운영 빌드는 미수행. 신규 규칙은 예비 구현이며, 실환경 데이터 및 고객 기준 검증이 필요합니다. 로컬 관리 Tunnel 설정, 계약상 할당 Seat, Logpush 권한, 사설 DNS 해석 등은 공개 API만으로 확인할 수 없는 경우가 있습니다. 개인 메일 Allow 검사는 직접 명시된 이메일/도메인 조건에 한정하며 그룹/IdP의 실효 권한을 모두 계산하지 않습니다.
