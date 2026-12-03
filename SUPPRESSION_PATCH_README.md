# v0.7 알림 제외 선택 개선 (v0.7.1 hotfix)
기준: Cloudflare_One_Consulting_v0.7_scope_update.zip 적용 완료 환경. 기존 55개 규칙, 스캔 설정, 보관함 및 보고서 기능은 유지합니다.

- 모든 미제외 탐지 그룹에 다시 알리지 않음 버튼 표시. 제외된 대상이 존재하면 알림 복원 버튼도 표시합니다.
- 단일 대상은 기존 사유 팝업, 복수 대상은 기본 미선택 체크박스/전체 선택/검색/선택 건수 표시. 전체 선택은 검색 결과가 아니라 해당 팝업의 모든 대상에 적용됩니다. 사유는 선택 대상 각각에 동일하게 저장됩니다.
- 복원도 선택 또는 전체 선택 지원. 상세 화면의 개별 처리도 유지합니다.
- 새 API POST /api/suppress/batch는 인증 및 동일 출처 확인을 기존과 같이 적용합니다. 최신 완료 스캔 ID, 제품/고객 설정 일치, 대상 키 검증 후 20개씩 D1 batch로 개별 알림 상태와 감사 기록을 함께 처리합니다. 기존 제외 사유는 중복 요청 시 덮어쓰지 않습니다. 기존 /api/suppress 경로도 유지합니다.
- 배치 도중 오류 또는 스캔 변경 시 후속 배치를 중지하고 완료 응답을 받은 건수와 오류를 표시한 뒤 최신 상태를 다시 조회합니다. 새로 탐지된 다른 키는 제외되지 않습니다. 여러 배치 전체가 단일 트랜잭션인 것은 아닙니다.
- DB 테이블/마이그레이션 추가 없음. 기존 suppression 및 audit 사용. 기존 결과/보고서/스캔 이력 유지. 새 스캔 없이 사용할 수 있습니다.

## 적용
```powershell
cd C:\projects\Cloudflare_One_Consulting
Expand-Archive -Path "$env:USERPROFILE\Downloads\Cloudflare_One_Consulting_v0.7_suppression_update.zip" -DestinationPath . -Force
npm.cmd test
npx.cmd cf deploy --dry-run
git add index.html src/index.js src/ui.js src/style.css src/suppression-actions.js test/suppression-selection.test.js SUPPRESSION_PATCH_README.md
git commit -m "Add grouped finding suppression selection"
git push
```

## 검증
기존 v0.1/v0.6/v0.7 scope 소스를 합쳐 Node 22.16.0에서 전체 node --test 71/71 통과. 신규 4개 테스트: 413건 분할, 대상/사유 검증, SQLite 기반 개별 상태/감사 기록 저장 및 복원, UI 마크업 조건. Chromium 실행은 가능했으나 로컬 모의 URL 접근이 ERR_BLOCKED_BY_ADMINISTRATOR 정책으로 차단되어 실제 클릭 검증은 미완료. Cloudflare 운영 환경 배포 및 API 호출 검증 미수행. 실제 배포 후 2건 이상 그룹에서 일부 선택과 복원을 먼저 확인할 것.
