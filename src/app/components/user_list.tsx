"use client";
import { useMemo, useState } from "react";

// --- Types ---
type UserRow = {
  id: string; // User ID
  user: string; // Name
  mail: string; // Account (email)
  status: "Active" | "Inactive";
  tenant: string;
};

// --- Tenants (含「全部」) ---
const TENANTS = [
  { value: "WISE-Edge / Demo Org", label: "WISE-Edge / Demo Org" },
  { value: "WISE-Edge / MFG A", label: "WISE-Edge / MFG A" },
  { value: "WISE-Edge / Energy Lab", label: "WISE-Edge / Energy Lab" },
];

// --- 模擬資料 ---
const MOCK_TICKETS: UserRow[] = [
  {
    id: "0001",
    user: "Tony",
    mail: "tony@mail.com",
    status: "Active",
    tenant: "WISE-Edge / Demo Org",
  },
  {
    id: "0002",
    user: "Mary",
    mail: "mary@mail.com",
    status: "Active",
    tenant: "WISE-Edge / MFG A",
  },
  {
    id: "0003",
    user: "Tom",
    mail: "tom@mail.com",
    status: "Inactive",
    tenant: "WISE-Edge / Demo Org",
  },
  {
    id: "0004",
    user: "Susan",
    mail: "susan@mail.com",
    status: "Active",
    tenant: "WISE-Edge / MFG A",
  },
];

// --- 小元件：狀態 Badge ---
function StatusBadge({ status }: { status: UserRow["status"] }) {
  const base =
    "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium";
  const cls =
    status === "Active"
      ? "bg-green-100 text-green-800 ring-1 ring-inset ring-green-200"
      : "bg-gray-100 text-gray-700 ring-1 ring-inset ring-gray-200";
  const dot =
    status === "Active"
      ? "bg-green-500"
      : "bg-gray-400";
  return (
    <span className={`${base} ${cls}`}>
      <span className={`mr-1 h-1.5 w-1.5 rounded-full ${dot}`}></span>
      {status}
    </span>
  );
}

// --- 主元件 ---
export default function UserTableByTenant() {
  const [tenant, setTenant] = useState<string>(TENANTS[0].value);

  const filtered = useMemo(() => {
    if (tenant === "all") return MOCK_TICKETS;
    return MOCK_TICKETS.filter((r) => r.tenant === tenant);
  }, [tenant]);

  return (
    <div className="min-h-screen w-full bg-white p-6">
      {/* Header */}
      <div className="mx-auto max-w-5xl">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
          創建案件權限用戶列表
        </h1>
        {/* Filters */}
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-3">
          <label className="text-sm font-medium text-gray-700">選擇租戶</label>
          <select
            className="h-10 min-w-[260px] rounded-xl border border-gray-300 bg-white px-3 text-sm shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            value={tenant}
            onChange={(e) => setTenant(e.target.value)}
          >
            {TENANTS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <div className="ml-auto text-sm text-gray-500">
            共 <span className="font-semibold text-gray-700">{filtered.length}</span> 筆
          </div>
        </div>

        {/* Table Card */}
        <div className="mt-5 overflow-hidden rounded-2xl border border-gray-200 shadow-sm">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">
                  User ID
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">
                  Name
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">
                  Account
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-sm text-gray-500">
                    沒有符合條件的資料
                  </td>
                </tr>
              )}
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-gray-50/60">
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-900">
                    {row.id}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                    {row.user}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-blue-600">
                    <a href={`mailto:${row.mail}`} className="underline-offset-2 hover:underline">
                      {row.mail}
                    </a>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm">
                    <StatusBadge status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footnote */}
        <div className="mt-3 text-xs text-gray-500">
          欄位：User ID, Name, Account, Status
        </div>
      </div>
    </div>
  );
}
