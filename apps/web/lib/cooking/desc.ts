import { buffById, FN_VALUE, isFnBuff, type FnKind } from "./catalog";

// 12/1 버프 한 문장 설명 (운영자 「체해서 초록만으론 뭐가 되는지 모르겠다」). 이름은 짧게 두고, 고르거나 확인하는 곳(결과 카드·레시피 북·가방 [요리]·냄비 칩)에 이 한 줄을 같이 보인다.
// 폰에서 한 줄에 들어가게 BUFF_DESC_MAX 글자 안 (desc.test). 기능 버프 수치는 FN_VALUE에서 그대로.

/** 한 줄 설명 최대 글자 수 (빈칸 포함) */
export const BUFF_DESC_MAX = 22;

/** 꾸미기 버프 설명 (id = 칸.이름) */
const COS_DESC: Readonly<Record<string, string>> = {
  // 몸 색
  "color.rainbow": "캐릭터가 무지개빛으로 물들어요",
  "color.goldEdge": "캐릭터에 금빛 테두리가 생겨요",
  "color.silver": "캐릭터가 은빛으로 반짝여요",
  "color.ghost": "캐릭터가 유령처럼 반투명해져요",
  "color.neon": "캐릭터가 네온 형광색으로 빛나요",
  "color.mono": "캐릭터가 흑백 사진처럼 변해요",
  "color.sepia": "캐릭터가 빛바랜 옛 사진처럼 변해요",
  "color.spicy": "매워서 캐릭터가 빨갛게 달아올라요",
  "color.cold": "추워서 캐릭터가 새파랗게 질려요",
  "color.sick": "체해서 캐릭터가 초록색으로 변해요",
  "color.glow": "밤이 되면 캐릭터가 야광으로 빛나요",
  "color.sunset": "캐릭터가 노을빛으로 물들어요",
  "color.cherry": "캐릭터가 벚꽃 분홍색으로 물들어요",
  "color.sea": "캐릭터에 바다 물빛이 일렁여요",
  "color.soot": "얼굴에 까만 그을음이 묻어요",
  // 몸 크기
  "size.big": "캐릭터 몸집이 커져요",
  "size.chubby": "캐릭터가 작고 통통해져요",
  "size.tall": "캐릭터가 길쭉하게 늘어나요",
  "size.flat": "캐릭터가 납작하게 눌려요",
  "size.bighead": "머리가 커다란 대두가 돼요",
  "size.tiny": "캐릭터가 꼬마처럼 작아져요",
  // 둘레 효과
  "aura.firefly": "주위에 반딧불이 날아다녀요",
  "aura.steam": "몸에서 김이 모락모락 나요",
  "aura.heart": "주위에 하트가 몽글몽글 떠요",
  "aura.note": "주위에 음표가 떠다녀요",
  "aura.star": "주위에 별이 반짝여요",
  "aura.snow": "주위에 눈송이가 흩날려요",
  "aura.petal": "주위에 꽃잎이 흩날려요",
  "aura.bubble": "주위에 비눗방울이 떠올라요",
  "aura.rain": "머리 위 먹구름에서 비가 내려요",
  "aura.zap": "주위에 작은 번개가 튀어요",
  "aura.fish": "주위를 물고기가 맴돌아요",
  "aura.butterfly": "나비 두 마리가 따라다녀요",
  "aura.wisp": "주위에 도깨비불이 떠다녀요",
  "aura.coin": "주위에 금화가 떨어져요",
  "aura.leaf": "주위에 낙엽이 떨어져요",
  "aura.paper": "주위에 서류가 흩날려요",
  "aura.ring": "몸 둘레에 무지개 고리가 돌아요",
  "aura.foam": "주위에 거품 방울이 올라와요",
  "aura.gull": "머리 위를 갈매기가 맴돌아요",
  // 발자국
  "foot.ink": "걸을 때 먹물 발자국이 남아요",
  "foot.flower": "걸을 때 꽃 발자국이 남아요",
  "foot.star": "걸을 때 별 발자국이 남아요",
  "foot.snow": "걸을 때 눈 발자국이 남아요",
  "foot.puddle": "걸을 때 물웅덩이 발자국이 남아요",
  "foot.fire": "걸을 때 불꽃 발자국이 남아요",
  "foot.gold": "걸을 때 금가루 발자국이 남아요",
  "foot.heart": "걸을 때 하트 발자국이 남아요",
  "foot.shell": "걸을 때 조개껍데기가 찍혀요",
  "foot.cat": "걸을 때 고양이 발바닥이 찍혀요",
  "foot.maple": "걸을 때 단풍잎 발자국이 남아요",
  "foot.note": "걸을 때 음표 발자국이 남아요",
  // 머리 위
  "head.full": "머리 위에 「배불러」가 떠요",
  "head.yum": "머리 위에 「냠」이 떠요",
  "head.zzz": "머리 위에 Zzz가 떠요",
  "head.bulb": "머리 위에 전구가 켜져요",
  "head.question": "머리 위에 물음표가 떠요",
  "head.offwork": "머리 위에 「퇴근!」 네온이 떠요",
  "head.crown": "머리 위에 작은 왕관이 빛나요",
  "head.chef": "김 나는 요리사 모자를 써요",
  "head.sweat": "머리 위에 땀방울이 맺혀요",
  "head.hearteye": "눈이 반짝이는 하트로 변해요",
  // 이름 글자
  "name.rainbow": "이름이 무지개색으로 바뀌어요",
  "name.gold": "이름이 금빛으로 빛나요",
  "name.fire": "이름이 활활 불타올라요",
  "name.ice": "이름이 꽁꽁 얼어붙어요",
  "name.wave": "이름에 물결빛이 흘러가요",
  "name.stardust": "이름에 별가루가 반짝여요",
  // 걸음걸이
  "walk.bouncy": "통통 튀면서 걸어요",
  "walk.skate": "미끄러지듯 걸어요",
  "walk.sneak": "살금살금 걸어요",
  "walk.waddle": "뒤뚱뒤뚱 걸어요",
  "walk.float": "둥실 떠서 걸어요",
  "walk.hop": "깡충깡충 뛰며 걸어요",
  "walk.crab": "옆으로 종종 게걸음으로 걸어요",
  // 재미
  "fun.jump": "점프 높이가 1.5배가 돼요",
  "fun.noShadow": "그림자가 사라져요",
  "fun.ppyong": "걸을 때마다 「뿅」 소리가 나요",
  "fun.bigSnowball": "눈덩이가 2배로 커져요",
  "fun.sitSteam": "앉으면 몸에서 김이 나요",
  "fun.bubbleHeart": "말풍선에 하트 테가 둘러져요",
  "fun.bubbleIce": "말풍선에 얼음 테가 둘러져요",
  "fun.bubbleFire": "말풍선에 불꽃 테가 둘러져요",
};

const p = (k: FnKind) => Math.round(FN_VALUE[k] * 100);

/** 기능 버프 설명 (수치는 FN_VALUE — auto·gatherExtra는 확률에 더하는 %p, crit는 치명타 확률 %, towerSec는 초) */
const FN_DESC: Readonly<Record<FnKind, string>> = {
  auto: `자동 낚시·채집 획득률이 ${p("auto")}%p 올라요`,
  bigFish: `직접 낚시 대물 확률이 ${p("bigFish")}% 올라요`,
  gatherExtra: `채집 1개 더 획득률이 ${p("gatherExtra")}%p 올라요`,
  biteWait: `낚시 입질 시간이 ${p("biteWait")}% 줄어요`,
  rareSpawn: `희귀 획득 확률이 ${p("rareSpawn")}% 올라요`,
  huntAtk: `사냥 공격력이 ${p("huntAtk")}% 올라요`,
  huntHp: `사냥 최대 HP가 ${p("huntHp")}% 올라요`,
  huntExp: `사냥 경험치가 ${p("huntExp")}% 올라요`,
  skillCd: `스킬 쿨타임이 ${p("skillCd")}% 줄어요`,
  potion: `물약 회복량이 ${p("potion")}% 올라요`,
  crit: `치명타 확률이 ${FN_VALUE.crit}% 올라요`,
  towerSec: `야근 빌딩 층 제한 시간이 ${FN_VALUE.towerSec}초 늘어요`,
  move: `이동 속도가 ${p("move")}% 빨라져요`,
  presence: `머무르기 포인트가 ${p("presence")}% 올라요`,
  snowCd: `눈싸움 던지기 쿨타임이 ${p("snowCd")}% 줄어요`,
  sellUp: `상점 판매가가 ${p("sellUp")}% 올라요`,
  buyDown: `상점 구매가가 ${p("buyDown")}% 내려요`,
};

/** 버프 한 문장 설명 (모르는 id는 빈 글) */
export function buffDesc(id: string): string {
  const d = buffById(id);
  if (!d) return "";
  if (!isFnBuff(d)) return COS_DESC[id] ?? "";
  // 12/3 높은 단계 (사냥 공격력 +15%): 같은 문장에 그 값
  if (d.v !== undefined && d.v !== FN_VALUE[d.fn]) return FN_DESC[d.fn].replace(String(p(d.fn)), String(Math.round(d.v * 100)));
  return FN_DESC[d.fn];
}
