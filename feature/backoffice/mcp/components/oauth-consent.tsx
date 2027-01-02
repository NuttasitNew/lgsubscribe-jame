"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { approveOAuth, denyOAuth } from "../server/approve-oauth.action";

/**
 * Consent card for an MCP client asking to use the SEO article back office.
 * @invariant the page already checked the session and seo.manage; both actions check again on the server
 */
export function OAuthConsent({
  params,
  clientName,
  redirectHost,
  accountName,
}: {
  params: Record<string, string | undefined>;
  clientName: string;
  redirectHost: string;
  accountName: string;
}) {
  const [pending, start] = useTransition();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const busy = pending || leaving;

  const decide = (action: typeof approveOAuth) =>
    start(async () => {
      setError("");
      const result = await action(params);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setLeaving(true);
      window.location.assign(result.redirectTo);
    });

  return (
    <section className="w-full max-w-md rounded-2xl border border-[#d4d7da] bg-white p-6 sm:p-8">
      <div className="mb-5 flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-[#c4142e] font-bold text-white">LG</span>
        <div>
          <h1 className="text-lg font-semibold">อนุญาตให้ &quot;{clientName}&quot; จัดการบทความ SEO?</h1>
          <p className="text-sm text-[#74797e]">
            ส่งกลับไปที่ <span className="font-mono text-[#1d1f22]">{redirectHost}</span>
          </p>
        </div>
      </div>
      <div className="space-y-2 rounded-lg border border-[#e3e5e7] bg-[#f6f7f8] p-3 text-sm">
        <p>
          แอปนี้จะทำงานในนามบัญชี <span className="font-medium">{accountName}</span> ผ่าน MCP:
        </p>
        <ul className="list-disc space-y-1 pl-5 text-[#4a4f54]">
          <li>อ่านบทความ คีย์เวิร์ด และข้อมูลสินค้าที่ใช้เขียนบทความ</li>
          <li>สร้างและแก้ไขร่างบทความ ตั้งแหล่งอ้างอิง</li>
          <li>เผยแพร่ ถอนการเผยแพร่ ปัดตก หรือลบบทความ</li>
        </ul>
        <p className="text-xs text-[#74797e]">การเชื่อมต่อหมดอายุเองถ้าไม่ได้ใช้ 60 วัน หรือถอดสิทธิ์ seo.manage ของบัญชีนี้เพื่อตัดทันที</p>
      </div>
      <p className="mt-4 text-xs text-[#74797e]">
        ถ้าไม่ได้เป็นคนกดเชื่อมเอง หรือไม่รู้จักที่อยู่ข้างบน ให้กด &quot;ไม่อนุญาต&quot;
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" disabled={busy} onClick={() => decide(denyOAuth)}>
          ไม่อนุญาต
        </Button>
        <Button disabled={busy} onClick={() => decide(approveOAuth)}>
          {busy ? "กำลังส่งกลับ…" : "อนุญาต"}
        </Button>
      </div>
    </section>
  );
}
