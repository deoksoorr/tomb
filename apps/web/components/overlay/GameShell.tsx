"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import dynamic from "next/dynamic";
import { bridge, type GameStartOptions } from "@/game/bridge";
import { resumeLeftRun } from "@/game/runLeave";
import { isTouchUi } from "@/game/input/keyHint";
import { api } from "@/lib/api";
import { useBagNew } from "@/lib/hooks/useBagNew";
import { useBridgeEvent, useBridgeValue } from "@/lib/hooks/useBridge";
import { useGraves } from "@/lib/hooks/useGraves";
import { useGameKeyboardGuard } from "@/lib/hooks/useKeyBlock";
import { meStore, useMe } from "@/lib/hooks/useMe";
import { useMediaQuery } from "@/lib/hooks/useMedia";
import { useMyGraves } from "@/lib/hooks/useMyGraves";
import { useNotices } from "@/lib/hooks/useNotices";
import { showToast, useToasts } from "@/lib/hooks/useToasts";
import { useRideBlocked } from "@/lib/hooks/useRideBlocked";
import { rideGateAlert } from "@/lib/rideStop";
import {
  HUNT_NO_PATH_TOAST,
  huntPress,
  huntWalkHint,
  walkingAfter,
} from "@/lib/huntWalk";
import { SHOP_NO_PATH_TOAST, shopWalkHint } from "@/lib/shopWalk";
import { HOUSING_NO_PATH_TOAST, housingWalkHint } from "../noHouse/noHouseText";
import { takeShopTab } from "../shop/shopTab";
import { readItem, UI_KEYS, writeItem } from "@/lib/storage";
import { onBackgroundChange } from "@/lib/background";
import { onVisibleAgain, tabHidden } from "@/lib/hooks/visibleAgain";
import {
  PRESENCE_HIDDEN_INTERVAL_MS,
  PRESENCE_INTERVAL_MS,
  type PublicGrave,
} from "@/lib/types";
import { emitLook, restoreLook } from "../account/actions";
import ActivityDialog from "../account/ActivityDialog";
import BagDialog from "../account/BagDialog";
import FireworkDialog from "../account/FireworkDialog";
import {
  fireworkEntries,
  pointsText,
  type MyGraveEntry,
} from "../account/items";
import MyGraves from "../account/MyGraves";
import MyPanel from "../account/MyPanel";
import ShrineDialog from "../account/ShrineDialog";
import BgmPlayer from "../bgm/BgmPlayer";
import { soundMix } from "@/lib/soundMix";
import BuryForm, { type BuryMode } from "../grave/BuryForm";
import GraveModal from "../grave/GraveModal";
import PassedDialog from "../grave/PassedDialog";
import Minimap from "./Minimap";
import StayBonus from "./StayBonus";
import {
  guideToQuestBoard,
  RetainDock,
  RetainLayer,
  RetainPhoneChip,
  useLookStep,
  useNewbie,
} from "./RetainHud";
import { openDevNotes } from "@/lib/devNotes/open";
import DevNoteCard from "./DevNoteCard";
import CookAlertCard from "../cook/CookAlertCard";
import CookAlertChip from "../cook/CookAlertChip";
import CookWalkHint from "../cook/CookWalkHint";
import { cookAlertStore } from "../cook/cookAlertStore";
import StaffMenu from "./StaffMenu";
import PotChip from "./PotChip";
import {
  KingBlessChip,
  KingBlessDialog,
  KingBlessDock,
  StatueFeed,
  StatueRaceDialog,
} from "./KingBless";
import {
  TopLeftCluster,
  TopLeftProvider,
  useTopLeftSlots,
} from "./TopLeftCluster";
import RankingList from "../grave/RankingList";
import RankingPanel from "../grave/RankingPanel";
import ChairLayer from "../chairman/ChairLayer";
import RaceWindow, { openRaceTab } from "../chairman/RaceWindow";
import ShopDialog from "../shop/ShopDialog";
import { cx } from "../ui/cx";
import Dialog from "../ui/Dialog";
import PixelIcon from "../ui/PixelIcon";
import ui from "../ui/ui.module.css";
import CameraControls from "./CameraControls";
import ChannelMenu from "./ChannelMenu";
import FireworkButton from "./FireworkButton";
import GuideDialog from "./GuideDialog";
import { RideStopHost } from "./RideStopDialog";
import Hud, { StatusBanners, ToastList } from "./Hud";
import { useLaneItem, useTopClear } from "./screenLanes";
import MenuSheet, { type MenuTarget } from "./MenuSheet";
import MobileControls from "./MobileControls";
import NetHud from "./NetHud";
import ExprRadial, { ExprButton } from "./ExprRadial";
import SayDialog from "./SayDialog";
import { ChatSheet } from "./ChatInput";
import ChatLog, { focusChatLog } from "./ChatLog";
import SettingsDialog from "./SettingsDialog";
import { escOpensSettings } from "./settingsEsc";
import ReportLayer from "./ReportLayer";
import SproutTip from "./SproutTip";
import Tutorial from "./Tutorial";
import OpenSeaGuide from "../yacht/OpenSeaGuide";
import Prologue from "./Prologue";
import StoryTalk from "./StoryTalk";
import { shouldPlayPrologue } from "@/lib/prologue";
import UpdateNotice from "./UpdateNotice";
import styles from "./GameShell.module.css";
import HousingOffice, {
  type HousingIntent,
} from "@/components/housing/HousingOffice";
import { CAMP_SALE_GUIDE } from "@/components/housing/campOfficeText";
import { campOf } from "@/game/camp/campSaleApi";
import { housingApi } from "@/lib/housing/client";
import MyHouseDialog from "@/components/housing/MyHouseDialog";
import { hopChannel } from "@/components/housing/channelHop";
import { houseChannelFullMsg } from "@/game/net/switchPolicy";
import { graveChannelFor } from "@/game/world/graveChannel";
import type { PublicHouse } from "@/lib/housing/types";
import {
  isRideablePet,
  type CampHomeKind,
  type CosmeticSlot,
  type MapId,
} from "@tomb/protocol";
import HuntLobby from "@/components/rpg/HuntLobby";
import { towerTaunt } from "@/lib/rpg/tower";
import ForageLayer from "@/components/forage/ForageLayer";
import RideButton from "@/components/zoo/RideButton";
import ZooLayer from "@/components/zoo/ZooLayer";
import ArenaLayer from "@/components/arena/ArenaLayer";
import WishDialog from "@/components/plaza/WishDialog";
import LotteryDialog from "@/components/plaza/LotteryDialog";
import SkyHud from "@/components/sky/SkyHud";
import PlayGauges from "./PlayGauge";
import { markPresence } from "@/lib/presenceClock";
import SeaViewHud from "@/components/sea/SeaViewHud";
import GhostLayer, { GhostStaffButton } from "@/components/sea/GhostLayer";
// 12/5 달물결 심해 행선지 창 (바닷가 잠수 정류장 E)
import DeepLayer from "@/components/deep/DeepLayer";
import AquaLayer from "@/components/deep/AquaLayer";
import SeasonShopDialog from "@/components/seasonShop/SeasonShopDialog";
import BungeoCalls from "../bungeo/BungeoCalls";
import BungeoCartDialog from "../bungeo/BungeoCartDialog";
import SelectCalls from "../selectShop/SelectCalls";
import StaffSelectWatch from "../selectShop/StaffSelectWatch";
import SelectShopDialog from "../selectShop/SelectShopDialog";
import MungnyangDialog from "@/components/mungnyang/MungnyangDialog";
import OfficeShopDialog from "@/components/office/OfficeShopDialog";
import OddsLayer from "@/components/odds/OddsLayer";
import { SnackVendLayer } from "@/components/sea/GullSnacks";
import UrgentHud from "@/components/forage/UrgentHud";
import { urgentStore } from "@/components/forage/urgentStore";
import QuestPeek from "@/components/forage/QuestPeek";
import Telescope from "@/components/rpg/Telescope";
import HauntDialog from "@/components/haunt/HauntDialog";
import GoblinClaim from "./GoblinClaim";
import ChampNotice from "./ChampNotice";
import TitleNotice from "./TitleNotice";
import { useTitleNews } from "@/lib/hooks/useTitleNews";
// 10·11·23번: 출석 달력 · 선물함 · 확성기
import CalendarDialog from "../account/CalendarDialog";
import GiftsDialog from "../account/GiftsDialog";
// 친구 (목록·신청·위치·접속 알림)
import FriendsDialog from "../account/FriendsDialog";
import { useFriendPresence } from "./useFriendPresence";
import FriendNotice from "./FriendNotice";
import OpShoutSpot from "./OpShoutSpot";
import CampTalk from "../camp/CampTalk";
import CampBgm from "../camp/CampBgm";
import CampBbq from "../camp/CampBbq";
import CookWindow from "../cook/CookWindow";
import CookShareChip from "../cook/CookShareChip";
import RaftBooth from "../camp/RaftBooth";
import MarinaLayer from "../yacht/MarinaLayer";
import YachtChip from "../yacht/YachtChip";
import YachtInvite from "../yacht/YachtInvite";
import YachtShopLayer from "../yacht/YachtShop";
import BoutiqueLayer from "../boutique/BoutiqueDialog";
import SparkShopLayer from "../sparkShop/SparkShopDialog";
import SignboardLayer from "../signboard/SignboardDialog";
import RaftRenew from "../camp/RaftRenew";
import MegaphoneFeed from "./MegaphoneFeed";
import { installViewKeyGuard } from "@/lib/viewKeyGuard";
import { useSocial } from "./useSocial";
// 창 빈자리 채우기: 묘비·랭킹 안내, 채널 기록
import GraveGuide from "../account/GraveGuide";
import RankingGuide from "../grave/RankingGuide";
import GraveyardNow from "../grave/GraveyardNow";
import { rememberChannel } from "@/lib/channelHistory";
import {
  photoAllowed,
  photoKeyAction,
  type PhotoGate,
} from "@/lib/photo/photoRules";
import { toUi, useUiScale } from "@/lib/uiScale";

const GameCanvas = dynamic(() => import("@/game/GameCanvas"), { ssr: false });
// 11/19 촬영 모드 화면은 들어갈 때만 불러온다
const PhotoMode = dynamic(() => import("../photo/PhotoMode"), { ssr: false });

const KEY_HINTS = [
  "Space는 점프, E는 살펴보기",
  "T는 표현, Y는 즐겨찾기 표현",
  "휠로 확대·축소, 오른쪽 버튼으로 끌면 둘러보기",
];

/** 데스크톱에서 처음 입장했을 때 한 번만 키 조작 힌트를 띄운다 */
function useKeyHints(active: boolean) {
  useEffect(() => {
    if (!active || readItem(UI_KEYS.cameraHintSeen)) return;
    const timer = setTimeout(() => {
      writeItem(UI_KEYS.cameraHintSeen, "1");
      KEY_HINTS.forEach((hint) => showToast(hint, 7_000));
    }, 1_500);
    return () => clearTimeout(timer);
  }, [active]);
}

/**
 * 입장: 내 계정을 불러오고(입장 화면에서 이미 받았으면 그대로), 월드가 보이면 입장 기록 (10번: 출석 포인트는 출석 달력에서 받는다 → earned는 0).
 * 착용 증서는 입장 기록 응답에 같이 온다 (옛 서버면 GET /api/me/look으로)
 */
function useAccountOnEnter(
  ready: boolean,
  name: string,
  color: string,
  body: string | undefined,
) {
  useEffect(() => {
    if (!meStore.getSnapshot().me) void meStore.refresh();
  }, []);
  useEffect(() => {
    if (!ready) return;
    api
      .attend(name, color, body)
      .then(({ me, earned, look }) => {
        meStore.set(me);
        if (look) emitLook(look);
        else
          restoreLook().catch(() => {
            // 착용 정보가 없으면 기본 모습
          });
        const points = pointsText(earned);
        if (!points) return;
        const streak =
          me.attendance.streak > 1 ? ` · ${me.attendance.streak}일 연속` : "";
        showToast(`출석했어요 ${points}${streak}`, 5_000);
      })
      .catch(() => {
        // 출석 실패는 조용히 (다음 입장 때 다시)
      });
  }, [ready, name, color, body]);
}

/** 이 화면(페이지)의 머무르기 sid: 같은 화면에서 연달아 온 기록만 서버가 몰아서 센다 (새로고침·다시 열면 바뀐다) */
const PRESENCE_SID =
  Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-6);

/**
 * 머무르기 포인트: 게임 중에는(탭이 숨겨지거나 다른 창을 보는 중에도) 서버에 알린다.
 *  - 앞에 있는 동안 10분마다. 뒤로 간 동안(lib/background: 숨긴 탭·포커스 잃고 5초)은 30분마다 한 번만 보내고
 *    서버가 같은 화면(sid)이면 흐른 시간만큼 몰아서 센다
 *  - 돌아오면 마지막으로 보낸 지 10분이 지났을 때 (흩어서) 바로 한 번 → 뒤로 간 동안의 몫을 한 번에 받는다
 */
function usePresencePoints(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let sentAt = Date.now();
    markPresence(sentAt);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      const every = tabHidden()
        ? PRESENCE_HIDDEN_INTERVAL_MS
        : PRESENCE_INTERVAL_MS;
      timer = setTimeout(send, Math.max(0, sentAt + every - Date.now()));
    };
    function send() {
      sentAt = Date.now();
      schedule();
      api
        .presence(PRESENCE_SID)
        .then(({ earned, me, tick }) => {
          markPresence();
          if (me) meStore.set(me);
          else if (tick) meStore.applyPresence(tick);
          if (earned > 0) showToast(`머무른 덕분에 +${earned} 포인트`);
        })
        .catch(() => {
          // 다음 간격에 다시
        });
    }
    schedule();
    // 뒤로 가면 다음 보내기를 30분 뒤로 미루고, 돌아오면 10분이 지났을 때 바로 (아니면 남은 시간 뒤에)
    const offBg = onBackgroundChange((bg) => {
      if (bg) schedule();
    });
    const offVisible = onVisibleAgain(() => {
      if (Date.now() - sentAt >= PRESENCE_INTERVAL_MS) send();
      else schedule();
    });
    return () => {
      if (timer) clearTimeout(timer);
      offBg();
      offVisible();
    };
  }, [active]);
}

type Panel =
  | "guide"
  | "me"
  | "shop"
  | "channels"
  | "graves"
  | "bag"
  | "notices"
  | "menu"
  | "ranking"
  | "race"
  | "fireworks"
  | "shrine"
  | "hunt"
  | "wish"
  | "telescope"
  | "housing"
  /** 11/24 [집]: 내 집 한눈에 보기 (집이 없으면 바로 분양 사무소) */
  | "myhouse"
  | "activity"
  | "passed"
  | "calendar"
  | "gifts"
  | "friends"
  | "haunt"
  | "tower"
  | "lottery"
  /** 11/19 광장 기간 한정 노점 (계절 보따리상 = 코디 · 가구 보따리상 = 가구) */
  | "seasonCos"
  | "seasonFurn"
  /** 11/19 동물원 정문 왼쪽 「분양사 보리」 (강아지·고양이 펫·집 가구) */
  | "mungnyang"
  /** 11/20 야근 빌딩 오른쪽 「총무팀 문대리」 (사무실 가구) */
  | "office"
  /** 11/19 어디서든 보는 의뢰판 (납품은 마을 의뢰 게시판에서) */
  | "quests"
  /** 11/22 골목 붕어빵 수레 (밤에 가끔 — components/bungeo) */
  | "bungeo"
  /** 11/29 비밀 수레 「밤의 셀렉트숍」 (밤에 가끔 — components/selectShop) */
  | "selectshop"
  /** 12/7 동상 관리인 「포인트 소각 레이스」 창 · 1위 축복 내리기 (lib/statue) */
  | "statue"
  | "bless";

/**
 * 11/16 창 단축키 (데스크톱): 마을·사냥·미니게임·집 어디에서도 쓰지 않는 글자만 골랐다 (B·G·L·N·O·P·U).
 * 11/18 M은 선물함 → 지도 펴기·접기로 (Minimap이 직접 듣는다, 사용자). 선물함은 단축키 없음
 * 같은 키로 다시 누르면 닫는다. L(랭킹)은 창이 아니라 오른쪽 접이식이라 따로 (rankOpen)
 */
const PANEL_KEYS: Readonly<Record<string, Panel>> = {
  KeyG: "fireworks",
  KeyP: "me",
  KeyO: "friends",
  KeyU: "race",
  KeyB: "calendar",
  KeyN: "notices",
};
const RANK_KEY = "KeyL";

/** 키보드(Tab)로 옮겨 온 단추·링크인지. 마우스로 눌러 포커스만 남은 단추는 아니다 (그때는 Enter·Space를 게임에 돌려준다) */
function keyboardFocused(el: Element | null): boolean {
  return (
    el instanceof HTMLElement &&
    el.matches("button, a[href], [role=button]") &&
    el.matches(":focus-visible")
  );
}

/** 다른 담당이 만드는 장소 창 (사냥터·분양 사무소). 컴포넌트가 들어오기 전까지 자리만 */
type Props = {
  options: GameStartOptions;
  ready: boolean;
  /** 접속 종료: App이 게임을 내린다 (실시간 연결은 GameCanvas 정리에서 1000으로 닫힌다) */
  onLeave: () => void;
  /** 로그아웃 뒤: 게임을 내리고 입장 첫 화면으로 */
  onLoggedOut: () => void;
};

export default function GameShell({
  options,
  ready,
  onLeave,
  onLoggedOut,
}: Props) {
  const status = useBridgeValue("net:status");
  // 채널마다 묘지가 따로다. 채널을 아직 모르면 고른 채널, 자동 배정이면 1채널
  const channel =
    status?.channel ??
    (typeof options.channel === "number" ? options.channel : 1);
  // 채널마다 주거 구역도 따로다. 게임이 지금 보여 주는 채널과 같게 (관람·오프라인이면 1채널)
  const houseChannel = graveChannelFor(status, options.channel);
  const graves = useGraves(channel);
  const { me } = useMe();
  // 탈 수 있는 펫을 데리고 다니기 시작하면 R 키 탑승을 알려 준다
  const ridePet =
    me?.equipped.find((e) => isRideablePet(e.itemId))?.itemId ?? null;
  useEffect(() => {
    if (ridePet)
      showToast(
        isTouchUi()
          ? "[타기] 버튼을 누르면 펫에 타요. 다시 누르면 내려요."
          : "R을 누르면 펫에 타요. 다시 누르면 내려요.",
        7_000,
      );
  }, [ridePet]);
  // 12/7 요리 재료 알림: 게임 화면이 뜬 동안 가방을 지켜본다 (재료가 바뀔 때만 계산 — components/cook/cookAlertStore)
  useEffect(() => cookAlertStore.start(), []);
  const myGraves = useMyGraves(me?.graves ?? [], graves);
  const [openGraveId, setOpenGraveId] = useState<string | null>(null);
  const [bury, setBury] = useState<BuryMode | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  /** 12/1 가방을 열 때 처음 볼 칸 (요리 창 [요리 칸 보기] → bag:open { tab: "cook" }). 12/5 [꾸미기]의 부위 칩도 (1위 알림 → 레이스 오라) */
  const [bagTab, setBagTab] = useState<"cook" | "wear" | undefined>(undefined);
  const [bagSlot, setBagSlot] = useState<CosmeticSlot | undefined>(undefined);
  useBridgeEvent("bag:open", ({ tab, slot }) => {
    setBagTab(tab);
    setBagSlot(slot);
    setPanel("bag");
  });
  // 가방이 닫히면 다음엔 처음 칸으로 (렌더 중에 맞춘다 — React 「이전 값으로 state 맞추기」)
  const [bagSeen, setBagSeen] = useState(panel);
  if (bagSeen !== panel) {
    setBagSeen(panel);
    if (panel !== "bag" && bagTab) setBagTab(undefined);
    if (panel !== "bag" && bagSlot) setBagSlot(undefined);
  }
  /** 오른쪽 접이식 랭킹 (L 키로도 열고 닫는다) */
  const [rankOpen, setRankOpen] = useState(false);
  /** 표현 창(T: 말풍선·이모티콘·벤치 상태)과 즐겨찾기 원형 목록(Y). 집·마을 HUD(panel "housing") 위에서도 열리게 panel과 따로 둔다 */
  const [sayOpen, setSayOpen] = useState(false);
  const [radial, setRadial] = useState(false);
  /** 말풍선 채팅 입력: 데스크톱 Enter 막대 · 터치 [채팅] 버튼 한 줄 입력칸 */
  const [chatOpen, setChatOpen] = useState(false);
  /** 주거 구역의 집 문·빈 필지에서 하우징 창을 열었으면 그 집/번지 */
  const [housingIntent, setHousingIntent] = useState<HousingIntent>(null);
  /** 11/23 붕어빵 수레에 말을 건 맵·자리 (구매 때 서버로) */
  const [bungeoAt, setBungeoAt] = useState<{
    map: MapId;
    x: number;
    y: number;
  } | null>(null);
  /** 11/29 셀렉트숍 주인에게 말을 건 맵·자리 (구매 때 서버로) */
  const [selectAt, setSelectAt] = useState<{
    map: MapId;
    x: number;
    y: number;
  } | null>(null);
  const coarse = useMediaQuery("(pointer: coarse)");
  // 12/6 폰 [달리기](켜고 끄기)를 켠 채 PC 화면으로 바뀌면 단추가 사라져 늘 달렸다 — 끄고 PC는 Shift 누르고 있기로 (MobileControls는 다시 꺼진 채로 뜬다)
  useEffect(() => {
    if (!coarse) bridge.emit("input:runToggle", { on: false });
  }, [coarse]);
  // 11/22 큰 데스크톱 화면(27인치 등): HTML HUD·창 전체를 화면 크기만큼 키운다 (html[data-uiz] + zoom — lib/uiScale, 터치는 그대로)
  useUiScale(coarse);
  // 12/11 위 가운데 카드(낚음·채집 결과·관람차·요트 초대·외치기)는 위쪽 줄 맨 아래(--top-clear)부터 (components/overlay/screenLanes)
  useTopClear(ready);
  // 11/19 폰 새 이웃(가입 이틀 안·첫 걸음 선물 전): 위쪽을 단순하게 — 긴급 의뢰·고정 공지 칩을 숨긴다 (RetainHud isNewbie).
  // 접속 보너스 창은 받을 보너스가 있을 때만 뜨므로 그대로 둔다
  const newbie = useNewbie();
  const quietTop = coarse && newbie;
  // 11/22 터치: 왼쪽 위 칩(긴급·자동 낚시·소식·개발자 노트·첫 걸음)을 한 묶음 상자로 (TopLeftCluster). 데스크톱은 제자리 그대로
  const topLeft = useTopLeftSlots(coarse);
  // 데스크톱인데 창이 좁으면 윗줄에 채널 표시 자리가 없다 → 아래 안내 줄로
  const narrow = useMediaQuery("(max-width: 700px)");
  // 11/18 데스크톱: 확성기·고정 공지 창과 채팅창 폭을 아래 바로 가기 줄의 [집] 단추 오른쪽 끝에 맞춘다 (--dock-w, 문서 루트. [공지] 끝은 너무 넓었다)
  const dockRef = useRef<HTMLElement>(null);
  const houseBtnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const nav = dockRef.current;
    const btn = houseBtnRef.current;
    const root = document.documentElement;
    if (!nav || !btn) return;
    const fit = () => {
      // 11/22 큰 화면 HUD 배율(zoom) 안의 CSS px로 (lib/uiScale)
      const w = Math.round(
        toUi(
          btn.getBoundingClientRect().right - nav.getBoundingClientRect().left,
        ),
      );
      if (w > 200) root.style.setProperty("--dock-w", `${w}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(nav);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
      root.style.removeProperty("--dock-w");
    };
  }, [ready, coarse]);
  const scene = useBridgeValue("scene:changed")?.scene;
  const inShop = scene === "shop";
  // 집·사냥터·미니게임 안에서는 그 화면이 자기 HUD를 그린다. 월드 HUD는 숨기기만 한다(BGM 플레이어는 계속 살아 있게)
  const away = scene === "house" || scene === "hunt" || scene === "minigame";
  // 11/15 마을 ↔ 캠핑장 버스 창밖 연출 동안은 HUD를 숨긴다 (몇 초)
  const riding = useBridgeValue("bus:state")?.riding === true;
  // 11/16 오리배·조각배·범퍼카·관람차 같은 탈것에 타 있으면 [사냥]을 흐리게 (누르면 안내만 — lib/rideGate). 의자·벤치는 저절로 일어나 간다
  const huntBlocked = useRideBlocked("사냥터에 갈");
  /** 메뉴 타일 설명 자리용 짧은 문구 (타일 이름이 이미 「사냥터」) */
  const rideOff = useRideBlocked();
  // 11/16 [사냥] → 사냥터 입구까지 걸어가는 중 (lib/huntWalk). 다시 누르거나 방향키·조이스틱으로 멈춘다
  // 11/19 외치기 창 [상점에서 사기] → 잡화점까지 걷기도 같은 알림 (kind "shop")
  const portalWalk = useBridgeValue("portal:walk");
  const huntWalking =
    portalWalk?.kind === "hunt" && walkingAfter(portalWalk.status);
  const shopWalking =
    portalWalk?.kind === "shop" && walkingAfter(portalWalk.status);
  // 11/20 집 없는 손님 거절 창 [분양 사무소로 가기] (components/noHouse)
  const housingWalking =
    portalWalk?.kind === "housing" && walkingAfter(portalWalk.status);
  // 12/11 아래 가운데 걸어가기 안내가 떠 있는 동안 (좁은 PC에서 펼친 이야기·첫 걸음 목록과 겹치면 목록을 접는다 — RetainHud)
  useLaneItem(!!(huntWalking || shopWalking || housingWalking));
  const mapNow = useBridgeValue("map:changed")?.map ?? "village";
  useBridgeEvent("portal:walk", ({ kind, status }) => {
    if (status === "unreachable")
      showToast(
        kind === "shop"
          ? SHOP_NO_PATH_TOAST
          : kind === "housing"
            ? HOUSING_NO_PATH_TOAST
            : HUNT_NO_PATH_TOAST,
      );
    // 잡화점에 못 가고 멈췄으면 골라 둔 상점 탭(확성기)을 지운다 (나중에 주인장에게 말을 걸 때 엉뚱한 탭으로 열리지 않게)
    if (kind === "shop" && (status === "cancelled" || status === "unreachable"))
      takeShopTab();
  });
  // 11/16 버스에 오르면 열려 있던 한 줄 채팅 입력칸도 닫는다 (내린 뒤 저절로 다시 뜨지 않게)
  useBridgeEvent("bus:state", (st) => {
    if (st.riding) setChatOpen(false);
  });
  /** 내 집 꾸미기 중 (터치 조작 줄 대신 꾸미기 도구 줄). house:state는 마지막 값을 기억하지 않아 받을 때마다 적어 둔다 */
  const [editingHouse, setEditingHouse] = useState(false);
  useBridgeEvent("house:state", (st) => setEditingHouse(st.editing));
  const houseEditing = editingHouse && scene === "house";
  // 게임이 준비되기 전(접속 중)에 온 토스트도 놓치지 않게 오버레이보다 먼저 구독한다
  const toasts = useToasts();

  useGameKeyboardGuard();
  useKeyHints(ready && !coarse);
  const { unread: unreadNotice } = useNotices();
  useAccountOnEnter(ready, options.name, options.color, options.body);
  // 11/29 긴급 의뢰 축제(폭죽·금빛 모닥불)는 막대가 숨은 화면(폰 새 이웃 quietTop)에서도 — 상태 받기는 여기서 늘 (urgentStore는 몇 군데서 불러도 한 번만 묻는다)
  useEffect(() => (ready ? urgentStore.use() : undefined), [ready]);
  // 12/7 지난번 판 도중 창이 닫혔으면(새로고침·뒤로 가기·다른 사이트) 남은 결과를 마저 보내고 「지난 잠수는 창이 닫혀 구조선으로…」 한 줄 (game/runLeave)
  useEffect(() => {
    if (ready) void resumeLeftRun().then((note) => note && showToast(note, 9_000));
  }, [ready]);
  usePresencePoints(ready);
  const { calendarReady, giftCount } = useSocial(ready);
  /** 가방 [칭호]에서 아직 안 본 새 칭호 (가방 단추·메뉴 점) */
  const titleNew = useTitleNews().length > 0;
  const { friendIncoming } = useFriendPresence(ready);
  // 운영자 계정은 친구를 맺을 수 없다 → 친구 버튼·메뉴를 숨긴다 (서버도 막는다)
  const iAmStaff = useBridgeValue("me:staff")?.on === true;
  // 채널 이동 창의 "마지막에 있던 채널" 표시용
  const onlineChannel = status?.mode === "online" ? status.channel : null;
  useEffect(() => {
    if (onlineChannel) rememberChannel(onlineChannel);
  }, [onlineChannel]);
  useBridgeEvent("portal:open", ({ kind, houseId, lot, zone, camp, at }) => {
    if (kind === "bungeo") setBungeoAt(at ?? null);
    if (kind === "selectshop") setSelectAt(at ?? null);
    setHousingIntent(
      kind === "housing" && (houseId || lot || zone)
        ? { houseId, lot, zone, ...(camp ? { camp } : {}) }
        : null,
    );
    setPanel(kind);
    // 집으로 바로 들어갈 때(친구 창 [집 놀러 가기]·[친구한테 가기]·집 문): 떠 있던 다른 창·목록은 닫는다
    if (kind === "housing" && houseId) {
      setOpenGraveId(null);
      setSayOpen(false);
      setRadial(false);
      setChatOpen(false);
    }
  });
  useBridgeEvent("grave:open", ({ graveId }) => setOpenGraveId(graveId));
  useBridgeEvent("shop:open", () => setPanel("shop"));
  // 내 묘비로 걸어가다 길이 막혔을 때 (41번)
  useBridgeEvent("grave:walk", ({ status }) => {
    if (status === "unreachable")
      showToast("길을 찾지 못했어요. 조금 움직인 뒤 다시 눌러 주세요.");
  });
  // 불멍(모닥불) 중에는 HUD를 은은하게
  // 불멍·놀이기구 하늘 시점(관람차·열기구)에서는 HUD를 은은하게 줄인다
  const viewMode = useBridgeValue("view:mode")?.mode;
  // 11/16 바닷가 바다 보기 장면도 같이
  const campfire =
    viewMode === "campfire" ||
    viewMode === "sky" ||
    viewMode === "sea" ||
    viewMode === "falls";
  // 첫 방문 안내: 계정이 아직 안 봤으면 저절로, 안내(ⓘ)에서 다시 보기
  // 11/18 첫 걸음 ① 꾸미기 열어 보기: 가방·상점 창을 열면
  useLookStep(panel === "bag" || panel === "shop");
  const [tutorialOn, setTutorialOn] = useState<boolean | null>(null);
  // 12/2 프롤로그: 새 계정은 첫 방문 안내 전에 한 번 (계정 prologueSeen), 도감 [이야기]에서 다시 보기
  const [proReplay, setProReplay] = useState(false);
  const [proDone, setProDone] = useState(false);
  const proFirst = ready && !away && !proDone && shouldPlayPrologue(me);
  const showPrologue = proFirst || (ready && proReplay);
  useBridgeEvent("prologue:play", () => {
    setPanel(null);
    setProReplay(true);
  });
  // 12/2 이야기 1장 다시 읽기 (도감 [이야기]) — 창을 닫고 대화 창만
  useBridgeEvent("story:replay", () => setPanel(null));
  // 12/4 이야기 2·3·4장 장면(영상) 동안은 프롤로그처럼 화면 위 UI를 숨긴다 (장면 겹은 data-prologue-keep)
  const storyCine = useBridgeValue("story:cine")?.on === true;
  const showTutorial =
    ready &&
    !away &&
    !showPrologue &&
    (tutorialOn ?? (me ? !me.tutorialDone : false));
  // 11/26 장면이 먼저 거는 인사(캠핑장 처음 도착)는 첫 방문 안내가 닫힌 뒤로 (game/camp/CampScene)
  useEffect(() => {
    bridge.emit("tutorial:on", { on: showTutorial });
  }, [showTutorial]);
  // 12/10 QA: 처음 화면 안내(프롤로그·첫 방문 안내·이야기 대화·장면)가 떠 있는 동안 → 첫 접속 맵 이름 카드가 그 뒤에 뜬다 (game/fx/MapCard)
  const [storyBusy, setStoryBusy] = useState(false);
  const introOn = showPrologue || showTutorial || storyCine || storyBusy;
  useEffect(() => {
    bridge.emit("intro:on", { on: introOn });
  }, [introOn]);

  // 즐겨찾기 원형 목록은 내 캐릭터가 보이는 월드·마을·집에서만 (상점·사냥터·미니게임 제외)
  const canRadial = !scene || scene === "world" || scene === "house";
  // 11/17 사냥터(야근 빌딩 포함)에서도 채널 채팅: 채팅창·Enter. 말은 월드 채널로 [사냥터] 줄
  // 11/17 손가락 기기(coarse)는 사냥 중 채팅을 아예 끈다: 기록 상자가 스킬 칸·상단 HUD와 겹쳤다. 기록·입력 줄 모두 숨고, 나오면 원래대로
  const huntChat = ready && scene === "hunt" && !coarse;
  const chatHere = canRadial || huntChat;
  // 사냥이 끝나면 열려 있던 터치 한 줄 입력칸은 닫는다 (마을로 돌아와 저절로 떠 있지 않게)
  useBridgeEvent("scene:changed", ({ scene: next }) => {
    if (scene === "hunt" && next !== "hunt") setChatOpen(false);
  });
  /** 터치 메뉴·마을/집 버튼에서 원형 목록 열기 */
  const openRadial = () => {
    if (!canRadial) return;
    setPanel((p) => (p === "housing" ? p : null));
    setSayOpen(false);
    setRadial(true);
  };
  // 11/16 캐릭터 메뉴 [귓속말]: 입력칸이 "/w 닉네임 "을 받는다 (ChatInput). 데스크톱은 채팅창 입력칸에 포커스, 터치는 한 줄 입력칸을 연다
  // (iOS는 탭 처리 안에서 포커스해야 키보드를 띄운다 → flushSync로 바로 그린다)
  useBridgeEvent("chat:prefill", () => {
    if (!canRadial || bridge.last("bus:state")?.riding) return;
    setRadial(false);
    if (coarse || !focusChatLog()) flushSync(() => setChatOpen(true));
  });

  // 데스크톱 T 키: 표현 창, Y 키: 즐겨찾기 원형 목록, I 키: 가방 (입력칸·열린 창이 없을 때만)
  // 마을·집 안(panel "housing" — 위쪽 HUD만 떠 있다)에서도 T·U는 된다
  const quiet =
    panel === null && openGraveId === null && bury === null && !sayOpen;
  const roomQuiet =
    panel === "housing" &&
    scene === "house" &&
    openGraveId === null &&
    bury === null &&
    !sayOpen;
  /** 사냥·심해·미니게임 판이 떠 있다 (RpgHostScene scene:changed) */
  const inRun = scene === "hunt" || scene === "minigame";
  useEffect(() => {
    if (!ready || (!quiet && !roomQuiet)) return;
    const onKey = (e: KeyboardEvent) => {
      const enter = e.code === "Enter" || e.code === "NumpadEnter";
      const panelKey = e.code in PANEL_KEYS || e.code === RANK_KEY;
      if (
        (e.code !== "KeyT" &&
          e.code !== "KeyI" &&
          e.code !== "KeyY" &&
          !enter &&
          !panelKey) ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.isComposing
      )
        return;
      if (roomQuiet && (e.code === "KeyI" || panelKey)) return;
      // 12/6 사냥·심해·미니게임 판 안에서는 G(폭죽)를 받지 않는다 — 심해 잠수 G [올라가기]가 운영자 폭죽 창까지 열었다. 다른 창 단축키는 예전 그대로
      if (inRun && e.code === "KeyG") return;
      const el = document.activeElement;
      if (
        el instanceof HTMLElement &&
        el.matches("input, textarea, select, [contenteditable]")
      )
        return;
      // 하우징 안의 방명록·분양 사무소 같은 창이 떠 있으면 그 창 몫
      if (document.querySelector("dialog[open]")) return;
      // Enter: 말풍선 채팅 입력칸 (버튼에 포커스가 있으면 그 버튼 몫, 낚시처럼 게임 키를 막은 창이 있으면 그 창 몫)
      if (enter) {
        // 11/16 버스 안(창밖 연출)에서는 채팅창을 숨긴다 — 이때 Enter가 터치용 한 줄 입력칸(화면 폭 전체)을 열었다
        // 11/18 마우스로 눌러 포커스만 남은 단추(:focus-visible 아님)는 Enter를 가져가지 않는다 — 방금 누른 기능이 또 동작했다
        if (
          !canRadial ||
          chatOpen ||
          bridge.last("bus:state")?.riding ||
          bridge.last("ui:blockKeys")?.blocked ||
          keyboardFocused(el)
        )
          return;
        e.preventDefault();
        setRadial(false);
        // 데스크톱은 왼쪽 아래 채팅창 입력칸으로, 터치(키보드 달린 태블릿 등)는 한 줄 입력칸
        if (coarse || !focusChatLog()) setChatOpen(true);
        return;
      }
      if (e.code === "KeyY") {
        if (!canRadial) return;
        e.preventDefault();
        setRadial(true);
        return;
      }
      // 운영자 계정은 출석 달력 버튼이 없다 → 단축키도 없다 (11/20 친구 창은 운영자에게 「접속 중인 사람」 순간이동으로 연다)
      const target = PANEL_KEYS[e.code];
      if (target === "calendar" && iAmStaff) return;
      // 12/5 운영자 「일반 유저는 G키 막고 폭죽 단추로만 쏘게」 → G 폭죽 창은 운영자만 (손님은 보상 폭죽을 바로 가기 폭죽 단추로)
      if (target === "fireworks" && !iAmStaff) return;
      // 12/13 운영자가 어업지도단속선 키 앞이면 G = 조명탄 (폭죽 창 대신)
      if (target === "fireworks" && bridge.last("yacht:state")?.patrol?.on) {
        e.preventDefault();
        bridge.emit("yacht:flare");
        return;
      }
      e.preventDefault();
      setRadial(false);
      if (e.code === RANK_KEY) setRankOpen((v) => !v);
      // 11/20 N: 개발자 노트 사이트를 새 탭으로 (게임 안 공지 창은 더 열지 않는다)
      else if (target === "notices") openDevNotes();
      else if (target) setPanel(target);
      else if (e.code === "KeyI") setPanel("bag");
      else setSayOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, quiet, roomQuiet, canRadial, chatOpen, coarse, iAmStaff, inRun]);

  // 11/18 PC: 화면 위 단추(채팅 [배경]·[−][+]·위쪽 줄·바로 가기 등)를 마우스로 누르면 누른 뒤 포커스를 놓는다.
  // 남아 있으면 Enter(채팅)·Space(점프)가 그 단추를 또 눌렀다. 창(dialog) 안 단추는 그대로 (창 안 키보드 이동)
  useEffect(() => {
    if (!ready) return;
    const onClick = (e: MouseEvent) => {
      if (e.detail === 0) return; // 키보드로 누른 클릭
      const b = (e.target as Element | null)?.closest?.(
        "button, a[href], [role=button]",
      );
      if (!(b instanceof HTMLElement) || b.closest("dialog, [role=dialog]"))
        return;
      requestAnimationFrame(() => {
        if (document.activeElement === b) b.blur();
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [ready]);

  // 11/17 사냥 중 Enter: 채팅창 입력칸 (사냥 창이 게임 키를 막아 두므로 위 처리와 따로). 입력칸에 쓰는 동안 사냥 키는 RpgScene이 거른다
  useEffect(() => {
    if (!huntChat) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.code !== "Enter" && e.code !== "NumpadEnter") ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.isComposing
      )
        return;
      const el = document.activeElement;
      if (
        el instanceof HTMLElement &&
        el.matches("input, textarea, select, [contenteditable]")
      )
        return;
      if (keyboardFocused(el)) return;
      // 멈춤 창·안내서 같은 창이 떠 있으면 그 창 몫
      if (chatOpen || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      if (coarse || !focusChatLog()) setChatOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [huntChat, chatOpen, coarse]);

  // 11/15: 단축키로 연 창은 같은 단축키로 닫는다 (I = 가방, T = 표현 창, 11/16 PANEL_KEYS 창들. Y 원형 목록은 ExprRadial이 직접 닫는다)
  const keyPanel =
    panel === "bag"
      ? "KeyI"
      : (Object.keys(PANEL_KEYS).find((k) => PANEL_KEYS[k] === panel) ?? null);
  useEffect(() => {
    if (!keyPanel && !sayOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.code !== keyPanel && e.code !== "KeyT") ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.isComposing
      )
        return;
      const el = document.activeElement;
      if (
        el instanceof HTMLElement &&
        el.matches("input, textarea, select, [contenteditable]")
      )
        return;
      // 창 위에 다른 창(염색·확인 등)이 겹쳐 있으면 그 창 몫
      if (document.querySelectorAll("dialog[open]").length > 1) return;
      if (e.code === keyPanel) {
        e.preventDefault();
        setPanel(null);
      } else if (e.code === "KeyT" && sayOpen) {
        e.preventDefault();
        setSayOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keyPanel, sayOpen]);

  // 게임이 맵에 내 묘비를 표시한다 (sticky)
  const myGraveIds = me?.graves;
  useEffect(() => {
    if (myGraveIds) bridge.emit("graves:mine", { ids: myGraveIds });
  }, [myGraveIds]);

  // 11/16 r19 바라보는 장면(바다 보기·등대·동전 망원경·캠핑장 전망대 망원경) 동안 게임 단축키를 한곳에서 막아요 (채팅·V·Esc·움직이는 키만)
  useEffect(() => installViewKeyGuard(), []);
  const viewing = useBridgeValue("view:busy")?.on === true;

  // 11/19 촬영 모드 (K · 오른쪽 위 카메라 단추 · 터치는 메뉴 · 윈도우 PrintScreen). 서버에는 아무것도 안 보낸다 (components/photo, game/photo)
  const [photo, setPhoto] = useState(false);
  const photoGate: PhotoGate = {
    ready,
    scene,
    riding,
    viewing,
    covered: false,
    houseEditing,
  };
  const canPhoto = photoAllowed(photoGate);
  const photoQuiet = (quiet || roomQuiet) && !radial && !chatOpen;
  const photoGateRef = useRef(photoGate);
  const photoQuietRef = useRef(photoQuiet);
  useEffect(() => {
    photoGateRef.current = photoGate;
    photoQuietRef.current = photoQuiet;
  });
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const editable =
        el instanceof HTMLElement &&
        el.matches("input, textarea, select, [contenteditable]");
      const covered =
        !photoQuietRef.current ||
        !!document.querySelector("dialog[open]") ||
        bridge.last("ui:blockKeys")?.blocked === true;
      const act = photoKeyAction(e, editable, false, {
        ...photoGateRef.current,
        covered,
      });
      if (act !== "open") return;
      e.preventDefault();
      setPhoto(true);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
    };
  }, [ready]);
  // 11/26 Esc → 설정 창: 열린 창·입력칸·큰 지도·길 안내·표현 목록·채팅 줄·촬영·버스·바라보는 장면·집 꾸미기가 없을 때만 (components/overlay/settingsEsc).
  // 누른 순간의 상태를 맨 앞(capture)에서 보고, 다른 Esc 처리가 이 키를 썼으면(preventDefault) 열지 않는다
  // 집 안에서도 열린다 — 집 HUD(panel "housing")는 그대로 두고 설정 창만 위에 (settingsOpen은 panel과 따로)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsQuiet =
    (quiet || roomQuiet) &&
    !settingsOpen &&
    canRadial &&
    !radial &&
    !chatOpen &&
    !photo &&
    !houseEditing &&
    !riding &&
    !viewing;
  const settingsQuietRef = useRef(settingsQuiet);
  useEffect(() => {
    settingsQuietRef.current = settingsQuiet;
  });
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const el = document.activeElement;
      const ok = escOpensSettings({
        plainEsc:
          !e.repeat &&
          !e.metaKey &&
          !e.ctrlKey &&
          !e.altKey &&
          !e.shiftKey &&
          !e.isComposing,
        shellQuiet: settingsQuietRef.current,
        editable:
          el instanceof HTMLElement &&
          (el.isContentEditable || el.matches("input, textarea, select")),
        dialogOpen: !!document.querySelector("dialog[open]"),
        expanded: !!document.querySelector('[aria-expanded="true"]'),
        bigMap: !!document.querySelector("[data-bigmap]"),
        keysBlocked: bridge.last("ui:blockKeys")?.blocked === true,
        guiding: !!bridge.last("route:guide")?.target,
      });
      if (!ok) return;
      setTimeout(() => {
        if (
          e.defaultPrevented ||
          !settingsQuietRef.current ||
          document.querySelector("dialog[open]")
        )
          return;
        setSettingsOpen(true);
      }, 0);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKey, { capture: true });
  }, [ready]);
  // 장면·맵이 바뀌거나 버스를 타면 촬영 모드를 끝낸다 (카메라·필터는 게임이 되돌린다)
  useBridgeEvent(
    "scene:changed",
    ({ scene: next }) => next !== scene && setPhoto(false),
  );
  useBridgeEvent("map:changed", () => setPhoto(false));
  useBridgeEvent("bus:state", (st) => st.riding && setPhoto(false));
  function openPhoto() {
    if (!canPhoto) return;
    setRadial(false);
    setSayOpen(false);
    setChatOpen(false);
    setPhoto(true);
  }

  // 12/01 소리 섞기(환경음·효과음 볼륨)를 게임에 처음 알린다 — 예전엔 위쪽 줄 음악 단추(BgmPlayer)가 했는데 폰은 그 단추를 설정 창 안으로 옮겼다
  useEffect(() => {
    if (!bridge.last("audio:mix"))
      bridge.emit("audio:mix", soundMix.getSnapshot());
  }, []);

  // ?debug=1 QA용: 콘솔·자동화 스크립트에서 브리지 이벤트를 흉내 낼 수 있게
  useEffect(() => {
    if (!options.debug) return;
    const w = window as unknown as { __tombBridge?: typeof bridge };
    w.__tombBridge = bridge;
    return () => {
      delete w.__tombBridge;
    };
  }, [options.debug]);

  /** 내 캐릭터가 그 묘비 앞까지 걸어간다 (41번: 순간이동 없음, 방향키·클릭·점프로 멈춘다) */
  function goToGrave(graveId: string) {
    bridge.emit("grave:focus", { graveId, walk: true });
    setPanel(null);
  }

  /** 랭킹(헌화) 클릭: 카메라만 그 묘비로 + 상세 */
  function lookAtGrave(graveId: string) {
    bridge.emit("grave:focus", { graveId, walk: false });
    setPanel(null);
    setOpenGraveId(graveId);
  }

  /** 다른 채널 묘비: 그 채널로 옮기고(입구에서 시작), 그 채널 목록이 깔리면 묘비 앞까지 걸어간다 */
  function goToMyGrave({ grave, here }: MyGraveEntry) {
    if (here) return goToGrave(grave.id);
    setPanel(null);
    const { cache } = graves;
    const stop = () => {
      off();
      offRefused();
      clearTimeout(giveUp);
    };
    const off = cache.subscribe(() => {
      const snap = cache.getSnapshot();
      if (snap.channel !== grave.channel || !snap.byId.has(grave.id)) return;
      stop();
      bridge.emit("grave:focus", { graveId: grave.id, walk: true });
    });
    // 채널을 못 옮기면 기다리지 않는다: 꽉 찬 채널이면 게임이 옮기지 않고 안내한다 (channel:refused), 그 밖엔 20초
    const offRefused = bridge.on(
      "channel:refused",
      ({ channel }) => channel === grave.channel && stop(),
    );
    const giveUp = setTimeout(stop, 20_000);
    bridge.emit("channel:switch", { channel: grave.channel });
  }

  /**
   * 내 집: 다른 채널에 있으면 그 채널로 옮긴 뒤 집 안으로 바로 들어간다 (마을 집·포구 오두막 모두).
   * 11/24 예전엔 마을 집이면 주거 구역의 그 번지를 비추기만 했다. 바로 들어간 집에서 나오면 문 앞이 아니라 들어가기 전 자리로 (stay)
   */
  function goToMyHouse(house: PublicHouse) {
    setPanel(null);
    hopChannel(
      house.ch,
      houseChannel,
      () => {
        setHousingIntent({ houseId: house.id, stay: true });
        setPanel("housing");
      },
      // 꽉 찬 채널이면 게임이 옮기지 않고 이미 안내했다
      (full) =>
        !full &&
        showToast(`${house.ch}채널로 옮기지 못했어요. 잠시 뒤 다시 해 주세요.`),
      { fullMsg: houseChannelFullMsg(house.ch) },
    );
  }

  /**
   * 분양 사무소 창 (들어갈 집 없이). 11/24 [집]이 마지막에 들어간 집으로 들어가던 문제: 집 문에서 남은 housingIntent(houseId)를
   * 지우지 않고 setPanel("housing")만 해서 HousingOffice가 그 집으로 바로 들어갔다. 사무소를 열 때는 늘 비운다
   */
  function openOffice() {
    // 11/24 운영자: 지금 있는 맵의 사무소 — 바닷가면 포구 부동산(오두막), 그 밖엔 마을 분양 사무소.
    // 11/26 캠핑장은 종류마다 분양 NPC가 따로다(언젠가 씨 카라반·소슬댁 펜션·순이 할머니 촌캉스): 캠핑장 집이 있으면 그 종류 NPC의 창,
    // 없으면 마을 분양 사무소를 열지 않고 누구에게 가면 되는지만 알린다
    if (mapNow === "camp") {
      setPanel(null);
      housingApi
        .mine("camp")
        .then((r) =>
          r.house
            ? openCampOffice(campOf(r.house).kind)
            : showToast(CAMP_SALE_GUIDE),
        )
        .catch(() => showToast(CAMP_SALE_GUIDE));
      return;
    }
    setHousingIntent(mapNow === "sea" ? { zone: "sea" } : null);
    setPanel("housing");
  }

  /** 11/26 캠핑장 분양 창 (그 종류를 파는 NPC의 창 — [집] 창의 [○○ 분양]: 내 캠핑장 집 종류) */
  function openCampOffice(kind: CampHomeKind) {
    setHousingIntent({ zone: "camp", camp: kind });
    setPanel("housing");
  }

  /** 내 묘비가 하나뿐이면 바로 그 앞으로, 아니면 목록 */
  function openMyGraves() {
    const { entries, pending } = myGraves;
    if (entries.length === 1 && pending === 0) goToMyGrave(entries[0]);
    else setPanel("graves");
  }

  function startBury() {
    setPanel(null);
    setBury({ kind: "create" });
  }

  /** 1인 1묘비 안내의 [내 묘비 가기] */
  function goToActiveGrave(grave: PublicGrave) {
    setBury(null);
    goToMyGrave({ grave, plot: null, here: grave.channel === graves.channel });
  }

  function closePanel() {
    if (panel === "shop") bridge.emit("shop:closed");
    setPanel(null);
  }

  /** 11/17 [혜택 보기] (1위 알림 창): 11/24 내 정보 한 화면 맨 위에 혜택이 있어 내 정보를 그대로 연다 */
  function openPerks() {
    setPanel("me");
  }

  /** 소식의 묘비: 지금 채널에 있으면 바로, 아니면 상세로 채널을 알아내 옮긴다 */
  function goToGraveById(graveId: string) {
    if (graves.byId.has(graveId)) return goToGrave(graveId);
    setPanel(null);
    api
      .graveDetail(graveId)
      .then(({ grave }) =>
        goToMyGrave({
          grave,
          plot: null,
          here: grave.channel === graves.channel,
        }),
      )
      .catch(() =>
        showToast("그 묘비를 찾지 못했어요. 성불했거나 이장되었을 수 있어요."),
      );
  }

  /**
   * 11/16 [사냥]: 내 캐릭터가 마을의 사냥터 입구까지 걸어가서 입구 창을 연다 (입구 앞에서 E를 누른 것과 같다).
   * 걷는 중이면 멈춘다. 캠핑장·바닷가·탈것이면 안내만 (lib/huntWalk), 의자·벤치에 앉아 있으면 일어나서 간다 (lib/rideGate)
   */
  function pressHunt() {
    const act = huntPress({
      map: mapNow,
      walking: huntWalking,
      rideWhy: huntBlocked,
    });
    if (act.do === "cancel") bridge.emit("portal:walkTo", { kind: null });
    else if (act.do === "toast") {
      // 11/22 탈것 때문에 막혔으면 가운데 알림 (펫이면 [내리고 가기]). 캠핑장·바닷가 안내는 그대로 토스트
      if (huntBlocked && act.message === huntBlocked)
        rideGateAlert("사냥터에 들어갈", {
          label: "내리고 가기",
          run: walkHunt,
        });
      else showToast(act.message);
    } else if (
      !rideGateAlert("사냥터에 들어갈", { label: "내리고 가기", run: walkHunt })
    )
      walkHunt();
  }

  /** 사냥터 입구까지 걷기 (막혔으면 위 알림이 대신 뜬다) */
  function walkHunt() {
    bridge.emit("portal:walkTo", { kind: "hunt" });
  }

  /** 터치 메뉴 시트에서 고른 것 열기 */
  function pickFromMenu(target: MenuTarget) {
    if (target === "hunt") {
      setPanel(null);
      pressHunt();
    } else if (target === "bury") startBury();
    else if (target === "graves") openMyGraves();
    else if (target === "dex") {
      setPanel(null);
      bridge.emit("forage:dex", {});
    } else if (target === "say") {
      setPanel(null);
      setSayOpen(true);
    } else if (target === "favs") {
      setPanel(null);
      openRadial();
    } else if (target === "photo") {
      setPanel(null);
      openPhoto();
    } else if (target === "housing") setPanel("myhouse");
    else if (target === "settings") {
      setPanel(null);
      setSettingsOpen(true);
    } else if (target === "notices") {
      // 11/20 개발자 노트 사이트를 새 탭으로
      setPanel(null);
      openDevNotes();
    } else setPanel(target);
  }

  const disconnected =
    status?.mode === "replaced" || status?.mode === "offline";
  // 11/16 가방 버튼: 물건 개수를 모두 더한 숫자 대신 새로 생긴 물건이 있을 때만 점
  const bagNew = useBagNew(me?.accountId, me?.inventory, panel === "bag");
  const fireworkCount = me
    ? fireworkEntries(me).reduce((n, e) => n + e.count, 0)
    : 0;

  return (
    <div
      className={styles.shell}
      data-photo={photo ? "" : undefined}
      data-prologue={showPrologue || storyCine ? "" : undefined}
    >
      <TopLeftProvider value={topLeft.value}>
        <GameCanvas {...options} />
        {/* 12/2 이야기 대화 창 (12/3 2·3·4장 — 마을·바닷가·캠핑장): 프롤로그·첫 방문 안내·상점·버스 창밖 연출 밖일 때 */}
        <StoryTalk
          onBusy={setStoryBusy}
          active={
            ready &&
            !away &&
            !inShop &&
            !showPrologue &&
            !showTutorial &&
            !riding
          }
        />
        {showPrologue && (
          <Prologue
            replay={!proFirst}
            onDone={() => {
              setProDone(true);
              setProReplay(false);
            }}
          />
        )}
        {photo && <PhotoMode touch={coarse} onExit={() => setPhoto(false)} />}
        {ready && disconnected && (
          <div className={styles.dim} aria-hidden="true" />
        )}
        {ready && <UpdateNotice />}
        {/* 47번 다른 사람 캐릭터 메뉴(신고하기)·신고 창 */}
        {ready && <ReportLayer />}
        {/* 11/22 머리 위 새싹 말풍선 「마을에 온 지 얼마 안 된 이웃이에요」 */}
        {ready && <SproutTip />}
        {/* 친구 안내 띠 (접속·퇴장·친구 옆으로): 화면 가운데, 집·사냥터 안에서도 보이게 월드 HUD 밖에 */}
        {ready && <FriendNotice />}
        {/* 11/26 운영자 외치기: 확성기 모양 가운데 알림 (집·사냥터 안에서도 보이게 월드 HUD 밖에) */}
        {ready && <OpShoutSpot />}
        {/* 11/15 캠핑장: NPC 대화 창·배경음 (캠핑장에 있을 때만 일한다) */}
        {ready && <CampTalk />}
        {ready && <CampBgm />}
        {ready && <CampBbq />}
        {ready && <CookWindow />}
        {/* 11/27 좌대 매표소 창 · 끝나기 10분 전부터 연장 칸 */}
        {ready && (
          <RaftBooth avatar={{ color: options.color, body: options.body }} />
        )}
        {ready && <RaftRenew />}
        {/* 12/9 달물결 마리나: 사무소 창(marina:office) · 바닷가에서 이 채널 요트 목록 → 장면 (marina:boats) */}
        {ready && <MarinaLayer startChannel={options.channel} />}
        {/* 12/9 요트 초대 알림 (어느 맵에서든 [타기] → 선착장을 거쳐 갑판에) */}
        {ready && <YachtInvite />}
        {/* 12/9 선박용품점 (창구 E) · 갑판 꾸미기 */}
        {ready && <YachtShopLayer />}
        {/* 12/12 하이엔드 코디 부티크 (바닷가·캠핑장 부티크 상인에게 말 걸기 → boutique:open) */}
        {ready && <BoutiqueLayer avatar={{ color: options.color, body: options.body }} />}
        {ready && <SparkShopLayer avatar={{ color: options.color, body: options.body }} />}
        {/* 12/17 맵 전광판 창 (전광판 앞 E) + 게임 전광판에 판 받아 주기 */}
        {ready && <SignboardLayer />}
        {/* 4·32·51번 낚시·채집·판매·도감 (자기 창·HUD를 스스로 연다) */}
        {ready && <ForageLayer />}
        {ready && <ZooLayer />}
        {/* 12/3 눈싸움 배틀존: 게시판·준비 확인·결과 창, 점수판(PC 위 가운데 · 폰 칩 하나), 가운데 띠 */}
        {ready && <ArenaLayer coarse={coarse} />}
        {/* 놀이기구 2: 관람차·열기구 안내 (지나가는 곳·남은 시간) */}
        {ready && <SkyHud />}
        {/* 11/24 시간 미션 게이지: 범퍼카(몬 시간)·불멍 (관람차·열기구는 SkyHud 안) */}
        {ready && <PlayGauges />}
        {/* 11/16 바닷가: 앉아 있을 때 「바다 보기」 (V) */}
        {ready && <SeaViewHud />}
        {ready && (
          <GhostLayer avatar={{ color: options.color, body: options.body }} />
        )}
        {ready && <DeepLayer />}
        {/* 12/5 심해 수족관: 해변 수족관 문어 판매 창 · 집 안 수조 들여다보기 */}
        {ready && <AquaLayer />}
        {/* 11/18 확률 안내 (어느 창의 [확률 보기]에서든 그 위에 겹쳐 뜬다) */}
        {ready && <OddsLayer />}
        {/* 11/17 r2 선착장 길목 과자 자판기 창 */}
        {ready && <SnackVendLayer />}
        {/* 11/15 긴급 의뢰: 시작 알림 · 위쪽 남은 시간·서버 전체 막대 (마을 어디서든) */}
        {ready && !quietTop && <UrgentHud />}
        {/* 11/22 터치 왼쪽 위 칩 묶음 상자 (칩들이 여기로 포털한다). 예전 월드 HUD 안 칩(소식·첫 걸음)은 HUD가 숨거나 흐려질 때 같이 */}
        {ready && coarse && (
          <TopLeftCluster
            setStrip={topLeft.setStrip}
            setPop={topLeft.setPop}
            hide={away || riding || viewing}
            dim={campfire}
          />
        )}

        {ready && (
          <div
            className={cx(
              styles.overlay,
              (away || riding) && styles.away,
              campfire && styles.campfire,
              viewing && styles.viewing,
            )}
          >
            {coarse ? (
              // 터치: 위 가장자리 바(메뉴 · 음악 · ⚙ 설정 · 채널·날씨) + 아래 조이스틱(그 위 확성기)·행동 버튼. 바로 가기 줄은 없고 모두 메뉴 시트에
              <div className={styles.touchBar} data-top-clear="">
                {/* 맨 왼쪽 [메뉴], 그 오른쪽에 노래 버튼·설정 */}
                <div className={styles.touchLeft} data-touch-left="">
                  <button
                    type="button"
                    className={cx(
                      ui.button,
                      ui.top,
                      styles.topButton,
                      styles.menuTop,
                    )}
                    onClick={() => setPanel("menu")}
                  >
                    <PixelIcon name="menu" />
                    {/* 11/26 아주 좁은 폰(380px 이하)은 ⚙ 설정 단추 자리만큼 글자를 숨기고 그림만 (읽는 기기에는 그대로) */}
                    <span className={styles.menuLabel}>메뉴</span>
                    {(calendarReady || giftCount > 0 || friendIncoming > 0) && (
                      <>
                        <span
                          className={cx(
                            styles.dot,
                            styles.redDot,
                            styles.dotSecond,
                          )}
                          aria-hidden="true"
                        />
                        <span className="visually-hidden">
                          {" "}
                          (받을 출석 도장·선물·친구 신청 있음)
                        </span>
                      </>
                    )}
                    {(unreadNotice ||
                      (me?.activityUnread ?? 0) > 0 ||
                      titleNew) && (
                      <>
                        <span className={styles.dot} aria-hidden="true" />
                        <span className="visually-hidden"> (새 알림 있음)</span>
                      </>
                    )}
                  </button>
                  {/* 12/01 [음악]은 설정 창 안으로 (운영자 「상단이 깔끔해야」 — SettingsDialog 「음악」 칸) */}
                  {/* 11/26 설정 ⚙ (터치는 메뉴 시트 칸 대신 위쪽 줄 단추 — 운영자) */}
                  <button
                    type="button"
                    className={cx(ui.button, ui.icon, ui.top, styles.topButton)}
                    onClick={() => setSettingsOpen(true)}
                    aria-label="설정"
                    aria-haspopup="dialog"
                  >
                    <PixelIcon name="gear" />
                  </button>
                  {/* 불멍·놀이기구 중: 폭죽이 있으면 위쪽 줄에서 바로 쏘기 (메뉴 시트를 안 거쳐도) */}
                  {campfire && (
                    <FireworkButton
                      variant="top"
                      onOpen={() => setPanel("fireworks")}
                    />
                  )}
                  {/* 12/01 운영자만: [운영자] 단추 하나 — 공지 쓰기·유령선·다람쥐 초기화를 그 안에 (예전 📌·유령선 단추 둘) */}
                  <StaffMenu
                    channel={channel}
                    className={cx(ui.button, ui.top)}
                  />
                </div>
                <Hud compact onOpenChannels={() => setPanel("channels")} />
                {/* 12/01 좌대·먹거리·요리 효과는 칩 줄 [냄비] 칩 하나로 (오른쪽 세로 게이지를 뺐다) */}
                <PotChip />
                {/* 12/9 요트 갑판 위 칩 [배 이름 n/m] (탄 동안만 — 누르면 초대·내려 주기·내리기) */}
                <YachtChip />
                <KingBlessChip onOpen={() => setPanel("bless")} />
              </div>
            ) : (
              <>
                <div className={styles.topLeft}>
                  {/* 11/19 배경 음악 줄과 확성기 줄을 한 줄로 (언덕 위 옛 묘역을 덜 가리게 — 외침 기록은 왔을 때만 아래에) */}
                  <MegaphoneFeed channel={channel} lead={<BgmPlayer />} />
                  {/* 12/01 데스크톱도 좌대·먹거리·요리 효과를 [냄비] 칩 하나로 (누르면 아래로 펼침 — 요리 버프가 PC 월드에 안 보이던 것) */}
                  <div className={styles.potPc}>
                    <PotChip />
                    <YachtChip />
                  </div>
                  {!(
                    away ||
                    inShop ||
                    riding ||
                    campfire ||
                    viewing ||
                    photo
                  ) && <DevNoteCard ready={ready} flow />}
                  {/* 12/7 요리 재료 알림 (폰은 [소식] 칩) */}
                  {!(away || inShop || riding || campfire || viewing || photo) && <CookAlertCard />}
                  {/* 12/11 요리 자리로 걷는 중 (폰은 칩 줄) */}
                  {!coarse && <CookWalkHint />}
                  {options.debug && <NetHud />}
                </div>
                {!narrow && (
                  <div className={styles.topCenter} data-top-clear="">
                    <Hud onOpenChannels={() => setPanel("channels")} />
                    {/* 12/11 좁은 PC 창은 알림이 여기 (Hud.module.css .toastsTop — 넓은 창에서는 숨는다) */}
                    <ToastList toasts={toasts} top />
                  </div>
                )}
                <div className={styles.topRight} data-top-clear="">
                  {/* 불멍·놀이기구 중엔 아래 바로 가기 줄(폭죽 포함)이 숨으니 폭죽만 위쪽 줄 맨 앞에 */}
                  {campfire && (
                    <FireworkButton
                      variant="top"
                      onOpen={() => setPanel("fireworks")}
                    />
                  )}
                  {/* 운영자 계정은 출석 도장을 받지 않는다 → 출석 달력 버튼을 뺀다 */}
                  {!me?.staff && (
                    <button
                      type="button"
                      className={cx(
                        ui.button,
                        ui.icon,
                        ui.top,
                        styles.topButton,
                      )}
                      onClick={() => setPanel("calendar")}
                      aria-label={
                        calendarReady
                          ? "출석 달력 (오늘 출석 도장을 찍을 수 있어요)"
                          : "출석 달력"
                      }
                      title="출석 달력 (B)"
                    >
                      <PixelIcon name="calendar" />
                      {calendarReady && (
                        <span
                          className={cx(styles.dot, styles.redDot)}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    className={cx(ui.button, ui.icon, ui.top, styles.topButton)}
                    onClick={() => setPanel("gifts")}
                    aria-label={
                      giftCount
                        ? `선물함 (안 받은 선물 ${giftCount}개)`
                        : "선물함"
                    }
                    title="선물함"
                  >
                    <PixelIcon name="gift" />
                    {giftCount > 0 && (
                      <span
                        className={cx(styles.dot, styles.redDot)}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                  {/* 12/01 운영자만: [운영자] 단추 하나 — 공지 쓰기·다람쥐 초기화(바닷가는 유령선도)를 그 안에 (폰과 같이, 위쪽 줄이 채널 칸을 덮었다) */}
                  <StaffMenu
                    channel={channel}
                    className={cx(ui.button, ui.top, styles.topButton)}
                  />
                  {/* 친구: 위쪽 버튼 줄에 글자와 함께 바로 (받은 신청이 있으면 빨간 점). 11/20 운영자 계정은 같은 창에서 접속 중인 사람에게 순간이동 */}
                  <button
                    type="button"
                    className={cx(ui.button, ui.top, styles.topButton)}
                    onClick={() => setPanel("friends")}
                    aria-label={
                      iAmStaff
                        ? "유저"
                        : friendIncoming
                          ? `친구 (받은 신청 ${friendIncoming}개)`
                          : "친구"
                    }
                    title={iAmStaff ? "유저 (O)" : "친구 (O)"}
                  >
                    <PixelIcon name="heart" />
                    {/* 11/20 운영자는 친구 대신 접속 중인 유저 목록 → 이름도 「유저」. 12/01 좁은 창은 그림만 (topLabel) */}
                    <span className={styles.topLabel}>
                      {iAmStaff ? "유저" : "친구"}
                    </span>
                    <span
                      className={cx(styles.dockKey, styles.topKey)}
                      aria-hidden="true"
                    >
                      O
                    </span>
                    {friendIncoming > 0 && (
                      <span
                        className={cx(styles.dot, styles.redDot)}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                  {/* 11/19 촬영 모드 (K) */}
                  <button
                    type="button"
                    className={cx(ui.button, ui.top, styles.topButton)}
                    onClick={openPhoto}
                    aria-disabled={canPhoto ? undefined : true}
                    aria-label="촬영 모드"
                    title="촬영 모드 (K)"
                  >
                    <PixelIcon name="camera" />
                    <span
                      className={cx(styles.dockKey, styles.topKey)}
                      aria-hidden="true"
                    >
                      K
                    </span>
                  </button>
                  <button
                    type="button"
                    className={cx(ui.button, ui.icon, ui.top, styles.topButton)}
                    onClick={() => setPanel("guide")}
                    aria-label="안내"
                  >
                    <PixelIcon name="info" />
                  </button>
                  <button
                    type="button"
                    className={cx(ui.button, ui.top, styles.topButton)}
                    onClick={() => setPanel("me")}
                    title="내 정보 (P)"
                  >
                    <PixelIcon name="user" />
                    {/* 포인트는 내 정보 창 안에서 보여 준다 (위쪽 단추는 이름만) */}
                    <span className={cx(styles.meLabel, styles.topLabel)}>
                      내 정보
                    </span>
                    <span
                      className={cx(styles.dockKey, styles.topKey)}
                      aria-hidden="true"
                    >
                      P
                    </span>
                  </button>
                  {/* 주간 랭킹 1위 레이스 (시상대·마감·내 순위·명예의 전당): 랭킹 옆 따로.
                    위쪽 줄이 가운데 채널 칸과 겹칠 만큼 좁은 화면에선 숨기고 [메뉴] 시트의 「이번 주 레이스」로 연다 */}
                  <button
                    type="button"
                    className={cx(
                      ui.button,
                      ui.top,
                      styles.topButton,
                      styles.raceTop,
                    )}
                    onClick={() => setPanel("race")}
                    title="이번 주 레이스 (U)"
                  >
                    <PixelIcon name="trophy" />
                    <span className={styles.topLabel}>레이스</span>
                    <span
                      className={cx(styles.dockKey, styles.topKey)}
                      aria-hidden="true"
                    >
                      U
                    </span>
                  </button>
                  <RankingPanel open={rankOpen} onOpenChange={setRankOpen} />
                </div>
              </>
            )}
            {/* 23번 확성기 창: 데스크톱은 왼쪽 위 음악 아래. 11/17 터치는 확성기 줄 없이 고정 공지 칩만 (긴급 의뢰 칩 아래) */}
            {coarse && !quietTop && (
              <MegaphoneFeed channel={channel} floating />
            )}
            {/* 11/19 터치: [메뉴] 줄 아래 칩 하나 — 첫 걸음이 남았으면 「첫 걸음」, 다 끝냈으면 「미션」 (위쪽 줄에는 꾸러미·미션 칩을 두지 않는다) */}
            {coarse && !showTutorial && <RetainPhoneChip />}
            {/* 12/7 터치: 요리 재료 알림은 칩 줄에 잠깐 (맵 위 따로 뜨는 카드 없이) */}
            {coarse && <CookAlertChip />}
            {coarse && <CookWalkHint />}
            {/* 바로 가기 줄: 데스크톱만 왼쪽 아래 모서리. 터치는 위쪽 [메뉴] 시트에 모두 있고 [표현]만 행동 버튼 옆(MobileControls) */}
            {!coarse && (
              <nav ref={dockRef} className={styles.dock} aria-label="바로 가기">
                <button
                  type="button"
                  className={cx(ui.button, styles.dockButton)}
                  onClick={() => setPanel("menu")}
                >
                  <PixelIcon name="menu" />
                  메뉴
                </button>
                <ExprButton
                  className={cx(ui.button, styles.dockButton)}
                  onOpen={() => setSayOpen(true)}
                  onRadial={openRadial}
                >
                  <PixelIcon name="chat" />
                  표현
                  <span className={styles.dockKey}>T</span>
                </ExprButton>
                <button
                  type="button"
                  className={cx(ui.button, styles.dockButton)}
                  onClick={() => setPanel("bag")}
                >
                  <PixelIcon name="bag" />
                  가방
                  <span className={styles.dockKey} aria-hidden="true">
                    I
                  </span>
                  {(titleNew || bagNew) && (
                    <>
                      <span className={styles.dot} aria-hidden="true" />
                      <span className="visually-hidden">
                        {" "}
                        ({titleNew ? "새 칭호" : "새로 생긴 물건"} 있음)
                      </span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className={cx(ui.button, styles.dockButton)}
                  aria-disabled={huntBlocked ? true : undefined}
                  aria-pressed={huntWalking || undefined}
                  title={
                    huntBlocked ??
                    (huntWalking
                      ? "다시 누르면 멈춰요"
                      : "사냥터 입구까지 걸어가요")
                  }
                  onClick={pressHunt}
                >
                  <PixelIcon name="sword" />
                  사냥
                </button>
                <button
                  type="button"
                  className={cx(ui.button, styles.dockButton)}
                  onClick={() => bridge.emit("forage:dex", {})}
                >
                  <PixelIcon name="book" />
                  도감
                </button>
                {/* 11/19 어디서든 의뢰 보기 (납품은 마을 의뢰 게시판에서 — 창 아래 [게시판까지 안내]). 빈 단축키가 없어 키 표시는 없다 */}
                <button
                  type="button"
                  className={cx(ui.button, styles.dockButton)}
                  onClick={() => setPanel("quests")}
                  title="오늘의 의뢰 보기"
                  aria-label="의뢰 보기"
                >
                  <PixelIcon name="board" />
                  <span className={styles.dockWideLabel}>의뢰</span>
                </button>
                <button
                  ref={houseBtnRef}
                  type="button"
                  className={cx(ui.button, styles.dockButton)}
                  onClick={() => setPanel("myhouse")}
                >
                  <PixelIcon name="house" />집
                </button>
                <button
                  type="button"
                  className={cx(ui.button, styles.dockButton)}
                  onClick={() => setPanel("activity")}
                >
                  <PixelIcon name="heart" />
                  {/* 11/21 「소식」 → 「알림」 (왼쪽 위 마을 소식과 헷갈리지 않게) */}
                  알림
                  {(me?.activityUnread ?? 0) > 0 && (
                    <span className={styles.badge}>{me?.activityUnread}</span>
                  )}
                </button>
                <button
                  type="button"
                  className={cx(ui.button, styles.dockButton)}
                  onClick={() => openDevNotes()}
                  title="개발자 노트 (새 탭)"
                >
                  <PixelIcon name="bell" />
                  개발자 노트
                  <span className={styles.dockKey} aria-hidden="true">
                    N
                  </span>
                  {unreadNotice && (
                    <>
                      <span className={styles.dot} aria-hidden="true" />
                      <span className="visually-hidden"> (새 글 있음)</span>
                    </>
                  )}
                </button>
                <FireworkButton onOpen={() => setPanel("fireworks")} />
                {/* 12/7 동상 1위에게만 [축복 내리기] (쿨타임이면 남은 시간) */}
                <KingBlessDock
                  className={cx(ui.button, styles.dockButton)}
                  onOpen={() => setPanel("bless")}
                />
                {/* 11/19 타는 펫 타기·내리기: 데스크톱은 바로 가기 줄 폭죽 옆(폭죽이 없으면 공지 옆), 터치는 행동 버튼 묶음 안(MobileControls) */}
                {!coarse && (
                  <RideButton
                    variant="desktop"
                    className={cx(ui.button, styles.dockButton)}
                  />
                )}
                {/* 11/18 바닷가 운영자 유령선 (운영자에게만) */}
                <GhostStaffButton />
              </nav>
            )}
            <div className={styles.bottomCenter}>
              {showTutorial && (
                <Tutorial touch={coarse} onDone={() => setTutorialOn(false)} />
              )}
              {/* 12/11 먼바다에 처음 나가면 어군 안내 한 번 (첫 방문 안내 카드와 같은 모양 — components/yacht/OpenSeaGuide) */}
              {ready && !away && <OpenSeaGuide touch={coarse} blocked={introOn} />}
              <ToastList toasts={toasts} />
              {/* 12/4 모닥불 나눠먹기: 같은 모닥불 옆 이웃의 나눔 칩 (한 번에 하나) */}
              <CookShareChip />
              <StatueFeed ready={ready} />
              {(huntWalking || shopWalking || housingWalking) && (
                <button
                  type="button"
                  className={cx(ui.button, styles.walkHint)}
                  data-lane-item=""
                  onClick={() => bridge.emit("portal:walkTo", { kind: null })}
                  aria-live="polite"
                >
                  {shopWalking
                    ? shopWalkHint(coarse)
                    : housingWalking
                      ? housingWalkHint(coarse)
                      : huntWalkHint(coarse)}
                </button>
              )}
              <StatusBanners />
              {narrow && !coarse && (
                <Hud onOpenChannels={() => setPanel("channels")} />
              )}
            </div>
            <Minimap />
            <CameraControls showZoom={!coarse} />
            {/* 11/19 데스크톱: 새 이웃 꾸러미·오늘 미션·첫 걸음 칩을 오른쪽 아래 확대·축소 왼쪽에 (왼쪽 위를 비운다, 첫 방문 안내 동안 첫 걸음은 숨긴다) */}
            {!coarse && <RetainDock showFirst={!showTutorial} />}
            {coarse && (
              // 11/16 r19 바라보는 장면 동안에도 남아요 (조이스틱 = 움직여 나가기, [채팅]만 — 다른 행동 버튼은 숨어요)
              <div className={styles.viewKeep} data-view-keep="">
                <MobileControls
                  onSay={() => setSayOpen(true)}
                  onRadial={openRadial}
                  onChat={canRadial ? () => setChatOpen(true) : undefined}
                  chatOpen={chatOpen && canRadial && !sayOpen}
                  viewing={viewing}
                />
              </div>
            )}
            {/* 접속 시간 보너스: 사냥·귀신의 집·실내에서도 서버 기록은 쌓이고, 창은 마을에서만 띄운다 */}
            {(!scene || scene === "world") && <StayBonus />}
          </div>
        )}

        {openGraveId && (
          <GraveModal
            key={openGraveId}
            graveId={openGraveId}
            graves={graves}
            onClose={() => setOpenGraveId(null)}
            onEdit={(grave, ownerToken) =>
              setBury({ kind: "edit", grave, ownerToken })
            }
          />
        )}
        {bury && (
          <BuryForm
            mode={bury}
            mourner={options.name}
            cache={graves.cache}
            channel={graves.channel}
            graveCount={graves.loaded ? graves.graves.length : null}
            onClose={() => setBury(null)}
            onGoToGrave={goToActiveGrave}
          />
        )}
        {panel === "channels" && (
          <ChannelMenu
            onClose={closePanel}
            graveChannels={myGraves.entries.map((e) => e.grave.channel)}
          />
        )}
        {settingsOpen && (
          <SettingsDialog
            onLeave={onLeave}
            onLoggedOut={onLoggedOut}
            onOpenMe={() => {
              setSettingsOpen(false);
              setPanel("me");
            }}
            onClose={() => setSettingsOpen(false)}
          />
        )}
        {panel === "guide" && (
          <GuideDialog
            onClose={closePanel}
            onReplayTutorial={() => {
              setPanel(null);
              setTutorialOn(true);
            }}
          />
        )}
        {panel === "me" && (
          <MyPanel
            onLeave={onLeave}
            onLoggedOut={onLoggedOut}
            houseChannel={houseChannel}
            onGoToMyHouse={goToMyHouse}
            onOpenHousing={openOffice}
            onClose={closePanel}
          />
        )}
        {panel === "graves" && (
          <Dialog title="내 묘비 가기" onClose={closePanel}>
            <MyGraves
              entries={myGraves.entries}
              pending={myGraves.pending}
              onGo={goToMyGrave}
              onBury={startBury}
            />
            <GraveyardNow
              graves={graves.graves}
              channel={graves.channel}
              onPick={lookAtGrave}
            />
            <GraveGuide
              onBury={myGraves.entries.length > 0 ? startBury : undefined}
              onPassed={() => setPanel("passed")}
            />
          </Dialog>
        )}
        {panel === "bag" && (
          <BagDialog
            key={`${bagTab ?? "look"}:${bagSlot ?? ""}`}
            initialTab={bagTab}
            initialSlot={bagSlot}
            cache={graves.cache}
            myGraves={myGraves.entries}
            onClose={closePanel}
            avatar={{ color: options.color, body: options.body }}
          />
        )}
        {panel === "activity" && (
          <ActivityDialog
            onGoToGrave={goToGraveById}
            onOpenHousing={openOffice}
            onBury={startBury}
            onClose={closePanel}
          />
        )}
        {sayOpen && <SayDialog onClose={() => setSayOpen(false)} />}
        {chatOpen && chatHere && !sayOpen && !riding && (
          <ChatSheet hunt={huntChat} onClose={() => setChatOpen(false)} />
        )}
        {/* 채팅 기록창: 데스크톱은 바로 가기 줄 위 상자(입력칸 포함), 터치는 확성기 위에 글씨만 + [기록] 창([말하기] → 채팅 입력 줄). 채널을 옮기면 비운다 */}
        {ready && (
          <ChatLog
            mobile={coarse}
            room={`${scene === "house" ? "house" : "world"}:${channel}`}
            hidden={!chatHere || riding}
            hunt={huntChat}
          />
        )}
        {radial && canRadial && <ExprRadial onClose={() => setRadial(false)} />}
        {/* 마을·집 안: 월드 바로 가기 줄이 숨으니 [표현] 버튼만 왼쪽 아래에 따로 */}
        {ready && scene === "house" && !coarse && (
          <div className={styles.roomExpr}>
            <ExprButton
              className={cx(ui.button, styles.dockButton)}
              onOpen={() => setSayOpen(true)}
              onRadial={openRadial}
            >
              <PixelIcon name="chat" />
              표현
            </ExprButton>
          </div>
        )}
        {/* 집 안(내 집·남의 집) 터치: 월드 HUD는 숨지만 조이스틱·상호작용·점프·앉기·달리기·[표현]·[채팅]은 그대로 (꾸미기 중에는 도구 줄 자리라 숨긴다) */}
        {ready && scene === "house" && coarse && !houseEditing && (
          <div className={styles.roomTouch}>
            <MobileControls
              onSay={() => setSayOpen(true)}
              onRadial={openRadial}
              onChat={() => setChatOpen(true)}
              chatOpen={chatOpen && !sayOpen}
            />
          </div>
        )}
        {panel === "menu" && (
          <MenuSheet
            canBury={!inShop}
            myGraveCount={me ? me.graves.length : null}
            bagNew={bagNew}
            fireworkCount={fireworkCount}
            unreadNotice={unreadNotice}
            activityUnread={me?.activityUnread ?? 0}
            calendarReady={calendarReady}
            giftCount={giftCount}
            friendIncoming={friendIncoming}
            titleNew={titleNew}
            huntBlocked={rideOff}
            canPhoto={canPhoto}
            showSettings={!coarse}
            points={me ? me.points : null}
            onPick={pickFromMenu}
            onClose={closePanel}
          />
        )}
        {panel === "ranking" && (
          <Dialog title="랭킹" onClose={closePanel}>
            <RankingList />
            <RankingGuide />
          </Dialog>
        )}
        {/* 11/16 높이를 내용만큼(fitHeight) 두면 어떤 브라우저에서 창이 머리말만 남고 납작하게 접혔다 → 표준 창 크기 (본문만 스크롤) */}
        {panel === "race" && (
          <Dialog title="이번 주 레이스" onClose={closePanel}>
            <RaceWindow />
          </Dialog>
        )}
        {panel === "fireworks" && <FireworkDialog onClose={closePanel} />}
        {panel === "passed" && (
          <PassedDialog
            onClose={closePanel}
            footer={
              <GraveyardNow
                graves={graves.graves}
                channel={graves.channel}
                onPick={lookAtGrave}
              />
            }
          />
        )}
        {panel === "shrine" && (
          <ShrineDialog
            cache={graves.cache}
            onGo={goToMyGrave}
            onClose={closePanel}
            onOpenPassed={() => setPanel("passed")}
            footer={
              <GraveyardNow
                graves={graves.graves}
                channel={graves.channel}
                onPick={lookAtGrave}
              />
            }
          />
        )}
        {panel === "myhouse" && (
          <MyHouseDialog
            channel={houseChannel}
            onGo={goToMyHouse}
            onOffice={openOffice}
            onCampOffice={openCampOffice}
            onClose={closePanel}
          />
        )}
        {panel === "housing" && (
          <HousingOffice
            key={
              housingIntent?.houseId
                ? `${housingIntent.houseId}${housingIntent.stay ? ":stay" : ""}`
                : `${housingIntent?.zone ?? ""}${housingIntent?.camp ?? ""}${housingIntent?.lot ?? "office"}`
            }
            intent={housingIntent}
            channel={houseChannel}
            onClose={closePanel}
          />
        )}
        {panel === "hunt" && (
          <HuntLobby
            onClose={closePanel}
            avatar={{ color: options.color, body: options.body }}
          />
        )}
        {/* 11/22 탈것에 탄 채 입구에서 막혔을 때 가운데 알림 (lib/rideStop) */}
        <RideStopHost />
        {/* 11/15 마을의 야근 빌딩 (사냥 레벨 50 전이면 창 없이 경비원 한마디) */}
        {panel === "tower" && (
          <HuntLobby
            mode="tower"
            onClose={closePanel}
            onTaunt={() => showToast(towerTaunt(), 5_000)}
            avatar={{ color: options.color, body: options.body }}
          />
        )}
        {panel === "wish" && <WishDialog onClose={closePanel} />}
        {panel === "statue" && (
          <StatueRaceDialog
            onClose={closePanel}
            onBless={() => setPanel("bless")}
          />
        )}
        {panel === "bless" && <KingBlessDialog onClose={closePanel} />}
        {panel === "lottery" && <LotteryDialog onClose={closePanel} />}
        {(panel === "seasonCos" || panel === "seasonFurn") && (
          <SeasonShopDialog
            kind={panel === "seasonCos" ? "cos" : "furn"}
            onClose={closePanel}
            avatar={{ color: options.color, body: options.body }}
          />
        )}
        {panel === "mungnyang" && <MungnyangDialog onClose={closePanel} />}
        {/* 11/22 수레가 열린 밤 마을 채팅의 「붕어빵 사세요~」 (화면마다, 서버 없이) */}
        <BungeoCalls />
        {panel === "bungeo" && (
          <BungeoCartDialog
            onClose={closePanel}
            at={bungeoAt}
            avatar={{ color: options.color, body: options.body }}
          />
        )}
        <SelectCalls />
        {/* 11/29 운영자 계정만: 셀렉트숍 10분 전·열림 알림 + 미니맵 자리 표시 (운영자 전용 일정 API — 일반 계정 화면에는 안 붙는다) */}
        {ready && iAmStaff && <StaffSelectWatch />}
        {panel === "selectshop" && (
          <SelectShopDialog
            onClose={closePanel}
            at={selectAt}
            avatar={{ color: options.color, body: options.body }}
          />
        )}
        {panel === "office" && <OfficeShopDialog onClose={closePanel} />}
        {panel === "telescope" && <Telescope onClose={closePanel} />}
        {panel === "haunt" && <HauntDialog onClose={closePanel} />}
        {/* 11/20 회장님 독대: 등대 문 E → 입장 창 → 입장 연출 → 회장실 (components/chairman) */}
        {ready && (
          <ChairLayer
            color={options.color}
            body={options.body ?? "hood"}
            canOpen={panel === null && openGraveId === null}
            onOpenRace={() => {
              openRaceTab("chair");
              setPanel("race");
            }}
          />
        )}
        <GoblinClaim />
        {/* 주간 랭킹 1위 알림 창 (본인에게 한 번) */}
        {ready && <ChampNotice onOpenPerks={openPerks} />}
        {ready && <TitleNotice />}
        {/* 11/18 새 이웃 꾸러미·오늘 미션·첫 걸음 창 + 진행 듣기 */}
        {ready && <RetainLayer onOpenBag={() => setPanel("bag")} />}
        {/* 11/20 사용자 「화면 전환이나 시점 변경할 때는 안 떠야」: 집·사냥터·미니게임·상점, 버스, 하늘·바다 보기·불멍, 시점 연출, 촬영 중엔 숨긴다 (닫지 않은 카드는 돌아오면 다시 보인다) */}
        {/* 12/01 새 개발자 노트 카드: 데스크톱은 왼쪽 위 칸 흐름 안(먹거리 게이지 아래 — 따로 떠서 게이지를 덮었다), 폰은 칩 줄 [소식] 칩 */}
        {panel === "calendar" && <CalendarDialog onClose={closePanel} />}
        {panel === "gifts" && (
          <GiftsDialog
            onClose={closePanel}
            onOpenCalendar={() => setPanel("calendar")}
          />
        )}
        {panel === "friends" && <FriendsDialog onClose={closePanel} />}
        {panel === "quests" && (
          <QuestPeek
            onClose={closePanel}
            onGuide={() => {
              closePanel();
              guideToQuestBoard(coarse);
            }}
          />
        )}
        {panel === "shop" && (
          <ShopDialog
            onClose={closePanel}
            avatar={{ color: options.color, body: options.body }}
          />
        )}
      </TopLeftProvider>
    </div>
  );
}
