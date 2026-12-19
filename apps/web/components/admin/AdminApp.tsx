"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { browserSupportsWebAuthn, startAuthentication, type PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import type { LobbyInfo } from "@tomb/protocol";
import type { AdminGrave } from "@/lib/admin";
import type { AdminAccountRow } from "@/app/api/admin/accounts/search/route";
import { ApiRequestError, errorMessage } from "@/lib/api";
import { cx } from "../ui/cx";
import { isReported } from "./AdminRow";
import { NAV, navGroupOf, navItem, panelFromHash, type PanelId } from "./adminNav";
import { adminApi } from "./adminApi";
import ui from "./AdminUi.module.css";
import styles from "./Admin.module.css";
import AnalyticsPanel from "./AnalyticsPanel";
import ArenaPanel from "./ArenaPanel";
import UserActivityPanel from "./UserActivityPanel";
import type { BanTarget } from "./BanPanel";
import BansPanel from "./BansPanel";
import CodeLogPanel from "./CodeLogPanel";
import DashboardPanel from "./DashboardPanel";
import MaintenancePanel from "./MaintenancePanel";
import OnlinePanel from "./OnlinePanel";
import DevNotesPanel from "./DevNotesPanel";
import DyePanel from "./DyePanel";
import EconomyPanel from "./EconomyPanel";
import ErrorsPanel from "./ErrorsPanel";
import GiftsPanel from "./GiftsPanel";
import TowerGrantPanel from "./TowerGrantPanel";
import ReviewPanel from "./ReviewPanel";
import GravesPanel from "./GravesPanel";
import HousingPanel from "./HousingPanel";
import ManagersPanel from "./ManagersPanel";
import ReferralsPanel from "./ReferralsPanel";
import InquiriesPanel from "./InquiriesPanel";
import { inquiryAdminApi } from "./inquiryAdminApi";
import MembersPanel from "./MembersPanel";
import { moderationApi } from "./moderationApi";
import { Failed, Loading } from "./PanelState";
import PassedPanel from "./PassedPanel";
import PasskeysPanel from "./PasskeysPanel";
import { passkeyErrorText } from "./passkeyError";
import ReportsPanel from "./ReportsPanel";
import PointEventPanel from "./PointEventPanel";
import LotteryPanel from "./LotteryPanel";
import SignboardPanel from "./SignboardPanel";
import UrgentResultsPanel from "./UrgentResultsPanel";
import ResidentsPanel from "./ResidentsPanel";
import StaffPanel from "./StaffPanel";
import SystemPanel from "./SystemPanel";

type Toast = { id: number; message: string };
/** 메뉴 옆 숫자 배지: alert = 바로 처리할 일(빨강), warn = 살펴볼 것, plain = 참고 숫자 */
type Badge = { n: number; tone: "alert" | "warn" | "plain" };

function useToastList(): [Toast[], (message: string) => void] {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message }].slice(-3));
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3_500);
  }, []);
  return [toasts, push];
}

/** 주소 해시(#members 등)와 지금 화면을 맞춘다. 새로고침·뒤로 가기에도 같은 화면이 열린다 */
function useHashPanel(): [PanelId, (id: PanelId) => void] {
  const [panel, setPanel] = useState<PanelId>("dashboard");
  useEffect(() => {
    const sync = () => setPanel(panelFromHash(window.location.hash));
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const go = useCallback((id: PanelId) => {
    if (window.location.hash !== `#${id}`) window.location.hash = id;
    setPanel(id);
  }, []);
  return [panel, go];
}

export default function AdminApp() {
  const [phase, setPhase] = useState<"loading" | "login" | "ready" | "error">("loading");
  const [panel, go] = useHashPanel();
  const [menuOpen, setMenuOpen] = useState(false);
  const authLost = useCallback(() => setPhase("login"), []);
  const [graves, setGraves] = useState<AdminGrave[]>([]);
  const [lobby, setLobby] = useState<LobbyInfo | "error" | null>(null);
  const [toasts, toast] = useToastList();
  /** 47번 신고 배지(처리 대기 수, 묘비·방명록·유저·확성기 합계)와 "정지로 이동" 대상 */
  const [reportsOpen, setReportsOpen] = useState<number | null>(null);
  const [activeBans, setActiveBans] = useState<number | null>(null);
  /** 오늘 오류 묶음 중 마지막 확인 뒤에 난 것 (11/27 — 오류 탭을 열면 0) */
  const [errorsToday, setErrorsToday] = useState<number | null>(null);
  const errorsSeen = useCallback(() => setErrorsToday(0), []);
  /** 처리 안 한 문의 수 (문의 탭 배지) */
  const [inquiriesNew, setInquiriesNew] = useState<number | null>(null);
  /** 문의 탭에서 이름을 누르면 회원 목록 탭을 이 계정 id로 찾은 채 연다 */
  const [memberQuery, setMemberQuery] = useState<string | null>(null);
  const clearMemberQuery = useCallback(() => setMemberQuery(null), []);
  const [banPreset, setBanPreset] = useState<BanTarget | null>(null);
  const clearBanPreset = useCallback(() => setBanPreset(null), []);
  /** 추천 탭에서 고른 계정을 선물 탭에 담아 연다 */
  const [giftPreset, setGiftPreset] = useState<AdminAccountRow[] | null>(null);
  const clearGiftPreset = useCallback(() => setGiftPreset(null), []);
  /** 12/15 패스키가 켜져 있는데 하나도 없다 → 위에 「패스키를 등록해 주세요」 */
  const [passkeyMissing, setPasskeyMissing] = useState(false);
  const onPasskeyCount = useCallback((n: number) => setPasskeyMissing(n === 0), []);

  const handleError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiRequestError && e.status === 401) setPhase("login");
      else toast(errorMessage(e));
    },
    [toast],
  );

  // 묘비 목록(대시보드 숫자·묘역 묘비 메뉴)은 version이 바뀔 때마다 다시 받는다 (로그인·작업 뒤·새로고침)
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    let alive = true;
    // 11/26 지금 접속(실시간 서버 로비)은 묘비 목록을 기다리지 않고 함께 받기 시작한다 (예전엔 묘비 목록이 온 뒤에 물었다)
    const lobbyP = adminApi.channels();
    lobbyP.catch(() => undefined);
    adminApi.graves().then(
      ({ graves }) => {
        if (!alive) return;
        setGraves(graves);
        setPhase("ready");
        lobbyP.then(
          (l) => alive && setLobby(l),
          () => alive && setLobby("error"),
        );
      },
      (e: unknown) => {
        if (!alive) return;
        if (e instanceof ApiRequestError && e.status === 401) return setPhase("login");
        toast(errorMessage(e));
        setPhase((p) => (p === "loading" ? "error" : p));
      },
    );
    return () => {
      alive = false;
    };
  }, [version, toast]);

  // 메뉴 배지 숫자 (실패해도 조용히 넘어간다 — 각 화면에서 다시 보인다)
  useEffect(() => {
    if (phase !== "ready") return;
    let alive = true;
    moderationApi.reports("open").then(
      (r) => alive && setReportsOpen(r.openCount),
      () => {},
    );
    moderationApi.bans().then(
      (r) => alive && setActiveBans(r.bans.filter((b) => b.status === "active").length),
      () => {},
    );
    adminApi.errors(1).then(
      (r) => alive && setErrorsToday(r.fresh),
      () => {},
    );
    inquiryAdminApi.list("new", 1).then(
      (r) => alive && setInquiriesNew(r.newCount),
      () => {},
    );
    adminApi.passkeys().then(
      (r) => alive && setPasskeyMissing(r.enabled && r.passkeys.length === 0),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [phase, version]);

  // 휴대폰 서랍 메뉴: Esc로 닫기
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const logout = async () => {
    await adminApi.logout().catch(() => {});
    setGraves([]);
    setPhase("login");
  };

  const reportedCount = graves.filter(isReported).length;
  const badges: Partial<Record<PanelId, Badge>> = {
    reports: { n: reportsOpen ?? 0, tone: "alert" },
    graves: { n: reportedCount, tone: "warn" },
    bans: { n: activeBans ?? 0, tone: "plain" },
    errors: { n: errorsToday ?? 0, tone: "warn" },
    inquiries: { n: inquiriesNew ?? 0, tone: "warn" },
  };
  const choose = (id: PanelId) => {
    // 11/17 대시보드를 누르거나 지금 보는 메뉴를 다시 누르면 새로고침 없이 최신 숫자로 다시 받는다 (다른 메뉴는 열 때마다 새로 받는다)
    if (id === "dashboard" || id === panel) reload();
    go(id);
    setMenuOpen(false);
  };

  if (phase !== "ready") {
    return (
      <div className={cx(styles.page, styles.pageBare)}>
        <main className={styles.main}>
          {phase === "loading" && (
            <div className={styles.login}>
              <Loading>관리 화면을 여는 중…</Loading>
            </div>
          )}
          {phase === "error" && (
            <div className={styles.login}>
              <Failed onRetry={reload}>목록을 불러오지 못했어요.</Failed>
            </div>
          )}
          {phase === "login" && <LoginForm onDone={reload} />}
        </main>
        <Toasts toasts={toasts} />
      </div>
    );
  }

  const item = navItem(panel);
  const p = { toast, onAuthLost: authLost };

  return (
    <div className={styles.page}>
      <aside className={cx(styles.sidebar, menuOpen && styles.sidebarOpen)} aria-label="관리 메뉴">
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            묘
          </span>
          <span className={styles.brandText}>
            <span className={styles.brandName}>At one time...</span>
            <span className={styles.brandSub}>관리 도구</span>
          </span>
        </div>
        <nav className={styles.nav}>
          {NAV.map((g) => (
            <div key={g.title} className={styles.navGroup} role="group" aria-labelledby={`nav-${g.title}`}>
              <h2 id={`nav-${g.title}`} className={styles.navGroupTitle}>
                {g.title}
              </h2>
              {g.items.map((i) => {
                const b = badges[i.id];
                return (
                  <a
                    key={i.id}
                    href={`#${i.id}`}
                    className={styles.navItem}
                    aria-current={panel === i.id ? "page" : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      choose(i.id);
                    }}
                  >
                    <span className={styles.navLabel}>{i.label}</span>
                    {b && b.n > 0 && (
                      <span
                        className={cx(styles.navBadge, b.tone === "alert" && styles.navBadgeAlert, b.tone === "warn" && styles.navBadgeWarn)}
                        aria-label={`${b.n}건`}
                      >
                        {b.n > 99 ? "99+" : b.n}
                      </span>
                    )}
                  </a>
                );
              })}
            </div>
          ))}
        </nav>
        <div className={styles.sidebarFoot}>
          <a className={cx(ui.button, ui.quiet, ui.small)} href="/" target="_blank" rel="noopener noreferrer">
            게임 열기
          </a>
          <button type="button" className={cx(ui.button, ui.small)} onClick={() => void logout()}>
            로그아웃
          </button>
        </div>
      </aside>
      {menuOpen && <button type="button" className={styles.scrim} aria-label="메뉴 닫기" onClick={() => setMenuOpen(false)} />}

      <main className={styles.main}>
        <header className={styles.topbar}>
          <button
            type="button"
            className={cx(ui.button, ui.icon, styles.menuButton)}
            aria-label="메뉴 열기"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M2 4.5h14M2 9h14M2 13.5h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            {(reportsOpen ?? 0) > 0 && <span className={cx(styles.navBadge, styles.navBadgeAlert)}>{reportsOpen}</span>}
          </button>
          <div className={styles.crumb}>
            <span className={styles.crumbGroup}>{navGroupOf(panel).title}</span>
            <h1 className={styles.title}>{item.label}</h1>
          </div>
          <div className={styles.topActions}>
            <button type="button" className={ui.button} onClick={reload} title="숫자·목록을 다시 받아요">
              새로고침
            </button>
          </div>
        </header>

        <div className={styles.content}>
          <p className={styles.lead}>{item.desc}</p>
          {passkeyMissing && panel !== "passkeys" && (
            <div className={styles.notice} role="status">
              <p className={styles.noticeTitle}>
                <strong className={styles.alert}>패스키를 등록해 주세요</strong>
                <button type="button" className={cx(ui.button, ui.small)} onClick={() => choose("passkeys")}>
                  패스키 칸 열기
                </button>
              </p>
              <p className={ui.hint}>패스키가 켜져 있지만 아직 하나도 없어서 관리자 키만으로 들어왔어요.</p>
            </div>
          )}

          {panel === "dashboard" && (
            <DashboardPanel
              {...p}
              lobby={lobby}
              graveCount={graves.length}
              reportedCount={reportedCount}
              reportsOpen={reportsOpen}
              inquiriesNew={inquiriesNew}
              errorsToday={errorsToday}
              version={version}
            />
          )}
          {panel === "online" && (
            <OnlinePanel
              {...p}
              version={version}
              onFindMember={(id) => {
                setMemberQuery(id);
                go("members");
              }}
            />
          )}
          {panel === "economy" && <EconomyPanel key={version} {...p} />}
          {panel === "analytics" && <AnalyticsPanel {...p} version={version} />}
          {panel === "activity" && (
            <UserActivityPanel
              {...p}
              version={version}
              onFindMember={(id) => {
                setMemberQuery(id);
                go("members");
              }}
            />
          )}

          {panel === "members" && <MembersPanel key={version} {...p} banPreset={banPreset} onBanPresetUsed={clearBanPreset} searchPreset={memberQuery} onSearchPresetUsed={clearMemberQuery} />}
          {panel === "codes" && <CodeLogPanel {...p} version={version} />}
          {panel === "staff" && (
            <div className={styles.notices}>
              <StaffPanel key={`s${version}`} {...p} />
              <ManagersPanel key={`m${version}`} {...p} />
            </div>
          )}
          {panel === "referrals" && (
            <ReferralsPanel
              key={version}
              {...p}
              onFindMember={(id) => {
                setMemberQuery(id);
                go("members");
              }}
              onGift={(rows) => {
                setGiftPreset(rows);
                go("gifts");
              }}
            />
          )}

          {panel === "reports" && (
            <ReportsPanel
              key={version}
              {...p}
              onOpenCount={setReportsOpen}
              onBan={(t) => {
                setBanPreset(t);
                go("members");
              }}
              onFindMember={(id) => {
                setMemberQuery(id);
                go("members");
              }}
            />
          )}
          {panel === "bans" && <BansPanel {...p} version={version} onChanged={reload} />}

          {panel === "devnotes" && <DevNotesPanel {...p} version={version} />}
          {panel === "inquiries" && (
            <InquiriesPanel
              key={version}
              {...p}
              onNewCount={setInquiriesNew}
              onFindMember={(id) => {
                setMemberQuery(id);
                go("members");
              }}
            />
          )}
          {panel === "gifts" && <GiftsPanel {...p} preset={giftPreset} onPresetUsed={clearGiftPreset} />}
          {panel === "dye" && <DyePanel {...p} />}

          {panel === "graves" && <GravesPanel graves={graves} toast={toast} onError={handleError} onChanged={reload} />}
          {panel === "passed" && <PassedPanel key={version} {...p} onChanged={reload} />}
          {panel === "housing" && <HousingPanel key={version} {...p} />}
          {panel === "signboard" && <SignboardPanel key={version} {...p} />}
          {panel === "review" && <ReviewPanel key={version} {...p} />}
          {panel === "towerGrant" && <TowerGrantPanel {...p} />}

          {panel === "residents" && <ResidentsPanel key={version} {...p} />}
          {panel === "pointEvent" && <PointEventPanel key={version} {...p} />}
          {panel === "lottery" && <LotteryPanel key={version} {...p} />}
          {panel === "arena" && <ArenaPanel key={version} {...p} />}
          {panel === "urgent" && <UrgentResultsPanel key={version} {...p} />}

          {panel === "errors" && <ErrorsPanel key={version} {...p} onSeen={errorsSeen} />}
          {panel === "maintenance" && <MaintenancePanel {...p} version={version} />}
          {panel === "system" && <SystemPanel {...p} />}
          {panel === "passkeys" && <PasskeysPanel key={version} {...p} onCount={onPasskeyCount} />}
        </div>
      </main>

      <Toasts toasts={toasts} />
    </div>
  );
}

function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className={styles.toasts} role="status" aria-live="polite">
      {toasts.map((t) => (
        <p key={t.id} className={styles.toast}>
          {t.message}
        </p>
      ))}
    </div>
  );
}

function LoginForm({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  /** 12/15 키는 맞았고 패스키가 더 필요하다 (서버가 준 옵션 — 5분 안에 한 번) */
  const [passkey, setPasskey] = useState<PublicKeyCredentialRequestOptionsJSON | null>(null);

  const fail = (err: unknown) => setError(passkeyErrorText(err) ?? errorMessage(err));

  /** Touch ID·Face ID → 같은 키 + 응답으로 쿠키 받기 */
  const verify = async (options: PublicKeyCredentialRequestOptionsJSON) => {
    const response = await startAuthentication({ optionsJSON: options });
    const r = await adminApi.login(key, response);
    if (!r.ok) {
      // 그사이 패스키 사정이 바뀌었다 → 새 옵션으로 한 번 더
      setPasskey(r.passkey);
      return setError("패스키를 다시 확인해 주세요.");
    }
    setPasskey(null);
    onDone();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      if (passkey) return await verify(passkey);
      const r = await adminApi.login(key);
      if (r.ok) return onDone();
      setPasskey(r.passkey);
      // 바로 Touch ID·Face ID 창을 띄워 본다. 사파리처럼 버튼을 다시 눌러야 뜨는 브라우저는 아래 [패스키로 확인]을 누르면 된다
      await verify(r.passkey);
    } catch (err) {
      fail(err);
    } finally {
      setPending(false);
    }
  };

  const supported = typeof window !== "undefined" && browserSupportsWebAuthn();

  return (
    <form className={styles.login} onSubmit={(e) => void submit(e)}>
      <div className={styles.loginBrand}>
        <span className={styles.brandMark} aria-hidden="true">
          묘
        </span>
        <span className={styles.brandText}>
          <span className={styles.brandName}>At one time...</span>
          <span className={styles.brandSub}>관리 도구</span>
        </span>
      </div>
      <label className={ui.field}>
        <span className={ui.label}>관리자 키</span>
        <input
          className={ui.input}
          type="password"
          autoComplete="current-password"
          value={key}
          onChange={(e) => {
            setKey(e.target.value);
            setPasskey(null);
          }}
          aria-invalid={!!error}
          autoFocus
          required
        />
      </label>
      {error && (
        <p className={ui.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={cx(ui.button, ui.primary)} disabled={pending || !key || (!!passkey && !supported)}>
        {passkey ? "패스키로 확인" : "들어가기"}
      </button>
      {passkey ? (
        <p className={ui.hint}>
          {supported ? "관리자 키가 맞아요. Touch ID·Face ID로 한 번 더 확인해 주세요." : "이 브라우저는 패스키를 쓸 수 없어요. https 주소(또는 localhost)에서 열어 주세요."}
        </p>
      ) : (
        <p className={ui.hint}>이 브라우저에서 12시간 동안 로그인이 유지돼요.</p>
      )}
    </form>
  );
}
