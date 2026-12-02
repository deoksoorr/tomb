// 12/2 이야기 1장 「신규 입주 교육」: 새 미션 없이 첫 걸음(lib/retain FIRST_STEPS 14칸)을 마을 관리인 대화 창으로 감싼다.
// 장면은 계정마다 한 번 (계정 해시 st1_<장면> — lib/store, POST /api/me/story). 화면은 components/overlay/StoryTalk.
//  - 장면은 프롤로그를 본 새 계정만 (me.prologueSeen). 이 기능 전에 첫 걸음을 끝낸 옛 계정은 장면 없이 1장 완료 + 칭호만
//  - 1장 완료 = 첫 걸음 큰 선물을 받았다 (retain fsDone). 칭호 t_story1 「출근 첫날부터 퇴근함」도 같은 조건 (lib/titlesServer 지표 story1)

export type Story1Beat = "start" | "grave" | "sit" | "fish" | "half" | "done";
export const STORY1_BEATS: readonly Story1Beat[] = ["start", "grave", "sit", "fish", "half", "done"];
export const STORY1_BIT: Readonly<Record<Story1Beat, number>> = { start: 1, grave: 2, sit: 4, fish: 8, half: 16, done: 32 };
export const isStory1Beat = (x: unknown): x is Story1Beat => typeof x === "string" && (STORY1_BEATS as readonly string[]).includes(x);

export const STORY1_TITLE = "1장 신규 입주 교육";
export const STORY1_TITLE_ID = "t_story1";
export const STORY1_TITLE_NAME = "출근 첫날부터 퇴근함";

/** 말하는 쪽: 관리인 · 수집가 유령 · 묘비(얼굴 대신 묘비 그림) */
export type StorySpeaker = "manager" | "collector" | "grave" | "clamgran" | "keeper" | "firewood" | "suni" | "soul" | "chairman";
export const SPEAKER_NAME: Readonly<Record<StorySpeaker, string>> = {
  manager: "마을 관리인",
  collector: "수집가 유령",
  grave: "오래된 묘비",
  // 12/3 2·3·4장 (lib/story)
  clamgran: "조개 할매",
  keeper: "언젠가 씨",
  firewood: "장작 아재",
  suni: "순이 할머니",
  soul: "넋",
  chairman: "회장님",
};

/** 한 쪽 = 두 줄까지, 줄마다 한글 17자 너비 안 (폰 390px 창에서 줄이 안 꺾이게 미리 나눠 둔다) */
export type StoryPage = {
  who: StorySpeaker;
  lines: readonly string[];
  /** 이 쪽을 넘길 때 칭호를 받았다고 알린다 (1장 칭호) */
  title?: true;
  /** 12/3 2·3·4장 보상 알림 글 (lib/story) */
  reward?: string;
  /** 12/3 화면 가운데 큰 자막 쪽 (검은 화면 — 「한 시간 뒤…」) */
  caption?: string;
  /** 12/3 이 쪽이 보일 때 화면 효과 (lowTide = 이 손님 화면에서만 바닷가 물을 뺀다 — 진짜 물때는 그대로) */
  fx?: "lowTide";
  /** 12/3 눌러서 하는 쪽 (n번 눌러야 다음 — 바지락 캐기) */
  tap?: number;
};

export const STORY1_PAGES: Readonly<Record<Story1Beat, readonly StoryPage[]>> = {
  start: [
    { who: "manager", lines: ["신규 입주자 교육 일정표입니다.", "교육비는 없고, 퇴근도 없습니다."] },
    { who: "manager", lines: ["농담입니다.", "첫 걸음 14가지만 천천히 해 봐요."] },
  ],
  grave: [
    { who: "grave", lines: ["이름 없는 신입사원 —", "내일은 꼭 칼퇴근을…"] },
    { who: "manager", lines: ["이 마을을 세운 분이에요.", "내일은… 끝내 오지 않았습니다."] },
  ],
  sit: [
    { who: "manager", lines: ["아무것도 안 하고 앉아 있었죠?", "불안했다면 정상입니다."] },
    { who: "manager", lines: ["다들 처음엔 그래요."] },
  ],
  fish: [{ who: "collector", lines: ["그 물고기, 도감에 없죠? 없죠?!", "축하해요, 당신도 이제 수집가예요."] }],
  half: [{ who: "manager", lines: ["교육 절반 끝났습니다.", "벌써 퇴근 생각나죠? 저도요."] }],
  done: [
    { who: "manager", lines: ["교육 끝.", "오늘 업무는 여기까지입니다."] },
    { who: "manager", lines: ["…이 말,", "살아서 들어 보고 싶었죠?"], title: true },
    { who: "manager", lines: ["바닷가 할매가", "일손이 필요하다더군요."] },
    { who: "manager", lines: ["물때는…", "기다려 주지 않습니다."] },
  ],
};

/** 도감 [이야기] 다시 읽기 순서와 장면 이름 */
export const STORY1_BEAT_LABEL: Readonly<Record<Story1Beat, string>> = {
  start: "교육 첫날",
  grave: "묘역 언덕",
  sit: "벤치",
  fish: "첫 물고기",
  half: "교육 절반",
  done: "교육 끝",
};

/** 화면이 아는 상태 (내 정보에서) */
export type Story1State = {
  /** 프롤로그를 본 새 계정인지 (장면은 이 계정만) */
  fresh: boolean;
  tutorialDone: boolean;
  /** 본 장면 비트 */
  seen: number;
  /** 1장 완료 (첫 걸음 큰 선물 받음) */
  done: boolean;
  /** 첫 걸음 비트 (큰 선물 받은 뒤엔 0이어도 된다) */
  mask: number;
  /** 묘비 근처에 간 적 있음 (이번 접속) */
  nearGrave: boolean;
};

const SIT_BIT = 8;
const FISH_BIT = 128;
export const STORY1_HALF = 7;
const pop = (m: number) => {
  let n = 0;
  for (let x = m >>> 0; x; x &= x - 1) n++;
  return n;
};

/** 지금 보여 줄 장면 (조건을 채웠는데 아직 안 본 것, 이야기 순서대로). 없으면 [] */
export function pendingBeats(s: Story1State): Story1Beat[] {
  if (!s.fresh || !s.tutorialDone) return [];
  const want: Record<Story1Beat, boolean> = {
    start: true,
    grave: s.nearGrave,
    sit: !s.done && (s.mask & SIT_BIT) !== 0,
    fish: !s.done && (s.mask & FISH_BIT) !== 0,
    half: !s.done && pop(s.mask) >= STORY1_HALF,
    done: s.done,
  };
  // 다 끝낸 뒤라면 남은 중간 장면은 건너뛰고 끝 장면만 (첫날 장면은 보여 준다)
  return STORY1_BEATS.filter((b) => want[b] && (s.seen & STORY1_BIT[b]) === 0 && (!s.done || b === "done" || b === "start"));
}

export const seenHas = (seen: number, b: Story1Beat) => (seen & STORY1_BIT[b]) !== 0;
