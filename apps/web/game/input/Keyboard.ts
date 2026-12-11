// 키보드 입력. Phaser 키보드 플러그인 대신 window 이벤트를 직접 받는다:
//  - 입력창(input/textarea/select/contenteditable)에 포커스가 있으면 무시 → 폼에서 WASD·스페이스가 그대로 입력됨
//  - Space = 점프, E = 상호작용 (Enter는 말풍선 채팅 입력칸), X/C = 앉기, 1 = 손 흔들기, 2 = 환호 (감정표현), 3~9 = 이모티콘 판 3~9번 칸 (5번), R = 타는 펫 타기·내리기
//  - 11/17 r2 F = 바닷가 갈매기 과자 던지기 (E와 나눴어요 — 장면 상호작용이 아니라 onSnack으로 따로 보내요). 11/18 마을·캠핑장 겨울판에서는 눈 던지기
//  - 오버레이 버튼에 "지금" 포커스가 남아 있으면 Space/Enter는 버튼 몫으로 둔다.
//    (UI가 게임 키를 누르면 캡처 단계에서 버튼을 blur 하므로 e.target이 아닌 document.activeElement로 판단한다.
//     그래야 HUD 버튼을 클릭한 직후의 첫 Space도 게임 상호작용이 된다)
//  - ui:blockKeys 동안은 전부 무시하고 눌린 키를 모두 뗀 것으로 친다
// event.code 기준이라 한글 자판 상태(ㅈㅁㄴㅇ)에서도 동작한다.

/** 5번 이모티콘 판 3~9번 칸 (1·2번은 손 흔들기·환호) */
export type EmoKeyAction = "emo3" | "emo4" | "emo5" | "emo6" | "emo7" | "emo8" | "emo9";
export type KeyAction = "sit" | "interact" | "jump" | "wave" | "cheer" | "ride" | EmoKeyAction;

const UP_KEYS = ["KeyW", "ArrowUp"] as const;
const DOWN_KEYS = ["KeyS", "ArrowDown"] as const;
const LEFT_KEYS = ["KeyA", "ArrowLeft"] as const;
const RIGHT_KEYS = ["KeyD", "ArrowRight"] as const;
const UP = new Set<string>(UP_KEYS);
const DOWN = new Set<string>(DOWN_KEYS);
const LEFT = new Set<string>(LEFT_KEYS);
const RIGHT = new Set<string>(RIGHT_KEYS);
const RUN = new Set(["ShiftLeft", "ShiftRight"]);
const SIT = new Set(["KeyX", "KeyC"]);
// Enter는 말풍선 채팅 입력칸 몫이다 (GameShell이 연다)
const INTERACT = new Set(["KeyE"]);
const JUMP = new Set(["Space"]);
const WAVE = new Set(["Digit1", "Numpad1"]);
const CHEER = new Set(["Digit2", "Numpad2"]);
/** 동물원 타는 펫 올라타기·내리기 */
const RIDE = new Set(["KeyR"]);
/** 11/17 r2 갈매기 과자 던지기 (사용자: E가 탈것 타기와 겹쳐 카약·제트스키·튜브를 못 탔어요). 11/18 마을·캠핑장에서는 눈 던지기 (InputHub) */
const SNACK = new Set(["KeyF"]);
/** 숫자 키 3~9 → 이모티콘 판 칸 */
const EMO_KEYS: Readonly<Record<string, EmoKeyAction>> = {
  Digit3: "emo3",
  Numpad3: "emo3",
  Digit4: "emo4",
  Numpad4: "emo4",
  Digit5: "emo5",
  Numpad5: "emo5",
  Digit6: "emo6",
  Numpad6: "emo6",
  Digit7: "emo7",
  Numpad7: "emo7",
  Digit8: "emo8",
  Numpad8: "emo8",
  Digit9: "emo9",
  Numpad9: "emo9",
};
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"]);

function isEditable(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  if (t.isContentEditable) return true;
  const tag = t.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function isButtonLike(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.tagName === "BUTTON" || t.tagName === "A" || t.getAttribute("role") === "button" || t.tagName === "SUMMARY";
}

export class KeyboardInput {
  private readonly down = new Set<string>();
  /** 12/10 막혀 있는 동안 눌린 이동 키 → 누른 시각 (그 키가 창을 닫았으면 — 낚시 창의 방향키 「일어나기」 — 막힘이 풀리는 즉시 눌린 것으로 이어 받는다) */
  private readonly heldBlocked = new Map<string, number>();
  private blocked = false;
  private attached = false;

  constructor(
    private readonly onAction: (a: KeyAction) => void,
    private readonly onSnack: () => void = () => {},
  ) {}

  attach(): void {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.clear);
    document.addEventListener("visibilitychange", this.clear);
  }

  detach(): void {
    if (!this.attached) return;
    this.attached = false;
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.clear);
    document.removeEventListener("visibilitychange", this.clear);
    this.clear();
  }

  setBlocked(b: boolean): void {
    const was = this.blocked;
    this.blocked = b;
    if (b) {
      this.down.clear();
      return;
    }
    // 방금(0.4초 안) 눌러서 창을 닫은 이동 키는 첫 키를 버리지 않고 바로 이어 간다 (요트 키 자리 낚시 중 방향키 = 낚시 끝 + 바로 몰기)
    if (was) {
      const now = performance.now();
      for (const [code, at] of this.heldBlocked) if (now - at < 400) this.down.add(code);
    }
    this.heldBlocked.clear();
  }

  readonly clear = (): void => {
    this.heldBlocked.clear();
    this.down.clear();
  };

  private any(keys: readonly string[]): boolean {
    for (let i = 0; i < keys.length; i++) if (this.down.has(keys[i])) return true;
    return false;
  }

  /** -1..1 축 (매 프레임 호출 — 할당 없음) */
  axis(out: { ax: number; ay: number }): void {
    out.ax = (this.any(RIGHT_KEYS) ? 1 : 0) - (this.any(LEFT_KEYS) ? 1 : 0);
    out.ay = (this.any(DOWN_KEYS) ? 1 : 0) - (this.any(UP_KEYS) ? 1 : 0);
  }

  /** 11/18 Space를 누르고 있는지 (캠핑장 눈덩이 굴리기 — 누르는 순간은 jump로도 온다) */
  get jumpHeld(): boolean {
    return this.down.has("Space");
  }

  /** 11/26 X(·C)를 누르고 있는지 (캠핑장 내 눈사람 길게 눌러 허물기 — 누르는 순간은 sit으로도 온다) */
  get sitHeld(): boolean {
    return this.down.has("KeyX") || this.down.has("KeyC");
  }

  get running(): boolean {
    return this.down.has("ShiftLeft") || this.down.has("ShiftRight");
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.blocked && !e.repeat && !isEditable(e.target) && (UP.has(e.code) || DOWN.has(e.code) || LEFT.has(e.code) || RIGHT.has(e.code))) this.heldBlocked.set(e.code, performance.now());
    if (this.blocked || e.isComposing || isEditable(e.target) || isEditable(document.activeElement)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const code = e.code;
    const relevant = UP.has(code) || DOWN.has(code) || LEFT.has(code) || RIGHT.has(code) || RUN.has(code) || SIT.has(code) || INTERACT.has(code) || JUMP.has(code) || WAVE.has(code) || CHEER.has(code) || RIDE.has(code) || SNACK.has(code) || code in EMO_KEYS;
    if (!relevant) return;
    if ((code === "Space" || code === "Enter") && isButtonLike(document.activeElement)) return;
    if (SCROLL_KEYS.has(code)) e.preventDefault();
    // 모달이 닫힌 뒤에도 계속 누르고 있던 키는 반복 이벤트로만 들어온다 → 눌림으로는 기록하고 액션만 건너뛴다
    this.down.add(code);
    if (e.repeat) return;
    if (SIT.has(code)) this.onAction("sit");
    else if (INTERACT.has(code)) this.onAction("interact");
    else if (JUMP.has(code)) this.onAction("jump");
    else if (WAVE.has(code)) this.onAction("wave");
    else if (CHEER.has(code)) this.onAction("cheer");
    else if (RIDE.has(code)) this.onAction("ride");
    else if (SNACK.has(code)) this.onSnack();
    else if (code in EMO_KEYS) this.onAction(EMO_KEYS[code]);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.heldBlocked.delete(e.code);
    this.down.delete(e.code);
  };
}
