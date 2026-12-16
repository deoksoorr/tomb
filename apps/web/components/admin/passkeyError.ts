import { WebAuthnError } from "@simplewebauthn/browser";

// 12/15 브라우저 패스키 창(navigator.credentials)이 던진 오류 → 관리자 화면 문구. 서버 오류(ApiRequestError)면 null

export function passkeyErrorText(e: unknown): string | null {
  if (e instanceof WebAuthnError) {
    switch (e.code) {
      case "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED":
        return "이 기기(키체인)에는 이미 패스키가 등록돼 있어요.";
      case "ERROR_INVALID_DOMAIN":
      case "ERROR_INVALID_RP_ID":
        return "이 주소에서는 패스키를 쓸 수 없어요. ADMIN_PASSKEY_RP_ID·ADMIN_PASSKEY_ORIGIN이 지금 주소와 맞는지 확인해 주세요.";
      case "ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT":
        return "Touch ID·Face ID(또는 기기 암호)를 쓸 수 있는 기기에서만 등록할 수 있어요.";
      case "ERROR_CEREMONY_ABORTED":
        return "패스키 확인을 멈췄어요. 다시 시도해 주세요.";
    }
  }
  if (e instanceof Error) {
    if (e.name === "NotAllowedError") return "패스키 확인을 취소했거나 시간이 지났어요. 버튼을 눌러 다시 시도해 주세요.";
    if (e.name === "SecurityError") return "이 주소에서는 패스키를 쓸 수 없어요. https 주소(또는 localhost)에서 열어 주세요.";
    if (e.name === "InvalidStateError") return "이 기기(키체인)에는 이미 패스키가 등록돼 있어요.";
  }
  return null;
}
