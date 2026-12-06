// 12/5 달물결 심해 2단계 보상 — 행선지(산호 미로·심해 잠수·해구의 결재권자)가 판 끝에 부르는 곳을 한 군데로 모았다.
// 서버 전용 (grantMateFish가 계정 저장소를 쓴다). 화면(게임) 쪽은 deepSetFx·mateDiveO2·mateDeepGuard를 lib/deep/diveGear·lib/deep/mates에서 바로 불러요.
// 숫자는 기획서 「장비 · 드롭 · 판 규칙」·「동료 물고기」 표 그대로 (각 파일에 있다 — 여기는 다시 내보내기만).
//
// ── 잠수 장비 「심해 출장 패키지」 (lib/deep/diveGear) ──
//  굴림: rollDeepGear(r, chance) → 드롭 id(sgSpec, 대리급·랜덤 옵션 2줄·부위 무작위) 또는 null
//   - 심해 잠수 수문장 처치마다  rollDeepGear(r, DEEP_GEAR_ODDS.warden)   (3% · 판당 DEEP_GEAR_ODDS.wardenMaxPerRun = 2개까지)
//   - 난파선 무덤 잠긴 상자마다   rollDeepGear(r, DEEP_GEAR_ODDS.lockedChest)  (2%)
//  12/6 「어디서나」: rollDeepGearMany(r, 확률들) — 판당 최대 DEEP_GEAR_MAX_PER_RUN(2)개. DEEP_GEAR_ZONE_ODDS
//   12/6 강점 정리: 잠수 장비는 결재권자가 가장 잘 나온다 (나머지 셋은 ★67 보통 판 한 판 약 9%)
//   - 유람선 shipGearChances(깬 층) = 1·2층 보스 2% · 3층 회식 부장 5% (서버 finishDeep에 연결됨)
//   - 산호 미로 coralGearChances(지킨 거점, 문어 처치) = 거점 상자마다 2% · 대왕문어 3% (finishCoral에 연결됨)
//   - 해구의 결재권자 trenchLoot(피해, 판 결과).gearChances = 끝난 판 15% + 처치 15% → rollDeepGearMany (finishTrench)
//  가방에 넣기: 캐릭터 저장(store.update) 안에서 addDeepGear(state, specs) → { state, drops } (가방이 차면 분해 재료로)
//   - 심해 잠수 산소 0·쓰러짐: 가방 안 장비는 절반 확률로 잃는다 → specs를 고른 뒤 넘긴다 (5부위 효과면 keepBag 0.7)
//  세트 효과(심해 판 안에서만): deepSetFx(equip) → { o2Start, currentPush, pressureMul, ascendSec, keepBag }
//
// ── 동료 물고기 (lib/deep/mates · mateService) ──
//  굴림(판당 한 번, 한 판 최대 1마리): rollMateFish(zone, r) → 종 또는 null
//   - 산호 미로 rollMateFish("maze", r) — 정어리 3% · 해파리 2%
//   - 심해 잠수 rollMateFish("dive", r) — 초롱아귀 2% · 해마 1% (12/6 깊이 조건 없앰)
//   - 결재권자 rollMateFish("boss", r) — 바다거북 0.5%
//  지급(판 끝 캐릭터 저장 뒤): await grantMateFish(acct, species) → { kind: "new" | "scale", species, scales } (처음이면 기본색 영구 꾸미기, 있으면 비늘 +1)
//  효과(끼운 한 마리만 — look으로): mateDiveO2(look) 심해 잠수 시작 산소 +5 · mateDeepGuard(look) 받는 피해 −0.02 (심해 구역 안에서만)
//
// ── 심해 각인 (lib/deep/engrave) ──
//  판에서 따로 부를 것 없음: 판 시작 RpgPlay.eg(캐릭터 dp.eg) → game/rpg/setGearRun withEngrave, 능력치는 서버 derive(…, dp.eg).
//  서버 dm은 maxDealPerSec(…, c.dp?.eg), 장비 힘 배율은 gearPower(…, c.dp?.eg)로 재야 각인한 정직한 판이 걸리지 않는다.

export { addDeepGear, coralGearChances, DEEP_GEAR_MAX_PER_RUN, DEEP_GEAR_ODDS, DEEP_GEAR_ZONE_ODDS, deepGearDrop, deepSetCount, deepSetFx, rollDeepGear, rollDeepGearMany, shipGearChances, type DeepSetFx } from "./diveGear";
export { MATE_FISH, MATE_ODDS, mateDeepGuard, mateDiveO2, mateFxOf, rollMateFish, type MateSpecies, type MateZone } from "./mates";
export { grantMateFish, type MateGrant } from "./mateService";
// 12/6 슬롯 각인 「심해 진주 획득」: 판 끝 진주에 egPearls(진주, (await egLifeOf(acct, now)).pearl) — 유람선은 이미 연결
export { egPearls } from "./engrave";
export { egLifeOf } from "./engraveLife";
