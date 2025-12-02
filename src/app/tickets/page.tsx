"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import RightPanel from "../components/case_list";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-7xl px-6 py-10">
        {/* 單欄佈局，讓案件列表吃滿寬度 */}
        <section className="space-y-6">
          <div className="space-y-6">
            <RightPanel />
          </div>
        </section>
      </div>
    </div>
  );
}
