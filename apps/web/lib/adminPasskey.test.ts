import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as passkeyItem from "@/app/api/admin/passkey/[id]/route";
import * as passkeyRoute from "@/app/api/admin/passkey/route";
import * as session from "@/app/api/admin/session/route";
import { proxy } from "@/proxy";
import { requireAdmin } from "./admin";
import { verifyAdminCookie } from "./adminCookie";
import { authenticationOptions, registrationOptions, verifyAuthentication, verifyRegistration } from "./adminPasskey";
import { forgetPasskeyCount, passkeyGate } from "./adminPasskeyGate";
import { getAdminAudit } from "./store/adminAudit";
import { getPasskeyStore, MemoryPasskeys, type PasskeyStore } from "./store/adminPasskeys";

// 12/15 관리자 패스키 (WebAuthn): 소프트웨어 인증기로 실제 등록·로그인 응답을 만들어 서버 확인을 돌린다 (메모리 저장소)

const ORIGIN = "http://localhost:3123";
const RP_ID = "localhost";
const HOME = "10.1.2.3"; // ADMIN_ALLOWED_IPS 안
let outsideSeq = 0;
/** 허용 목록 밖 IP (실패 한도가 섞이지 않게 매번 다른 IP) */
const outside = () => `198.51.${Math.floor(++outsideSeq / 250)}.${(outsideSeq % 250) + 1}`;

// ── 작은 CBOR 인코더 (정수·바이트·문자열·맵만) ──
type Cbor = number | Uint8Array | string | Map<Cbor, Cbor>;
function head(major: number, n: number): number[] {
  if (n < 24) return [(major << 5) | n];
  if (n < 256) return [(major << 5) | 24, n];
  return [(major << 5) | 25, n >> 8, n & 0xff];
}
function cbor(v: Cbor): Uint8Array {
  if (typeof v === "number") return Uint8Array.from(v >= 0 ? head(0, v) : head(1, -1 - v));
  if (typeof v === "string") {
    const b = Buffer.from(v, "utf8");
    return Uint8Array.from([...head(3, b.length), ...b]);
  }
  if (v instanceof Uint8Array) return Uint8Array.from([...head(2, v.length), ...v]);
  const parts: number[] = head(5, v.size);
  for (const [k, val] of v) parts.push(...cbor(k), ...cbor(val));
  return Uint8Array.from(parts);
}
const b64u = (b: Uint8Array | Buffer | string) => Buffer.from(b).toString("base64url");
const sha256 = (b: Uint8Array | string) => createHash("sha256").update(b).digest();
const u32 = (n: number) => Uint8Array.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);

/** 맥북 Touch ID 대신: P-256 키 하나를 가진 소프트웨어 인증기 */
class SoftKey {
  readonly credId = randomBytes(16);
  private priv: KeyObject;
  private coseKey: Uint8Array;
  counter = 0;
  constructor() {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    this.priv = privateKey;
    const jwk = publicKey.export({ format: "jwk" });
    this.coseKey = cbor(
      new Map<Cbor, Cbor>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(jwk.x!, "base64url")],
        [-3, Buffer.from(jwk.y!, "base64url")],
      ]),
    );
  }
  get id() {
    return b64u(this.credId);
  }
  register(challenge: string, o: { origin?: string; rpId?: string; uv?: boolean } = {}) {
    const flags = 0x01 | (o.uv === false ? 0 : 0x04) | 0x40;
    const authData = Buffer.concat([
      sha256(o.rpId ?? RP_ID),
      Uint8Array.from([flags]),
      u32(this.counter),
      new Uint8Array(16),
      Uint8Array.from([0, this.credId.length]),
      this.credId,
      this.coseKey,
    ]);
    const clientDataJSON = JSON.stringify({ type: "webauthn.create", challenge, origin: o.origin ?? ORIGIN, crossOrigin: false });
    const attestationObject = cbor(
      new Map<Cbor, Cbor>([
        ["fmt", "none"],
        ["attStmt", new Map()],
        ["authData", authData],
      ]),
    );
    return {
      id: this.id,
      rawId: this.id,
      type: "public-key" as const,
      clientExtensionResults: {},
      authenticatorAttachment: "platform" as const,
      response: { clientDataJSON: b64u(clientDataJSON), attestationObject: b64u(attestationObject), transports: ["internal"] },
    };
  }
  login(challenge: string, o: { origin?: string; uv?: boolean; counter?: number } = {}) {
    const flags = 0x01 | (o.uv === false ? 0 : 0x04);
    const authData = Buffer.concat([sha256(RP_ID), Uint8Array.from([flags]), u32(o.counter ?? this.counter)]);
    const clientDataJSON = JSON.stringify({ type: "webauthn.get", challenge, origin: o.origin ?? ORIGIN, crossOrigin: false });
    const signature = sign("sha256", Buffer.concat([authData, sha256(clientDataJSON)]), this.priv);
    return {
      id: this.id,
      rawId: this.id,
      type: "public-key" as const,
      clientExtensionResults: {},
      authenticatorAttachment: "platform" as const,
      response: { clientDataJSON: b64u(clientDataJSON), authenticatorData: b64u(authData), signature: b64u(signature) },
    };
  }
}

const g = globalThis as typeof globalThis & { __tombAdminPasskeys?: unknown; __tombAdminAudit?: unknown };

beforeEach(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_TOKEN", "ADMIN_KEY", "SESSION_SECRET"]) vi.stubEnv(k, "");
  vi.stubEnv("ADMIN_PASSKEY", "on");
  vi.stubEnv("ADMIN_IP_MODE", "");
  vi.stubEnv("ADMIN_PASSKEY_RP_ID", RP_ID);
  vi.stubEnv("ADMIN_PASSKEY_ORIGIN", ORIGIN);
  vi.stubEnv("ADMIN_ALLOWED_IPS", "10.0.0.0/8");
  g.__tombAdminPasskeys = undefined;
  g.__tombAdminAudit = undefined;
  forgetPasskeyCount();
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no realtime"));
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** 저장소에 바로 등록 (라우트를 거치지 않는 준비용) */
async function enroll(store: PasskeyStore, name = "맥북"): Promise<SoftKey> {
  const k = new SoftKey();
  const opts = await registrationOptions(store);
  await verifyRegistration(k.register(opts.challenge), name, store);
  return k;
}

function call(path: string, o: { method?: string; body?: unknown; ip?: string; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { "x-forwarded-for": o.ip ?? HOME, ...o.headers };
  if (o.body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(`http://localhost${path}`, {
    method: o.method ?? (o.body !== undefined ? "POST" : "GET"),
    headers,
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
}
const cookieOf = (res: Response) => /tomb_admin=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
const login = (body: unknown, ip?: string) => session.POST(call("/api/admin/session", { body, ip }));

describe("등록·로그인 확인 (lib/adminPasskey)", () => {
  it("등록한 패스키로 로그인되고, 마지막 사용 시각이 남는다", async () => {
    const store = new MemoryPasskeys();
    const k = await enroll(store);
    expect(await store.count()).toBe(1);
    const opts = await authenticationOptions(store);
    expect(opts.userVerification).toBe("required");
    expect(opts.allowCredentials?.map((c) => c.id)).toEqual([k.id]);
    const rec = await verifyAuthentication(k.login(opts.challenge), store, 5_000);
    expect(rec.name).toBe("맥북");
    expect((await store.get(k.id))?.lastUsedAt).toBe(5_000);
  });

  it("챌린지는 한 번만: 같은 로그인 응답을 다시 보내면 거절", async () => {
    const store = new MemoryPasskeys();
    const k = await enroll(store);
    const opts = await authenticationOptions(store);
    const resp = k.login(opts.challenge);
    await verifyAuthentication(resp, store);
    await expect(verifyAuthentication(resp, store)).rejects.toMatchObject({ status: 401 });
  });

  it("챌린지는 한 번만: 같은 등록 응답을 다시 보내면 거절", async () => {
    const store = new MemoryPasskeys();
    const k = new SoftKey();
    const opts = await registrationOptions(store);
    const resp = k.register(opts.challenge);
    await verifyRegistration(resp, "맥북", store);
    await expect(verifyRegistration(resp, "맥북", store)).rejects.toMatchObject({ status: 401 });
  });

  it("실패한 시도도 챌린지를 써 버린다 (틀린 출처 → 같은 챌린지로 다시 못 함)", async () => {
    const store = new MemoryPasskeys();
    const k = await enroll(store);
    const opts = await authenticationOptions(store);
    await expect(verifyAuthentication(k.login(opts.challenge, { origin: "https://evil.example" }), store)).rejects.toMatchObject({ status: 401 });
    await expect(verifyAuthentication(k.login(opts.challenge), store)).rejects.toMatchObject({ status: 401 });
  });

  it("챌린지는 5분 뒤 사라진다", async () => {
    let t = 0;
    const store = new MemoryPasskeys(() => t);
    await store.saveChallenge("auth", "abc");
    t = 5 * 60_000 + 1;
    expect(await store.takeChallenge("auth", "abc")).toBe(false);
    await store.saveChallenge("auth", "def");
    expect(await store.takeChallenge("reg", "def")).toBe(false); // 등록용·로그인용은 섞이지 않는다
  });

  it("다른 서버가 만든 챌린지(서버에 없는 값)는 거절", async () => {
    const store = new MemoryPasskeys();
    const k = await enroll(store);
    await expect(verifyAuthentication(k.login("bm90LWlzc3VlZC1ieS1zZXJ2ZXI"), store)).rejects.toMatchObject({ status: 401 });
  });

  it("Touch ID·Face ID를 거치지 않은 응답(UV 없음)은 등록·로그인 모두 거절", async () => {
    const store = new MemoryPasskeys();
    const reg = await registrationOptions(store);
    await expect(verifyRegistration(new SoftKey().register(reg.challenge, { uv: false }), "x", store)).rejects.toMatchObject({ status: 401 });
    const k = await enroll(store);
    const opts = await authenticationOptions(store);
    await expect(verifyAuthentication(k.login(opts.challenge, { uv: false }), store)).rejects.toMatchObject({ status: 401 });
  });

  it("RP ID·출처가 다르면 등록 거절", async () => {
    const store = new MemoryPasskeys();
    let opts = await registrationOptions(store);
    await expect(verifyRegistration(new SoftKey().register(opts.challenge, { rpId: "myproject.rip" }), "x", store)).rejects.toMatchObject({ status: 401 });
    opts = await registrationOptions(store);
    await expect(verifyRegistration(new SoftKey().register(opts.challenge, { origin: "http://localhost:9999" }), "x", store)).rejects.toMatchObject({ status: 401 });
    expect(await store.count()).toBe(0);
  });

  it("counter: 기기가 보낸 값이 저장한 값보다 크지 않으면 거절 (복제 의심)", async () => {
    const store = new MemoryPasskeys();
    const k = await enroll(store);
    let opts = await authenticationOptions(store);
    await verifyAuthentication(k.login(opts.challenge, { counter: 5 }), store);
    expect((await store.get(k.id))?.counter).toBe(5);
    opts = await authenticationOptions(store);
    await expect(verifyAuthentication(k.login(opts.challenge, { counter: 3 }), store)).rejects.toMatchObject({ status: 401 });
    opts = await authenticationOptions(store);
    await verifyAuthentication(k.login(opts.challenge, { counter: 6 }), store);
  });
});

describe("관리자 로그인 (POST /api/admin/session)", () => {
  it("ADMIN_PASSKEY가 꺼져 있으면(기본) 예전과 똑같이 키만으로 쿠키", async () => {
    vi.stubEnv("ADMIN_PASSKEY", "");
    await enroll(getPasskeyStore()); // 저장돼 있어도 꺼져 있으면 보지 않는다
    const res = await login({ key: "dev-admin" });
    expect(await res.json()).toEqual({ ok: true });
    expect(await verifyAdminCookie(cookieOf(res))).toBe(true);
    expect((await passkeyRoute.GET(call("/api/admin/passkey", { headers: { "x-admin-key": "dev-admin" } }))).status).toBe(200);
    expect((await passkeyRoute.POST(call("/api/admin/passkey", { body: {}, headers: { "x-admin-key": "dev-admin" } }))).status).toBe(404);
  });

  it("패스키 0개면 키만으로 들어오고 「등록해 주세요」 표시 (잠기지 않음)", async () => {
    const res = await login({ key: "dev-admin" });
    expect(await res.json()).toEqual({ ok: true, passkeyHint: true });
    expect(await verifyAdminCookie(cookieOf(res))).toBe(true);
  });

  it("패스키 1개 이상: 키만 보내면 쿠키 없이 옵션, 키 + 패스키면 쿠키, 처리 기록에 남음", async () => {
    const k = await enroll(getPasskeyStore(), "맥북");
    const first = await login({ key: "dev-admin" });
    expect(cookieOf(first)).toBeUndefined();
    const body = (await first.json()) as session.AdminLoginResponse;
    if (body.ok) throw new Error("패스키 옵션이 와야 한다");
    const ok = await login({ key: "dev-admin", passkey: k.login(body.passkey.challenge) });
    expect(ok.status).toBe(200);
    expect(await verifyAdminCookie(cookieOf(ok))).toBe(true);
    const audit = await getAdminAudit().recent(10);
    expect(audit[0]).toMatchObject({ action: "passkeyLogin", name: "맥북" });
  });

  it("틀린 키면 패스키 옵션도 주지 않는다", async () => {
    await enroll(getPasskeyStore());
    const res = await login({ key: "wrong" }, outside());
    expect(res.status).toBe(401);
  });

  it("맞는 키 + 틀린 패스키면 쿠키 없음, 실패 기록", async () => {
    await enroll(getPasskeyStore());
    const other = new SoftKey(); // 등록 안 한 기기
    const body = (await (await login({ key: "dev-admin" })).json()) as { passkey: { challenge: string } };
    const res = await login({ key: "dev-admin", passkey: other.login(body.passkey.challenge) }, outside());
    expect(res.status).toBe(401);
    expect(cookieOf(res)).toBeUndefined();
    expect((await getAdminAudit().recent(1))[0].action).toBe("passkeyLoginFail");
  });

  it("삭제한 패스키로는 로그인 거절, 남은 패스키는 그대로", async () => {
    const store = getPasskeyStore();
    const mac = await enroll(store, "맥북");
    const spare = await enroll(store, "예비");
    const admin = { "x-admin-key": "dev-admin" };
    const del = await passkeyItem.DELETE(call(`/api/admin/passkey/${spare.id}`, { method: "DELETE", headers: admin }), { params: Promise.resolve({ id: spare.id }) });
    expect(((await del.json()) as { passkeys: { name: string }[] }).passkeys.map((p) => p.name)).toEqual(["맥북"]);
    expect((await getAdminAudit().recent(1))[0]).toMatchObject({ action: "passkeyRemove", name: "예비" });

    let body = (await (await login({ key: "dev-admin" })).json()) as { passkey: { challenge: string } };
    const refused = await login({ key: "dev-admin", passkey: spare.login(body.passkey.challenge) }, outside());
    expect(refused.status).toBe(401);
    body = (await (await login({ key: "dev-admin" })).json()) as { passkey: { challenge: string } };
    expect((await login({ key: "dev-admin", passkey: mac.login(body.passkey.challenge) })).status).toBe(200);
  });
});

describe("패스키 등록 라우트 (관리자 로그인 상태에서만)", () => {
  it("로그인 안 했으면 등록 옵션도 못 받는다", async () => {
    expect((await passkeyRoute.POST(call("/api/admin/passkey", { body: {} }))).status).toBe(401);
  });

  it("관리자 쿠키로 옵션 → 응답 → 목록에 이름·등록일, 처리 기록", async () => {
    const cookie = cookieOf(await login({ key: "dev-admin" }))!;
    const headers = { cookie: `tomb_admin=${cookie}` };
    const r1 = (await (await passkeyRoute.POST(call("/api/admin/passkey", { body: { name: "맥북" }, headers }))).json()) as { options: { challenge: string; authenticatorSelection: unknown } };
    expect(r1.options.authenticatorSelection).toMatchObject({ userVerification: "required", residentKey: "required" });
    const k = new SoftKey();
    const r2 = await passkeyRoute.POST(call("/api/admin/passkey", { body: { name: "맥북", response: k.register(r1.options.challenge) }, headers }));
    expect(r2.status).toBe(200);
    const list = (await r2.json()) as { passkeys: { id: string; name: string; lastUsedAt: number | null }[] };
    expect(list.passkeys).toMatchObject([{ id: k.id, name: "맥북", lastUsedAt: null }]);
    expect(JSON.stringify(list)).not.toContain("publicKey");
    expect((await getAdminAudit().recent(1))[0]).toMatchObject({ action: "passkeyAdd", name: "맥북" });
  });
});

describe("ADMIN_IP_MODE (proxy + 로그인)", () => {
  const hidden = (res: Response) => res.headers.get("x-middleware-rewrite")?.endsWith("/404") ?? false;
  const page = (ip: string) => proxy(new NextRequest("http://localhost/admin", { headers: { "x-forwarded-for": ip } }));

  it("기본(require)은 패스키가 있어도 IP 밖이면 숨긴다", async () => {
    await enroll(getPasskeyStore());
    expect(hidden(await page(outside()))).toBe(true);
    expect(hidden(await page(HOME))).toBe(false);
    expect((await passkeyGate()).ipSkip).toBe(false);
  });

  it("IP off + 등록 0개 → IP 검사 유지 (proxy도 로그인도)", async () => {
    vi.stubEnv("ADMIN_IP_MODE", "off");
    const ip = outside();
    expect(hidden(await page(ip))).toBe(true);
    const res = await login({ key: "dev-admin" }, ip);
    expect(res.status).toBe(401);
    expect(cookieOf(res)).toBeUndefined();
    expect((await login({ key: "dev-admin" }, HOME)).status).toBe(200);
  });

  it("IP off + 패스키가 꺼져 있으면 → IP 검사 유지", async () => {
    vi.stubEnv("ADMIN_IP_MODE", "off");
    vi.stubEnv("ADMIN_PASSKEY", "");
    await enroll(getPasskeyStore());
    expect(hidden(await page(outside()))).toBe(true);
  });

  it("IP off + 패스키 1개 이상 → 밖에서도 열리지만 쿠키는 키 + 패스키로만", async () => {
    vi.stubEnv("ADMIN_IP_MODE", "off");
    const k = await enroll(getPasskeyStore());
    forgetPasskeyCount();
    const ip = outside();
    expect(hidden(await page(ip))).toBe(false);
    const first = await login({ key: "dev-admin" }, ip);
    expect(cookieOf(first)).toBeUndefined();
    const body = (await first.json()) as { passkey: { challenge: string } };
    expect(await verifyAdminCookie(cookieOf(await login({ key: "dev-admin", passkey: k.login(body.passkey.challenge) }, ip)))).toBe(true);
  });

  it("IP off면 밖에서는 헤더 키(x-admin-key)를 받지 않는다 (패스키를 건너뛰는 길), 집 IP에서는 그대로", async () => {
    vi.stubEnv("ADMIN_IP_MODE", "off");
    await enroll(getPasskeyStore());
    const headers = { "x-admin-key": "dev-admin" };
    await expect(requireAdmin(call("/api/admin/graves", { headers, ip: outside() }))).rejects.toMatchObject({ status: 401 });
    await expect(requireAdmin(call("/api/admin/graves", { headers, ip: HOME }))).resolves.toBeUndefined();
  });

  it("마지막 패스키를 지우면 바로 IP 검사로 돌아간다", async () => {
    vi.stubEnv("ADMIN_IP_MODE", "off");
    const k = await enroll(getPasskeyStore());
    const ip = outside();
    expect(hidden(await page(ip))).toBe(false);
    const cookie = cookieOf(await login({ key: "dev-admin" }, HOME).then(async (r) => {
      const b = (await r.json()) as { passkey: { challenge: string } };
      return login({ key: "dev-admin", passkey: k.login(b.passkey.challenge) }, HOME);
    }))!;
    await passkeyItem.DELETE(call(`/api/admin/passkey/${k.id}`, { method: "DELETE", headers: { cookie: `tomb_admin=${cookie}` } }), {
      params: Promise.resolve({ id: k.id }),
    });
    expect(hidden(await page(ip))).toBe(true);
  });
});
