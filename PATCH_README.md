# Cloudflare One 컨설팅 서비스 v0.4 업데이트

기존 v0.3 프로젝트의 변경 파일만 덮어씁니다. `cloudflare.config.ts`, `package.json`, `package-lock.json`, 기존 D1/R2 설정 및 Secret을 변경하지 않습니다. SQL 마이그레이션 불필요.

## 변경 내용
- Seat 수동 입력 UI 제거. 기존 수동 저장값은 스캔에서 사용하지 않으며 설정 저장 시 NULL 처리. `/access/users`로 사용 Seat 중복 제거 집계, `/subscriptions` 및 `/entitlements`에서 할당 수량 자동 조회 시도. 구독 API의 Seat component 또는 Entitlement의 `max_count` 및 Seat 관련 feature key가 명확할 때만 사용. 실제 Overview와 동일한 값인지는 아직 미검증. 일치하지 않는 수치, 모호하거나 누락된 할당 수량은 확인 불가 처리. 스크린샷의 6/50은 하드코딩하지 않음.
- API Token: `Account > Billing > Read` 추가 권장(구독 조회). Entitlements API 문서상 Account Read 필요, 기존 계정 조회 권한으로 실패한다면 해당 권한을 확인. Write/Edit 권한 추가 불필요. Logpush 403은 기존 권한 제한으로 유지.
- 진단 결과에 Seat 사용/할당 표시. 확인 불가 수량을 0으로 치환하지 않음.
- 진단 로그에서 선택한 스캔의 디버깅 JSON 다운로드. GET endpoint, HTTP 상태, 오류 코드, 응답 필드 경로/형식/배열 크기, 호출 수, 최대 응답 소요 시간, 규칙별 판정 및 실패 분류. 리소스 ID가 들어가는 URL 경로는 템플릿으로 변경. raw body, 헤더, 토큰, 이메일 값, 정책식 및 원본 설정값은 내보내지 않음. Seat 후보 수치만 별도 기록. 안전한 형태를 위한 필드명 필터와 샘플 제한을 적용했으나 공유 전에 고객 정보가 없는지 검토 필요. 최초 새 스캔부터 응답 구조 저장. 기존 스캔은 기존 판정 상태만 내보낼 수 있음. D1 scans.result 내부에 제한된 메타데이터 저장.
- 70개 규칙 모두 공식 문서 링크. 문서는 기술 근거 및 조치 안내용이며 자체 임계값을 공식 기준으로 단정하지 않음.
- 좌상단 로고 클릭 시 진단 결과로 이동. 기존 C 로고와 동일한 favicon. 모든 메뉴 상단 정렬. 지금 스캔 버튼/진행률은 진단 결과 전용. PDF 출력은 컨설팅 문서 전용. 진행률 완료 후 숨김 유지.
- 다운로드 파일명 `Cloudflare Consulting Repoty_yyyy-mm-dd.pdf` (KST 발행일). R2 내부 UUID 키는 충돌 방지를 위해 유지, 기존 보고서도 다운로드 시 날짜 파일명 적용.
- DEV-004: 사용자별 활성 장치 수 미반환 시 등록 API 기반 고유 장치 ID 집계(등록 기준임을 근거에 표시). REU-005: 목록 count 미반환 시 items API 사용, 참조된 목록의 실패는 부분 진단. TUN-003/008/010: ingress 누락 및 로컬 관리 Tunnel은 개별 확인 제한으로 처리, 조회된 다른 Tunnel 탐지 결과 보존.
- SET-003/004 API 공식 필드는 optional이므로 반환되지 않으면 확인 불가 유지. 미구현 17개 규칙은 이번 패치에서 추가 구현하지 않음.

## 적용
```powershell
cd C:\projects\Cloudflare_One_Consulting
Expand-Archive -Path "$env:USERPROFILE\Downloads\Cloudflare_One_Consulting_v0.4_update.zip" -DestinationPath . -Force
npm.cmd test
npx.cmd cf deploy --dry-run
git status
git add index.html src test public PATCH_README.md
git commit -m "Improve seat collection, diagnostic export and navigation"
git push
```
35개 단위 테스트와 JS 구문 검사를 로컬 작성 환경에서 완료. 실제 Cloudflare 계정 API 응답, Vite 빌드 및 배포/브라우저 UI 통합 테스트는 미수행. 재배포 성공 후 반드시 새로운 스캔 실행 및 JSON 다운로드. 이전 29개 제한 항목 전부가 해소된다는 보장은 없음.
