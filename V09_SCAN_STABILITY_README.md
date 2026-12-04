# COCP v0.9 — 수동 스캔 안정화 핫픽스

적용 기준: v0.9 RBAC + recentScanLabel 빌드 핫픽스 + 테스트 기대값 수정 + 자동 스캔 비활성화 패치. 원본 프로젝트 루트에 이 ZIP을 덮어쓰세요.

## 변경 사항
- 수동 스캔 요청마다 UUID를 발급하고, 동일 요청 ID 재전송 시 동일 스캔을 조회합니다. 완료된 요청을 재실행하지 않습니다.
- D1 batch로 잠금 획득, 시작 감사 이력, 실행 행을 원자적으로 기록합니다. 현재 자동 스캔 주기/활성화 상태를 잠금 획득과 함께 확인합니다.
- 완료/실패가 확정된 소유자의 잠금은 다음 스캔에서 즉시 회수할 수 있습니다. 실행 중인 잠금은 강제로 해제하지 않습니다. 프로세스 중단이 확인되지 않은 경우 기존 15분 상한을 유지합니다.
- 소유권이 만료된 실행은 결과/진행률을 갱신할 수 없으며, 유효한 잠금 없는 실행은 상태 조회 시 실패 처리합니다.
- 첫 클릭 즉시 진행 상태 표시 및 중복 클릭 방지. 이전 응답이 최신 진행 상태를 덮어쓰지 못하도록 하고, 요청 응답이 늦더라도 동일 ID의 완료/실패가 확인되면 UI를 갱신합니다. 상태 조회 GET에 15초 타임아웃을 부여했습니다.
- 충돌 시 HTTP 409와 명확한 안내를 반환하고 스캔 로그에 '실행 미접수'로 기록합니다. 실패한 실제 실행은 기존 scans 테이블에 기록됩니다.
- 스캔 시작 시 이전 결과는 화면에서만 숨깁니다. 요청이 거절되고 새로운 스캔이 없다면 기존 결과를 복원할 수 있습니다. 명시적 초기화는 기존 동작 유지.
- 새 D1 테이블, Secret, Trigger, 패키지 변경 없음. 서비스 버전 v0.9 유지. RBAC 및 55개 규칙 유지.

## 적용 및 검증
```powershell
cd C:\projects\Cloudflare_One_Consulting
Expand-Archive -Path "$env:USERPROFILE\Downloads\Cloudflare_One_Consulting_v0.9_scan_stability_hotfix.zip" -DestinationPath . -Force
npm.cmd test
if ($LASTEXITCODE -ne 0) { throw '테스트 실패' }
npx.cmd cf build
if ($LASTEXITCODE -ne 0) { throw '빌드 실패' }
git add .
git commit -m "v0.9 Stabilize scan execution and progress synchronization"
git push
```

개발 환경 Node 22.16.0: 전체 129/129 통과. 이전 CI와 동일하게 v09.test.js를 제외한 테스트 구성 124/124 통과. 로컬 모듈 링크 검사 및 JavaScript 문법 검사 완료. 실제 Vite/Cloudflare 빌드 의존성이 설치되어 있지 않아 동일 프로덕션 빌드와 운영 배포 테스트는 미실행. D1은 SQLite 기반 테스트 더블로 검증했습니다.

배포 후 수동 스캔 1회 실행, 연속 두 번(완료 후 다시 실행), 다른 관리자 탭에서 동시 실행, 자동 스캔 비활성화 상태에서 수동 스캔, 감사 로그를 확인하세요. 실행 요청/응답 오류가 계속된다면 DevTools Network의 /api/scan HTTP 상태 및 /api/scan-progress 응답 확인이 필요합니다.

참고: 기존 HTTP 요청 기반 실행 모델을 유지하며 Cloudflare Queues/Workflows 같은 별도 내구성 있는 비동기 실행 인프라로 전환하지 않았습니다. 따라서 탭 종료 또는 Worker 강제 중단 뒤에도 반드시 스캔이 계속된다는 보장은 없습니다. 배포 시 진행 중인 스캔이 없도록 권장합니다.
