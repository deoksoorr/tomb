import { AVATAR_COLORS, signJoinToken } from "@tomb/protocol";
import { env } from "@/lib/env";
import { dexBadgeOf, endAutoFishOnLeave } from "@/lib/forage/service";
import { getHouseStore } from "@/lib/housing/service";
import type { HouseRecord } from "@/lib/housing/store";
import { houseVisitVerdict } from "@/lib/housing/visitCheck";
import { houseTargetText, ownerOfflineMessage } from "@/lib/housing/visitGate";
import { grantVisitPass, hasVisitPass } from "@/lib/housing/visitPass";
import { logMoves } from "@/lib/opsLog";
import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { sproutLeftMinutes } from "@/lib/sprout";
import { isManager } from "@/lib/managers";
import { isStaff } from "@/lib/staff";
import { getAccounts, NO_NAME } from "@/lib/store";
import { getStyleStore } from "@/lib/store/style";
import { champWireFor } from "@/lib/store/champ";
import { lookOf } from "@/lib/store/accounts";
import { huntGearIds } from "@/lib/rpg/huntGear";
import { getRpgStore } from "@/lib/rpg/store";
import type { RoomJoinResponse } from "@/lib/types";
import { readBody, RoomJoinSchema } from "@/lib/validate";
import { cookFxClaim } from "@/lib/cooking/fx";

const ROOM_TOKEN_TTL_SEC = 60;

/**
 * 방(마을·집·사냥터) 입장 토큰 `{ room }`. 채널 토큰과 같은 서명이고 channel 0 + room 클레임이다.
 * 집 방은 있고 숨겨지지 않은 집만. 이름·색·몸 모양·착용품은 계정에 저장된 값을 쓴다.
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { room } = await readBody(req, RoomJoinSchema);
  await rateLimit("room", req, visitorId);
  // 11/26 집 확인은 아래 읽기와 함께 (예전엔 집을 먼저 읽고 기다렸다 — 집 들어갈 때 Redis 왕복 1번 줄임). 없거나 숨김이면 그대로 404
  const houseCheck = room.startsWith("house:")
    ? getHouseStore()
        .get(room.slice("house:".length))
        .then((house): HouseRecord => {
          if (!house || house.hidden) throw new HttpError(404, "NOT_FOUND", "그 집을 찾을 수 없어요.");
          return house;
        })
    : null;
  houseCheck?.catch(() => undefined);
  const now = Date.now();
  // 11/27 방(집·사냥터·분양 마을)에 들어가면 자동 낚시는 지금 끝난다 (켠 자리를 떠났다 — 방 안 재접속이면 세션이 없어 그냥 넘어간다)
  const fishEnd = endAutoFishOnLeave(visitorId, now, room.startsWith("house:") ? "fishHouse" : "fishRoom").catch((e) => console.error("[forage] 자동 낚시 끄기 실패", e));
  const accounts = getAccounts();
  // 계정 전체 대신 이름·색·몸·착용만 (명령 9개 → 2개)
  const [house, a, style, staff, dex, champ, gear, mgr, , ck] = await Promise.all([
    houseCheck,
    accounts.appearance(visitorId, now),
    getStyleStore(accounts).get(visitorId),
    isStaff(visitorId),
    dexBadgeOf(visitorId),
    isStaff(visitorId).then((s) => champWireFor(visitorId, s, now)).catch(() => 0),
    // 11/15 사냥터 방: 낀 사냥 장비 표시 (캐릭터 저장값으로 — 화면이 주장할 수 없다). 사냥터 방만 명령 1개 더
    room.startsWith("hunt:") ? getRpgStore().get(visitorId).then((c) => huntGearIds(c.equip, c.dp?.gd)).catch(() => []) : Promise.resolve([] as string[]),
    // 11/16 매니저 (전용 칭호·채팅 딱지 — 사냥터에서도)
    isManager(visitorId, now),
    fishEnd,
    // 12/1 걸린 요리 꾸미기 버프 (집·사냥터 방에서도 — 실패하면 빼고)
    cookFxClaim(visitorId, now),
  ]);
  // 11/29 보안: 남의 집 방은 /visit와 같은 규칙 (주인 접속 중·그 집 채널·맵에 서 있음). 최근 확인을 지난 표가 있으면 묻지 않는다 (다시 접속 경쟁)
  if (house && house.owner !== visitorId && !staff) await houseRoomGate(visitorId, house, now);
  // 11/22 새싹 (사냥터·집 방에서도 이름표·채팅에)
  const nb = sproutLeftMinutes(a, { staff, mgr });
  const token = await signJoinToken(
    env.joinSecret(),
    // 31번: 운영자 표시는 서버가 확인한 뒤에만. 11/15: 이름은 운영자도 닉네임 그대로
    { visitorId, name: a.name ?? NO_NAME, color: a.color ?? AVATAR_COLORS[0], body: a.body ?? "hood", look: [...lookOf(a), ...gear], dye: style.dye, channel: 0, room, ...(staff ? { staff: true as const } : {}), ...(dex ? { dex } : {}), ...(champ ? { champ } : {}), ...(mgr ? { mgr: true as const } : {}), ...(nb ? { nb } : {}), ...ck },
    ROOM_TOKEN_TTL_SEC,
  );
  return json<RoomJoinResponse>({ room, token, wsUrl: `${env.realtimeWsUrl()}/room/${encodeURIComponent(room)}?t=${encodeURIComponent(token)}` });
});

/** 남의 집 방 입장 확인. 막히면 그 계정 접속 기록에 「남의 집 입장 막힘 (주인 미접속, join/room)」 한 줄 + 403 OWNER_OFFLINE */
async function houseRoomGate(visitorId: string, house: HouseRecord, now: number): Promise<void> {
  const passed = await hasVisitPass(visitorId, house.id, now).catch(() => false);
  const ok = passed || (await houseVisitVerdict(visitorId, house, false)).ok;
  if (!ok) {
    logMoves([{ a: visitorId, k: "mv", at: now, m: "houseNo", via: "joinRoom", tgt: houseTargetText(house), no: "offline", src: "s" }]);
    throw new HttpError(403, "OWNER_OFFLINE", ownerOfflineMessage(house.ownerName));
  }
  await grantVisitPass(visitorId, house.id, now).catch((e) => console.error("[join/room] 방문 표 늘리기 실패", e));
}
