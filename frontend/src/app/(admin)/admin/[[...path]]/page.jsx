import { connection } from "next/server";
import AdminRoot from "../AdminRoot";

/**
 * Every /admin address renders the same page; the admin's router picks the section. It renders
 * per request (connection()) so its scripts carry the request's Content-Security-Policy nonce.
 */
export default async function AdminPage() {
  await connection();
  return <AdminRoot />;
}
