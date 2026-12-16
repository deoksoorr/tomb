"use client";

import { useState, type FormEvent } from "react";
import { browserSupportsWebAuthn, startRegistration, type PublicKeyCredentialCreationOptionsJSON } from "@simplewebauthn/browser";
import type { AdminPasskeysResponse } from "@/lib/adminPasskey";
import { ApiRequestError, errorMessage } from "@/lib/api";
import { cx } from "../ui/cx";
import ui from "./AdminUi.module.css";
import { adminApi } from "./adminApi";
import styles from "./Admin.module.css";
import { passkeyErrorText } from "./passkeyError";
import { usePanelData } from "./usePanelData";

type Props = {
  toast: (message: string) => void;
  onAuthLost: () => void;
  /** 등록·삭제 뒤 남은 수 (위 「패스키를 등록해 주세요」 줄을 맞춘다) */
  onCount?: (n: number) => void;
};

const timeText = (ms: number) =>
  new Date(ms).toLocaleString("ko-KR", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" });

/** 이 기기 이름 짐작 (등록 칸 기본값 — 고쳐 쓸 수 있다) */
function guessName(): string {
  if (typeof navigator === "undefined") return "";
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "아이폰";
  if (/iPad/.test(ua)) return "아이패드";
  if (/Macintosh/.test(ua)) return navigator.maxTouchPoints > 1 ? "아이패드" : "맥북";
  if (/Android/.test(ua)) return "안드로이드";
  if (/Windows/.test(ua)) return "윈도우 PC";
  return "";
}

/**
 * 12/15 관리자 패스키 칸: [이 기기 패스키 등록], 등록된 패스키 목록(이름·등록일·마지막 사용), [삭제].
 * 패스키가 1개 이상이면 관리자 로그인 때 관리자 키 + 패스키(Touch ID·Face ID)가 둘 다 필요해진다
 */
export default function PasskeysPanel({ toast, onAuthLost, onCount }: Props) {
  const [version, setVersion] = useState(0);
  const loaded = usePanelData(() => adminApi.passkeys(), [version], toast, onAuthLost);
  const [current, setCurrent] = useState<AdminPasskeysResponse | null>(null);
  const view = current ?? loaded;
  const [name, setName] = useState(guessName);
  const [pending, setPending] = useState(false);
  /** 브라우저가 사용자 동작 없이 창을 못 띄웠을 때(사파리) — 받아 둔 옵션으로 [계속]을 한 번 더 누르게 한다 */
  const [held, setHeld] = useState<PublicKeyCredentialCreationOptionsJSON | null>(null);
  const supported = typeof window !== "undefined" && browserSupportsWebAuthn();

  const fail = (e: unknown) => {
    if (e instanceof ApiRequestError && e.status === 401) onAuthLost();
    else toast(passkeyErrorText(e) ?? errorMessage(e));
  };

  const finish = async (options: PublicKeyCredentialCreationOptionsJSON) => {
    let response;
    try {
      response = await startRegistration({ optionsJSON: options });
    } catch (e) {
      // 사용자 동작이 끊겨 창이 안 떴을 수 있다 → 같은 옵션으로 [계속] 버튼 (취소도 같은 오류라 버튼만 남겨 둔다)
      if (e instanceof Error && e.name === "NotAllowedError") setHeld(options);
      throw e;
    }
    setHeld(null);
    const r = await adminApi.passkeyRegister(name.trim(), response);
    if ("passkeys" in r) {
      setCurrent(r);
      onCount?.(r.passkeys.length);
    }
    setVersion((v) => v + 1);
    toast(`패스키 「${name.trim() || "패스키"}」를 등록했어요.`);
  };

  const register = async (e: FormEvent) => {
    e.preventDefault();
    setPending(true);
    try {
      if (held) return await finish(held);
      const r = await adminApi.passkeyRegister(name.trim());
      if (!("options" in r)) return;
      await finish(r.options);
    } catch (err) {
      fail(err);
    } finally {
      setPending(false);
    }
  };

  const remove = async (id: string, label: string, last: boolean) => {
    const more = last
      ? view?.ipMode === "off"
        ? " 마지막 패스키라 지우면 관리자 화면이 다시 허용한 IP에서만 열려요."
        : " 마지막 패스키라 지우면 관리자 키만으로 들어오게 돼요."
      : " 이 패스키로는 바로 로그인할 수 없게 돼요.";
    if (!window.confirm(`패스키 「${label}」를 지울까요?${more}`)) return;
    setPending(true);
    try {
      const r = await adminApi.passkeyRemove(id);
      setCurrent(r);
      onCount?.(r.passkeys.length);
      setVersion((v) => v + 1);
      toast(`패스키 「${label}」를 지웠어요.`);
    } catch (e) {
      fail(e);
    } finally {
      setPending(false);
    }
  };

  if (view && !view.enabled) {
    return (
      <section className={styles.notices} aria-label="패스키">
        <div className={styles.notice}>
          <p className={styles.noticeTitle}>
            <strong>패스키가 꺼져 있어요</strong>
          </p>
          <p className={ui.hint}>서버 환경변수 ADMIN_PASSKEY=on으로 켜면 여기서 이 기기 패스키를 등록할 수 있어요. 지금은 관리자 키만으로 들어와요.</p>
        </div>
      </section>
    );
  }

  const list = view?.passkeys ?? [];
  return (
    <section className={styles.notices} aria-label="패스키">
      <div className={styles.notice}>
        <p className={styles.noticeTitle}>
          <strong>등록된 패스키</strong>
          {view && <span className={styles.meta}>{list.length}개</span>}
          {view && <span className={cx(styles.badge, view.ipSkip ? styles.badgeWarn : styles.badgeOpen)}>{view.ipSkip ? "IP 검사 안 함" : "IP 검사 중"}</span>}
        </p>
        {view === null ? (
          <p className={ui.hint}>불러오는 중…</p>
        ) : list.length === 0 ? (
          <p className={ui.hint}>
            <span className={styles.alert}>패스키를 등록해 주세요.</span> 아직 하나도 없어서 지금은 관리자 키만으로 들어와요.
          </p>
        ) : (
          <ul className={styles.list}>
            {list.map((p) => (
              <li key={p.id} className={styles.notice}>
                <div className={styles.noticeTitle}>
                  <strong>{p.name}</strong>
                  <span className={styles.meta}>
                    {timeText(p.createdAt)} 등록 · {p.lastUsedAt ? `${timeText(p.lastUsedAt)} 마지막 사용` : "아직 안 씀"}
                  </span>
                </div>
                <div className={styles.segmented}>
                  <button type="button" className={cx(ui.button, ui.danger)} onClick={() => void remove(p.id, p.name, list.length === 1)} disabled={pending}>
                    삭제
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className={ui.hint}>
          패스키가 하나라도 있으면 관리자 로그인 때 관리자 키를 넣은 뒤 Touch ID·Face ID를 한 번 더 거쳐요. 아이클라우드 키체인을 켜 두면 맥북에서 만든
          패스키가 같은 애플 계정의 아이폰에도 같이 들어가요.
          {view?.ipMode === "off" ? " 지금 설정은 IP 검사 끔(ADMIN_IP_MODE=off)이라, 패스키가 있을 때만 집 밖에서도 열려요." : " 지금 설정은 IP 검사 필수(기본)라, 허용한 IP에서만 열려요."}
        </p>
      </div>

      <form className={styles.pointsForm} onSubmit={(e) => void register(e)} aria-label="이 기기 패스키 등록">
        <span className={styles.statLabel}>이 기기 이름</span>
        <input
          className={cx(ui.input, styles.pointsTarget)}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="예) 맥북, 아이폰, 예비"
          aria-label="패스키 이름"
          maxLength={30}
          autoComplete="off"
        />
        <button type="submit" className={cx(ui.button, ui.primary)} disabled={pending || !supported}>
          {held ? "Touch ID·Face ID로 계속" : "이 기기 패스키 등록"}
        </button>
      </form>
      {!supported && <p className={ui.error}>이 브라우저는 패스키를 쓸 수 없어요. https 주소(또는 localhost)에서 열어 주세요.</p>}
    </section>
  );
}
