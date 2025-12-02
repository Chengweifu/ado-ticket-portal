"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function HomePage() {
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
      {/* 頂部 Banner（沿用你在 new 頁的風格；若想改成純色，可改為背景色區塊） */}
      <div
        className="w-full bg-center bg-no-repeat h-40 md:h-56 lg:h-64"
        style={{
          backgroundImage: "url(/images/contact-us_tech-support_banner.webp)",
          backgroundSize: "conver", 
        }}
      >
        <div className="mx-auto w-full max-w-7xl px-6 py-6 md:py-10">
          <h1 className="text-3xl font-extrabold text-black">技術支援案件管理中心</h1>
          <p className="mt-2 text-black/90">
            Technical Support Case Management Center, TSCMC
          </p>
          <p className="mt-2 text-black/90">
            在這裡建立、瀏覽與追蹤您的技術支持請求；需要幫忙時，我們隨時支援。
          </p>
        </div>
      </div>

      {/* 主要內容：左選單 / 右內容 */}
      <div className="mx-auto max-w-7xl px-6 py-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* 左側選單 */}
          <aside className="md:col-span-4 lg:col-span-3">
            <div className="rounded-lg border bg-white p-4 shadow-lg">
              <h2 className="mb-3 text-base font-semibold text-gray-900">快速導覽</h2>
              <div className="space-y-3">
                <MenuItem href="/tickets" label="案件總攬" />
                <MenuItem href="/tickets/new" label="新建案件" />
                {/* 試用申請：暫定導到 /trial，你之後可換成實際路由 */}
                <MenuItem href="/accessright" label="申請權限" />
              </div>
            </div>
          </aside>

          {/* 右側內容 */}
          <section className="md:col-span-8 lg:col-span-9">
            <div className="space-y-6">
              {/* 歡迎卡片 */}
              <div className="rounded-lg border bg-white p-6 shadow-sm">
                <h3 className="text-lg font-semibold text-gray-900">歡迎來到WISE-Edge技術支援案件管理中心</h3>
                <p className="mt-2 text-sm text-gray-600">
                  您可以於左側選單快速前往查看所有技術支持請求案件、建立新的案件，或提出查看案件提交權限。
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link
                    href="/tickets/new"
                    className="rounded-md bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
                  >
                    立即建立案件
                  </Link>
                  <Link
                    href="/tickets"
                    className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-sky-50"
                  >
                    查看案件總攬
                  </Link>
                </div>
              </div>

              {/* 功能捷徑卡片 */}
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="rounded-lg border bg-white p-6 shadow-sm">
                  <h4 className="text-base font-semibold text-gray-900">案件總攬</h4>
                  <Link
                    href="/tickets/new" // ✅ 延用原本快速導覽的連結
                    className="inline-flex items-center rounded-md bg-sky-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-sky-700"
                  >
                    新建案件
                  </Link>
                  <p className="mt-2 text-sm text-gray-600">
                    篩選、搜尋與追蹤歷史案件狀態，掌握最新回覆。
                  </p>
                  <div className="mt-3">
                    <Link
                      href="/tickets"
                      className="text-sm font-medium text-sky-700 hover:underline"
                    >
                      前往案件列表 →
                    </Link>
                  </div>
                </div>

                <div className="rounded-lg border bg-white p-6 shadow-sm">
                  <h4 className="text-base font-semibold text-gray-900">提交權限</h4>
                  <p className="mt-2 text-sm text-gray-600">
                    查看組織提交權限清單？如需增減提交權限清單, 請直接提交案件。
                  </p>
                  <div className="mt-3">
                    <Link
                      href="/trial"
                      className="text-sm font-medium text-sky-700 hover:underline"
                    >
                      前往提交權限 →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
