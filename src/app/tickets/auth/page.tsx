"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import UserTableByTenant from "../../components/user_list";

export default function Page() {
  const pathname = usePathname();

  const MenuItem = ({
    href,
    label,
  }: {
    href: string;
    label: string;
  }) => {
    const active = pathname === href;
    return (
      <Link
        href={href}
        className={[
          "flex items-center justify-between rounded-md border px-3 py-2 text-sm transition",
          active
            ? "border-sky-600 bg-sky-50 text-sky-700"
            : "border-gray-300 text-gray-700 hover:bg-sky-50 hover:text-sky-700",
        ].join(" ")}
      >
        <span>{label}</span>
        <svg
          className="h-4 w-4 opacity-70"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={2}
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-white">
      {/* 主要內容：左選單 / 右內容 */}
      <div className="mx-auto max-w-7xl px-6 py-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* 左側選單 */}
          <aside className="md:col-span-4 lg:col-span-3">
            <div className="rounded-lg border bg-white border-gray-200 p-4 shadow-sm">
              <h2 className="mb-3 text-base font-semibold text-gray-900">快速導覽</h2>
              <div className="space-y-3">
                <MenuItem href="/tickets" label="案件總攬" />
                <MenuItem href="/tickets/new" label="創建案件" />
                {/* 試用申請：暫定導到 /trial，你之後可換成實際路由 */}
                <MenuItem href="/auth" label="申請權限" />
              </div>
            </div>
          </aside>

          {/* 右側內容 */}
          <section className="md:col-span-8 lg:col-span-9">
            <div className="space-y-6">
              <UserTableByTenant />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
