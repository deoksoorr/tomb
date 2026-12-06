import { deepRaceRank, type DeepRaceResponse } from "@/lib/deep/raceRank";
import { handler, json } from "@/lib/http";
import { getVisitorId } from "@/lib/session";

/** 12/5 레이스 창 [심해 레이스] 탭: 「심해 깊이」·「결재권자 피해량」 이번 주 1~3위(시상대) + 내 줄 (운영자·정지 제외, 30초 캐시) */
export const GET = handler(async (req) => json<DeepRaceResponse>(await deepRaceRank(await getVisitorId(req))));
