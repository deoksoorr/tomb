import type { Metadata } from "next";
import AdminApp from "@/components/admin/AdminApp";

// ADMIN_PATH가 있으면 그 비밀 경로로만 열리고 /admin은 404 (proxy.ts). 허용 IP 밖에서는 proxy.ts가 이 경로를 일반 404로 숨긴다. 들어와도 ADMIN_KEY 로그인이 필요하다.
export const metadata: Metadata = {
  title: "관리 · At one time...",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <div data-admin-root="" style={{ display: "contents" }}>
      <AdminApp />
    </div>
  );
}
