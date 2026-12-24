"use client";
import dynamic from "next/dynamic";

// The admin needs a signed-in session and the browser's history, so it is never rendered on the
// server; it is loaded as a separate bundle, only on /admin.
const AdminRouter = dynamic(() => import("./AdminRouter"), {
  ssr: false,
  loading: () => <div className="admin-loading">Loading…</div>,
});

export default function AdminRoot() {
  return <AdminRouter />;
}
