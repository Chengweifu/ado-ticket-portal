"use client";

import Link from "next/link";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import WorkItemDrawer from "./workitemdrawer";

/* ---------- 型別 ---------- */
type Ticket = {
  id: string;
  title: string;
  status: "Open" | "In Progress" | "Pending" | "Resolved" | "Closed" | string;
  createdAt: string;
  updatedAt: string;
  service?: string; // 統一顯示用的服務名稱 (FB_Service_Name)
  tenant?: string; // 原本的租戶 / 客戶名稱，保留不用顯示
  createdBy: string;
};

type Scope = "mine" | "org";
type StatusView = "active" | "all" | "closed";

/* ---------- 常數 ---------- */
const SCOPES = [
  { label: "組織全部", value: "org" },
  { label: "只看我建立的", value: "mine" },
];

/* ---------- Utils：從 raw item 取出 service ---------- */
// ⬇️ 如果你確定後端欄位叫什麼，可以直接鎖定那個名稱
function extractService(raw: any): string {
  const f = raw?.fields;
  return (
    f?.FB_Service_Name ||
    f?.["Custom.FB_Service_Name"] ||
    f?.fb_Service_Name ||
    f?.fbServiceName ||
    raw?.service ||
    ""
  );
}

/* 從 raw data.items 轉成我們要用的 Ticket 陣列，並把 service 塞好 */
function normalizeItems(rawData: any): Ticket[] {
  const items = Array.isArray(rawData?.items) ? rawData.items : [];

  return items.map((it: any) => ({
    ...it,
    service: extractService(it),
  }));
}

/* 從 items 裡整理出服務清單，用來畫下拉選單 */
function buildServiceOptions(items: Ticket[]): Array<{ value: string; label: string }> {
  const map = new Map<string, string>();
  for (const it of items) {
    const s = (it.service || "").trim();
    if (!s) continue;
    if (!map.has(s)) map.set(s, s);
  }
  return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
}

export default function CaseList() {
  const currentUser = "Tony.Fu"; // TODO: 從登入狀態帶入
  const [openId, setOpenId] = useState<string | null>(null);

  // UI 篩選器（尚未套用到 server）
  const [statusView, setStatusView] = useState<StatusView>("active");
  const [service, setService] = useState<string>(""); // 服務 filter
  const [scope, setScope] = useState<Scope>("org");
  const [keyword, setKeyword] = useState(""); // 輸入框中的 keyword

  // 已套用的後端查詢條件（點「更新」後同步）
  const [appliedService, setAppliedService] = useState<string>("");
  const [appliedScope, setAppliedScope] = useState<Scope>("org");
  const [appliedStatusView, setAppliedStatusView] =
    useState<StatusView>("active");
  const [appliedKeyword, setAppliedKeyword] = useState<string>("");

  // 資料
  const [services, setServices] = useState<
    Array<{ value: string; label: string }>
  >([]); // 下拉清單用的服務清單
  const [rows, setRows] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 分頁
  const pageSize = 10;
  const [page, setPage] = useState(1);

  // 用目前「已套用」條件重抓列表（結案 / 回覆完回來用）
  const reloadWithApplied = useCallback(async () => {
    const qs = new URLSearchParams();
    if (appliedService) qs.set("service", appliedService);
    qs.set("scope", appliedScope);
    if (appliedKeyword) qs.set("keyword", appliedKeyword);
    qs.set("currentUser", currentUser);
    qs.set("statusView", appliedStatusView);

    const res = await fetch(`/create?${qs.toString()}`, {
      cache: "no-store",
    });
    const data = await res.json();

    const normalized = normalizeItems(data);
    setRows(normalized);
  }, [
    appliedService,
    appliedScope,
    appliedKeyword,
    appliedStatusView,
    currentUser,
  ]);

  // 首次載入：抓全部資料（org 範圍）
  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setError(null);

        const qs = new URLSearchParams({ scope: "org", currentUser });
        const res = await fetch(`/create?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Load failed");

        const normalized = normalizeItems(data);
        setRows(normalized);

        const options = buildServiceOptions(normalized);
        setServices([{ value: "", label: "全部服務" }, ...options]);

        // 預設為「全部」
        setService("");
        setAppliedService("");
        setAppliedScope("org");
        setAppliedKeyword("");
        setAppliedStatusView("active");
        setPage(1);
      } catch (e: any) {
        setError(e?.message || String(e));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [currentUser]);

  // 點「更新」→ 交給 server 主要篩選（服務 / 範圍 / 關鍵字 / 狀態）
  const applyFilters = async () => {
    try {
      setLoading(true);
      setError(null);

      const qs = new URLSearchParams();
      if (service) qs.set("service", service);
      qs.set("scope", scope);

      const normalizedKeyword = normalizeKeyword(keyword);
      if (normalizedKeyword) qs.set("keyword", normalizedKeyword);

      qs.set("currentUser", currentUser);
      qs.set("statusView", statusView);

      const res = await fetch(`/create?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Load failed");

      const normalized = normalizeItems(data);
      setRows(normalized);

      const options = buildServiceOptions(normalized);
      setServices([{ value: "", label: "全部服務" }, ...options]);

      // 固定「已套用」條件 —— 這邊也用 normalizedKeyword
      setAppliedService(service);
      setAppliedScope(scope);
      setAppliedKeyword(normalizedKeyword);
      setAppliedStatusView(statusView);

      setPage(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  // 前端補充過濾：狀態（Active/All/Closed）、關鍵字二次過濾（id/title/status）
  const filtered = useMemo(() => {
    let list = [...rows];

    // 根據「已套用」的狀態做過濾
    if (appliedStatusView === "active") {
      list = list.filter((t) => !isClosedLike(t.status));
    } else if (appliedStatusView === "closed") {
      list = list.filter((t) => isClosedLike(t.status));
    }

    // 關鍵字二次過濾
    const kw = appliedKeyword.trim().toLowerCase();
    if (kw) {
      list = list.filter(
        (t) =>
          t.id.toLowerCase().includes(kw) ||
          String(t.title || "").toLowerCase().includes(kw) ||
          String(t.status || "").toLowerCase().includes(kw)
      );
    }

    // 範圍 mine（我所建立的）
    if (appliedScope === "mine") {
      list = list.filter(
        (t) =>
          (t.createdBy || "").toLowerCase() === currentUser.toLowerCase()
      );
    }

    return list;
  }, [rows, appliedStatusView, appliedKeyword, appliedScope, currentUser]);

  // 分頁計算
  const {
    totalPages,
    start,
    end,
    pageRows,
    windowStart,
    windowEnd,
    pageNumbers,
  } = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const start = Math.min((page - 1) * pageSize, (totalPages - 1) * pageSize);
    const end = start + pageSize;
    const pageRows = filtered.slice(start, end);

    const windowSize = 5;
    const windowStart = Math.max(
      1,
      Math.min(page - 2, totalPages - windowSize + 1)
    );
    const windowEnd = Math.min(totalPages, windowStart + windowSize - 1);
    const pageNumbers = Array.from(
      { length: windowEnd - windowStart + 1 },
      (_, i) => windowStart + i
    );

    return {
      totalPages,
      start,
      end,
      pageRows,
      windowStart,
      windowEnd,
      pageNumbers,
    };
  }, [filtered, page]);

  // 當 statusView 改變時，回到第一頁
  useEffect(() => {
    setPage(1);
  }, [statusView]);

  return (
    <section className="w-full rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      {/* 🔁 這裡做「列表 / 詳細」二選一 */}
      {openId ? (
        <WorkItemDrawer
          id={String(openId)}
          onClose={() => setOpenId(null)}
          onUpdated={async () => {
            await reloadWithApplied(); // 結案或回覆後重抓列表
            setOpenId(null);           // 回到列表
          }}
        />
      ) : (
        <>
      <header className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-800">案件總覽</h2>
        {loading && <span className="text-sm text-gray-500">載入中…</span>}
        <Link
          href="/tickets/new"
          className="inline-flex items-center rounded-md bg-sky-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-sky-700"
        >
          新建案件
        </Link>
      </header>

      
      
          {/* 篩選列 */}
          <div className="mb-4 grid gap-4 md:grid-cols-3 lg:grid-cols-4">
            {/* 服務（FB_Service_Name） */}
            <div className="md:col-span-1">
              <label className="mb-1 block text-sm font-medium text-gray-700">
                服務
              </label>
              <select
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={service}
                onChange={(e) => setService(e.target.value)}
              >
                {services.map((s) => (
                  <option key={s.value || "all"} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 狀態篩選 */}
            <div className="md:col-span-1">
              <label className="mb-1 block text-sm font-medium text-gray-700">
                狀態搜尋
              </label>
              <select
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={statusView}
                onChange={(e) =>
                  setStatusView(e.target.value as StatusView)
                }
              >
                <option value="active">Opened</option>
                <option value="all">All</option>
                <option value="closed">Closed</option>
              </select>
            </div>

            {/* 查看範圍 */}
            <div className="md:col-span-1">
              <label className="mb-1 block text-sm font-medium text-gray-700">
                查看範圍
              </label>
              <select
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={scope}
                onChange={(e) =>
                  setScope(e.target.value as Scope)
                }
              >
                {SCOPES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 搜尋列 */}
            <div className="md:col-span-1 lg:col-span-2">
              <label className="mb-1 block text-sm font-medium text-gray-700">
                以關鍵字或案件 ID 搜尋
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="輸入關鍵字或 SE-xxxxx"
                  className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") applyFilters();
                  }}
                />
                <button
                  type="button"
                  onClick={applyFilters}
                  disabled={loading}
                  className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
                >
                  更新
                </button>
              </div>
            </div>
          </div>

          {/* 錯誤狀態 */}
          {error && (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* 表格 */}
          <div className="overflow-auto rounded-xl border border-gray-200">
            <table className="min-w-full table-fixed divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <Th className="w-32">ID</Th>
                  <Th className="w-40">服務</Th>
                  <Th className="w-[520px]">案件主題</Th>
                  <Th className="w-32">狀態</Th>
                  <Th className="w-40">創建日期</Th>
                  <Th className="w-40">更新日期</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pageRows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => setOpenId(row.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ")
                        setOpenId(row.id);
                    }}
                    className="cursor-pointer align-top transition-colors hover:bg-blue-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                    role="button"
                    tabIndex={0}
                  >
                    <Td mono className="w-32">
                      {row.id}
                    </Td>
                    {/* 服務：顯示 FB_Service_Name */}
                    <Td className="w-40">{row.service ?? ""}</Td>
                    {/* 表格固定寬度 + 標題自動換行 */}
                    <Td className="w-[520px] whitespace-normal break-words break-all">
                      {row.title}
                    </Td>
                    <Td className="w-32">{String(row.status)}</Td>
                    <Td className="w-40">{formatDateTime(row.createdAt)}</Td>
                    <Td className="w-40">{formatDateTime(row.updatedAt)}</Td>
                  </tr>
                ))}
                {!pageRows.length && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-gray-500"
                    >
                      沒有符合條件的資料
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* 分頁控制 */}
            <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-gray-600">
                顯示第{" "}
                <span className="font-medium">
                  {filtered.length ? start + 1 : 0}
                </span>
                –
                <span className="font-medium">
                  {Math.min(end, filtered.length)}
                </span>{" "}
                筆，共{" "}
                <span className="font-medium">{filtered.length}</span> 筆
              </div>

              <nav className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
                >
                  Previous
                </button>

                {windowStart > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setPage(1)}
                      className={`rounded-md border px-3 py-1.5 text-sm ${
                        page === 1
                          ? "border-blue-600 bg-blue-600 text-white"
                          : ""
                      }`}
                    >
                      1
                    </button>
                    {windowStart > 2 && (
                      <span className="px-1 text-gray-500">…</span>
                    )}
                  </>
                )}

                {pageNumbers.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPage(n)}
                    className={`rounded-md border px-3 py-1.5 text-sm ${
                      n === page
                        ? "border-blue-600 bg-blue-600 text-white"
                        : ""
                    }`}
                    aria-current={n === page ? "page" : undefined}
                  >
                    {n}
                  </button>
                ))}

                {windowEnd < totalPages && (
                  <>
                    {windowEnd < totalPages - 1 && (
                      <span className="px-1 text-gray-500">…</span>
                    )}
                    <button
                      type="button"
                      onClick={() => setPage(totalPages)}
                      className={`rounded-md border px-3 py-1.5 text-sm ${
                        page === totalPages
                          ? "border-blue-600 bg-blue-600 text-white"
                          : ""
                      }`}
                    >
                      {totalPages}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={page === totalPages}
                  className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
                >
                  Next
                </button>
              </nav>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/* ---------- 小元件與工具 ---------- */
function Th(
  props: React.HTMLAttributes<HTMLTableCellElement> & {
    children: React.ReactNode;
  }
) {
  const { className, children, ...rest } = props;
  return (
    <th
      className={[
        "px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600",
        className || "",
      ].join(" ")}
      {...rest}
    >
      {children}
    </th>
  );
}

function Td(
  props: React.HTMLAttributes<HTMLTableCellElement> & {
    children: React.ReactNode;
    mono?: boolean;
  }
) {
  const { className, children, mono, ...rest } = props;
  return (
    <td
      className={[
        "px-4 py-3 text-gray-800 align-top",
        mono ? "font-mono" : "",
        className || "",
      ].join(" ")}
      {...rest}
    >
      {children}
    </td>
  );
}

function formatDateTime(s?: string) {
  if (!s) return "";
  try {
    const d = new Date(s);
    if (isNaN(d.getTime())) return s;
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
      d.getDate()
    )} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return s;
  }
}

// 「Closed/All 沒有資料」的判斷
function isClosedLike(status?: string) {
  if (!status) return false;
  const s = status.trim().toLowerCase();
  const closedWords = ["closed", "resolved", "done", "已關閉", "已解決", "結案"];
  return closedWords.some((w) => s.includes(w.toLowerCase()));
}

// 搜尋優化
function normalizeKeyword(input: string) {
  const raw = input.trim();
  if (!raw) return "";

  // 如果是 SE-123、SE_123 之類 → 抓出數字部分
  const m = raw.match(/^SE[-_]?(\d+)$/i);
  if (m) {
    return m[1]; // 回傳 "123"
  }

  // 純數字直接給後端當 Id 也 OK
  if (/^\d+$/.test(raw)) {
    return raw;
  }

  // 其他情況就當關鍵字
  return raw;
}