import { NAME_TAKEN_MESSAGE } from "@tomb/protocol";
import { assertNotBanned, recordSeen } from "@/lib/ban";
import { campOpen } from "@/lib/camp";
import { seaOpen } from "@/lib/sea";
import { announceFriends } from "@/lib/friends";
import { dexBadgeOf, endAutoFishOnLeave } from "@/lib/forage/service";
import { handler, HttpError, json } from "@/lib/http";
import { issueJoin } from "@/lib/joinToken";
import { rateLimit } from "@/lib/ratelimit";
import { sproutLeftMinutes } from "@/lib/sprout";
import { requireVisitor } from "@/lib/session";
import { isManager } from "@/lib/managers";
import { isStaff } from "@/lib/staff";
import { getAccounts } from "@/lib/store";
import { getStyleStore } from "@/lib/store/style";
import { recordActive } from "@/lib/store/userActivity";
import { recordSignals } from "@/lib/sameUser";
import { champWireFor } from "@/lib/store/champ";
import { ensureChampSettled } from "@/lib/weeklyChamp";
import { runAfter } from "@/lib/analyticsService";
import { ensureLotterySettled } from "@/lib/lotteryService";
import { kstDay, lookOf } from "@/lib/store/accounts";
import { DORMANT_RENAME_MESSAGE, type JoinResponse } from "@/lib/types";
import { JoinRequestSchema, readBody } from "@/lib/validate";
import { signupSrcOf, srcLabel } from "@/lib/signupSource";
import { getSignupSrc } from "@/lib/store/signupSrc";

/**
 * 입장 토큰(60초) 발급. 채널 상한은 Channel DO가 강제하고, 여기서는 채널만 고른다.
 * 전체 만석이면 대기열 주소(`{ mode: "queue" }`)를 준다. 토큰에는 몸 모양(요청에 없으면 계정 값)과 착용 중인 꾸미기가 들어간다.
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { channel, name, color, body, src } = await readBody(req, JoinRequestSchema);
  await rateLimit("join", req, visitorId);
  // 47번: 실시간 서버로 들어가는 문이라 캐시 없이 다시 판정하고, 계정의 접속 IP(해시)를 가볍게 남긴다
  await assertNotBanned(req, visitorId, true);
  const now = Date.now();
  await recordSeen(req, visitorId, now);
  // 같은 사람 판정: 기기 표시·브라우저 환경·IP 대역 해시 (응답 뒤에, 같은 값은 10분에 한 번)
  runAfter(() => recordSignals(req, visitorId, now));
  // 11/26 이번 접속 유입·시작 시각 (그 탭의 첫 입장 요청에만 실려 온다 — 관리자 「지금 접속자」, 응답 뒤에 명령 1개)
  if (src) {
    const live = { s: srcLabel(signupSrcOf(src, req.headers.get("user-agent"), now)), at: now };
    runAfter(() => getSignupSrc().setLive(visitorId, live, kstDay(now)));
  }
  const accounts = getAccounts();
  // 닉네임 중복 금지: 휴면(90일)에서 돌아왔으면 닉네임을 다시 정해야 들어온다 (입장 화면이 먼저 안내한다)
  const { renameRequired } = await accounts.visit(visitorId, now, true);
  if (renameRequired) throw new HttpError(409, "RENAME_REQUIRED", DORMANT_RENAME_MESSAGE);
  // 유저 활동: 그날 처음 들어오면 그날 활동한 계정으로 (날마다 한 번만 센다)
  await recordActive(visitorId, kstDay(now));
  // 주간 1위: 월요일 0시가 지나 처음 들어오는 요청이 지난주 1위를 정리·지급한다 (한 번만, 끝난 주는 기억해 건너뛴다)
  await ensureChampSettled(now);
  // 행운권: 토요일 저녁 8시가 지나 처음 들어오는 요청이 추첨한다 (응답 뒤에 — 입장을 늦추지 않게, 한 번만)
  runAfter(() => ensureLotterySettled(now));
  // 계정 전체(get = 명령 9개) 대신 이름·몸·착용만 (2개)
  const [account, style, staff, dex, champ, mgr] = await Promise.all([
    accounts.appearance(visitorId, now),
    getStyleStore(accounts).get(visitorId),
    isStaff(visitorId),
    dexBadgeOf(visitorId),
    isStaff(visitorId).then((s) => champWireFor(visitorId, s, now)).catch(() => 0),
    // 11/16 매니저 (전용 칭호·채팅 딱지 — 서버가 확인한 것만 토큰에)
    isManager(visitorId, now),
    // 11/27 자동 낚시: 켠 채널과 다른 채널로 들어오거나, 연결이 끊겼다가(재접속 유예가 지나) 새로 들어오면 끝낸다 (끊긴 동안은 치지 않는다)
    endAutoFishOnLeave(visitorId, now, null, undefined, { channel }).catch((e) => console.error("[forage] 자동 낚시 끄기 실패", e)),
  ]);
  // 머리 위 이름은 계정 이름이 정답. 계정에 아직 이름이 없으면 요청 이름을 이름 색인과 함께 등록한다 (다른 계정이 쓰면 거절)
  let shown = account.name;
  if (!shown) {
    const claimed = await accounts.claimName(visitorId, name, now);
    if (claimed === "taken") throw new HttpError(409, "NAME_TAKEN", NAME_TAKEN_MESSAGE);
    shown = claimed === "ok" ? name : ((await accounts.appearance(visitorId, now)).name ?? name);
  }
  // 25번 외형 바꾸기: 계정에 몸 모양이 있으면 그것이 정답 (요청 값은 입장 화면에서 처음 고른 몸)
  // 31번: 운영자 표시는 여기(서버)에서만 넣는다. 11/15: 운영자도 닉네임 그대로 (머리 위 「운영자」 칭호·이름표 장식은 이 staff 표시로만)
  // 11/22 새싹: 총 접속 3시간 미만 새 이웃이면 남은 분 (운영자·매니저 빼고, lib/sprout)
  const nb = sproutLeftMinutes(account, { staff, mgr });
  // 12/3 이야기: 새 계정은 2장(달물결 포구)을 끝내야 캠핑장 허락이 들어간다 (운영자는 늘 — 버스·친구한테 가기·집 방문 모두 실시간 서버가 이 허락으로 막는다)
  const campLocked = campOpen() && !staff ? await accounts.storyCampLocked(visitorId).catch(() => false) : false;
  const claims = { visitorId, name: shown, color, body: account.body ?? body ?? "hood", look: lookOf(account), dye: style.dye, ...(staff ? { staff: true as const } : {}), ...(dex ? { dex } : {}), ...(champ ? { champ } : {}), ...(mgr ? { mgr: true as const } : {}), ...(nb ? { nb } : {}), ...(campOpen() && !campLocked ? { camp: true as const } : {}), ...(seaOpen() ? { sea: true as const } : {}) };
  // 친구: 들어오는 순간·나간 뒤 5초에 친구들에게 바로 알리도록 실시간 서버에 맡긴다 (친구가 없으면 아무것도 안 한다, 실패해도 입장은 그대로)
  await announceFriends(visitorId, now).catch(() => undefined);
  return json<JoinResponse>(await issueJoin(channel, claims));
});
