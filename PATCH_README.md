# Cloudflare One 컨설팅 서비스 v0.2 기능 패치

기존 v0.1 Git 프로젝트 루트에 ZIP의 내용을 덮어쓰세요. 기존 cloudflare.config.ts, package.json, package-lock.json, D1 SQL 스키마, Secrets와 R2 설정은 변경하지 않습니다.

- 스캔 설정에 지금 스캔 버튼 추가 (저장된 설정 기준).
- 실제 수집 완료 17개 그룹 + 규칙 평가 + 결과 저장의 19개 작업 기준으로 진행률 산정. 오류로 종료된 그룹도 처리 완료에 포함하며, 진행률은 진단 성공률이나 남은 시간 예측이 아님. 규칙 판정은 기존 동기 엔진이 모두 반환한 시점에 갱신.
- 실행 중 브라우저에서 2초마다 상태를 조회. 유휴 상태에서는 약 10~12초마다 조회. 수동 스캔 HTTP 요청은 완료까지 유지되므로 실행 중 탭을 닫지 않는 것을 권장. 기존 15분 잠금 제한을 넘긴 실행은 화면에서 실패로 표시.
- 진단 로그: 최근 20개 실행 선택, 전체 실행 실패, 확인 불가/검증 대기 사유 및 조치 힌트, 수집 소스별 상태와 시각. 기존 완료된 스캔은 기존 규칙의 사유를 볼 수 있으나 API 그룹별 로그는 새 스캔부터 기록. 상세 로그는 기존 Access 인증 뒤에서만 조회.
- 실행 중에는 기존 scans.result JSON에 진행 스냅샷을 저장하고, 완료 시 기존 결과 형식에 progress 속성을 추가. D1 마이그레이션 불필요.
- 기존 70개 규칙, 38개 초기 판정 구현은 유지. 새로운 탐지 규칙을 추가한 패치가 아님.

## Windows PowerShell 적용

ZIP을 다운로드 폴더에 저장한 뒤 프로젝트 루트에서:

```powershell
cd C:\projects\Cloudflare_One_Consulting
Expand-Archive -Path "$env:USERPROFILE\Downloads\Cloudflare_One_Consulting_v0.2_patch.zip" -DestinationPath . -Force
npm.cmd test
npx.cmd cf deploy --dry-run
 git status
 git add index.html src/index.js src/collector.js src/ui.js src/style.css src/scan-progress.js test/scan-progress.test.js PATCH_README.md
 git commit -m "Add live scan progress and diagnostic logs"
 git push
```

테스트는 총 13개(기존 8개 + 추가 5개). 패치 작성 환경에서 JS 문법 검증 및 13개 테스트 통과. Cloudflare 운영 계정의 실제 D1/API/브라우저 UI 통합 테스트와 Vite 배포는 미검증. 기존 GitHub 자동 배포 설정 유지.
