"use client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import AdminApp from "@/admin/AdminApp";

/** The admin's own client-side routes, all under /admin. */
export default function AdminRouter() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/admin/*" element={<AdminApp />} />
      </Routes>
    </BrowserRouter>
  );
}
