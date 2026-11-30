# 2026-11-30 작업 로그 — 표시 방식 정리 (별칭 · 배치 표기 · 배전 구간 · 일째 · 이른 시음)

화면에 보이는 방식만 바꿈. 계산할 수 있는 값은 저장하지 않고 화면에서 그때그때 계산(Sheets 용량 때문). 새로 저장하는 것은 `alias`(내가 고친 별칭만)와 한 잔 기록의 `rest_ok`뿐.

## 파일
- **alias.js (새 파일)** — 배전 구간(`roastZone`), DTR 불확실, 손실 한 줄(`roastDescHtml/Txt`), 일째(`roastAge`/`ageTxt`/`ageHtml`, 냉동은 냉동한 날 일째에서 멈춤), 이른 시음(`EARLY_DAYS`, `cupEarly`, `earlyBadge`), 별칭(`beanAlias`/`beanAliasFull`/`rbAlias`/`roastAlias`/`nameAlias`, 자동 규칙 `alParse`·`alProcCode`), 배치 표기(`batchLabel`/`batchLabelHtml`). `index.html`에서 app.js보다 먼저 불러옴.
- **tools/alias_dump.js (새 파일)** — `node tools/alias_dump.js raw.json` → 앱과 같은 alias.js로 생두·산 원두 별칭을 뽑음. **tools/aliaslib.py** — make_plan.py·make_notes.py가 그걸 불러 별칭을 이름처럼 씀.
- roasts.js `ROAST_LEVELS` 새 5구간(0/8/12/15/19), rest.js `roastLevelName` → `roastZone`(숙성 계산용 배전 수치는 그대로), labels.js 라벨 구간 3종 매핑은 그대로 동작(`아주 라이트→라이트`, `미디엄 다크→미디엄`) + `roastZone` 우선.
- dailycup.js(이름·고르기 창·추천 칩·고른 원두 박스·큰 `오늘 N일째`·`디게싱 [충분][덜 됨]`·기록 목록·최근 평가·마신 기록 전체·분석), dashboard.js(지금 마실 원두·냉동 칩·로스팅 카드), roasted.js(원두 탭 묶음 제목·배치 행), roasts.js(카드·상세, `#번호` 제거), beans.js(카드 별칭·상세 별칭 + 로스팅한 배치 목록·수정 화면 `별칭` 칸), easycup.js·brewcmp.js·cupplan.js·cupping.js·plan.js(이름을 별칭으로, `N일째에 마심`), index.html(생두 폼 별칭 칸), style.css(`.zn .dtr-unc .age-chip .early-bdg .dc-bigday .dc-restok .bal …`), datafix.js(한 번만 정리 `fix-20261130`).

## 규칙 요약
- 구간: 아주 라이트 <8 / 라이트 8~12 / 미디엄 12~15 / 미디엄 다크 15~19 / 다크 19~. 기존 기록은 앱을 열 때 `level_rule`이 달라서 자동으로 전부 다시 지정(DTR 있는 기록). 11/30 8번 모드 DTR 23.2% → 다크 확인.
- 이른 시음 기준: 14/10/7/5/3일(`alias.js EARLY_DAYS`). `rest_ok`가 있으면 그게 우선. 시음 기록은 지우거나 빼지 않고 흐리게 + 배지. 현재 기록 48건 중 15건이 이른 시음으로 표시됨(옛 배치 DTR이 매우 낮은 것들 포함).
- 별칭 자동 규칙·가공 코드·예외는 COFFEE_LOG_FOR_CLAUDE.md 맨 아래. 사용자가 준 예시 25개는 전부 그대로 나옴. 카구모 3개는 같은 별칭 + 1·2·3차.

## 한 번만 하는 데이터 정리 (`migrate20261130`)
1. 카구모: id 5 = 1차, mv1wir3tnhd = 2차, mwiofn6rmsy = 3차, 셋 다 `group_name '케냐 카구모 AA'` + `alias '케냐-카구모-W'`.
2. 쉬운 커핑 기록의 원두 이름을 연결된 로스팅의 생두 이름으로 맞춤: Sheets 사본 기준 **1건(A·B 2칸)** — 11/9 `에티오피아 합티무 페카두 아가 고로 워시드` → `…합타무…`. 다른 불일치는 없음(오늘의 한 잔은 0건).
3. 파나마 핀카레리다 두 개, 엘 파라이소 리치피치 1kg·샘플, 이아가즈 AA·AB는 합치지 않음.

## 확인한 것 (포트 8790 POST 차단 복사본, 실제 Sheets 데이터를 읽기만 함)
- 앱 열림 → 마이그레이션 실행(카구모 묶음, 쉬운 커핑 1건), 구간 재계산, 홈·커피한잔·원두·로스팅·생두·쉬운 커핑 화면 글자 확인, 한 잔 저장 시 `rest_ok:'less'` 저장·`이른 시음` 표시, 생두 별칭 입력·저장·비우면 자동으로 돌아감, 콘솔 오류 없음. 휴대폰 실기기(터치·줄바꿈)는 확인 못 함.
- Sheets 크기(압축 후): 배포 직전 실제 43,572자, 마이그레이션 적용 후 약 43.6천자 / 5만자.

## 하지 않은 것
- 빈본 타이머(iframe) 안의 생두 고르기 목록은 그대로 전체 이름. 라벨 출력물의 `#N`도 그대로. 쉬운 커핑·커핑 계획 데이터의 `11/7#1` 같은 참조 문자열(계획 파일 문법)도 그대로.

## 추가 (같은 날): 별칭 3개 직접 지정
`migrate20261130b`(fix-20261130b): 콜롬-애플시나몬-A-샘플 · 콜롬-핑크버본-H-샘플 · 파나마-엘부로(산 원두, 가공 코드 없음)를 `alias`로 저장. 이미 별칭이 있으면 건드리지 않음.

## 추가 (같은 날 2): 빈본 타이머 통일 · 생두 보드 · 시트 용량 줄이기
- 시작 전 백업: `D:\coffee-log-backups\coffee_db_full_20261130_170414.json`(꽉 찬 db) + `coffee_sheets_raw_20261130_170414.json`(시트 원본). 기록 수: 생두 44 · 로스팅 183 · 커피한잔 48 · 쉬운 커핑 11 · 브루잉 7 · 커핑 3 · 산 원두 17.
- 시트 용량(압축 후 셀 글자 수): 43,572 → ① 로스팅 계산값 뺌 39,844 → ② 시음 기록의 로스팅 정보 뺌 38,128 → ③ 빈 값 뺌 37,956 → ④ 계획 이름 뺌 **37,600** → ⑤ 한글 13비트 문자 **약 17,400**. 3만 자 아래라 오래된 기록 보관(archive/)은 안 함. 되돌려 비교하면 값 차이 0, 기록 개수 전후 같음.
- 새 파일: slim.js(얇게·되돌림·한글 인코딩), board.js(생두 보드), tools/dbread.js·slim_check.js. 바뀐 것: app.js(pushToSheets·syncFromSheets·importData), binbon_timer.html(별칭·id 선택), labels.js(라벨 4종), 이름 정리 여러 곳(위 문서 참고).
- 맥미니 `~/bin/cl_backup.py` 패치(원본 `cl_backup.py.bak_20261130`): 한글 13비트도 풀어서 백업. 앱 배포 전에 먼저 적용·시험함.
- 기록 개수 보존 확인: 되돌린 사본(`fatDB`)의 개수가 db 와 같을 때만 얇은 사본을 보냄(아니면 꽉 찬 사본).

## 추가 (같은 날 3): 카구모 한 생두로 합침 · 구매차수 기능 제거
- 시작 전 백업: `D:\coffee-log-backups\coffee_db_full_20261130_173125.json` / `coffee_sheets_raw_20261130_173125.json`.
- `datafix.js migrate20261130c`(fix-20261130c, 폰에서 한 번만): 카구모 세 개 → `mv1wir3tnhd`(구매량 합 6,000g, 구매일 2026-10-09, 별칭 케냐-카구모-W, 메모는 3차 것으로 채움). 로스팅·계획·노트·커피 한 잔·쉬운 커핑 원본 이름·모든 `bean_id` 참조 정리, 노트 하나만, 나머지 두 생두 삭제(사본은 localStorage). 전후 비교는 `fix20261130c_info`.
- 시험 결과(실제 데이터 사본, 저장 없음): 생두 44→42, 로스팅 183→183, 카구모 배치 22→22, 남은 양 3,460g→3,460g, 옛 id·옛 이름 참조 0.
- 구매차수 표시 제거: alias.js `beanLot` 삭제(`beanAliasFull` = `beanAlias`), 생두 보드의 "구매차수 목록" → "구매 정보 한 줄", 타이머·라벨·목록의 `2차` 같은 꼬리 없어짐.
- 새 기본: 같은 생두를 다시 사면 구매량에 더하기(beans.js `addBeanPurchase`, paste.js `pstMode`). tools/mig_check.js 추가.


## (4) 라벨: 풀네임만 + 컵노트 안 자름
- 라벨에서 별칭 줄 제거(생두·진공 2종·로스팅). 로스팅 라벨은 `M/D · N번` 만 유지.
- 컵노트는 `…` 없이 전부 표시: 줄 수 늘림(생두 최대 3, 진공 최대 4) + 글자 축소(최소 20, 극단적으로 길면 12). 줄바꿈이 · 로 시작하지 않게 `·` 앞 공백을 nbsp 로. (`labels.js` lbFitRoot `data-noell`, `lbNotes`)
- 시험: 컵노트 12개/24개, 긴 이름 조합으로 생두·진공·진공(구매) 미리보기 확인.
