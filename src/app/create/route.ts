import { NextRequest, NextResponse } from "next/server";

const ADO_API_VERSION = "7.1";
const BATCH_API_VERSION = "7.1-preview.1";

function b64(s: string) {
  return Buffer.from(s).toString("base64");
}

async function adoFetch(url: string, init?: RequestInit) {
  const pat = process.env.ADO_PAT || "";
  if (!pat) throw new Error("Missing env ADO_PAT");
  const auth = "Basic " + b64(`:${pat}`);
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: auth,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ADO ${res.status} ${res.statusText}: ${text}`);
  }
  return res.json();
}

async function adoWrite(url: string, ops: any[]) {
  const pat = process.env.ADO_PAT || "";
  if (!pat) throw new Error("Missing env ADO_PAT");

  const auth = "Basic " + b64(`:${pat}`);

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: auth,
      "Content-Type": "application/json-patch+json",
    },
    body: JSON.stringify(ops),
  });

  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`ADO ${res.status}: ${msg}`);
  }

  return res.json();
}

type Scope = "mine" | "org";
type StatusView = "active" | "all" | "closed";

const CLOSED_STATES = ["Closed", "Resolved", "Done"] as const;

function escapeWIQL(s: string) {
  return s.replace(/'/g, "''");
}

// 依條件產生 WIQL（顯式鎖定專案）
function buildWiql(where: {
  project: string;
  tenant?: string;
  currentUser?: string;
  scope?: Scope;
  keyword?: string;
  statusView?: StatusView;
  enforceTech?: boolean;
  service?: string;
  
}) {
  const clauses: string[] = [];
  const scope = where.scope ?? "org";

  // ✅ 鎖定 TeamProject
  clauses.push(`[System.TeamProject] = @project`);

  // 只撈 Technical Support（依你的欄位命名空間；同時嘗試 Custom. 與非命名空間）
 if (where.enforceTech) {
    clauses.push(
      `([Custom.SE_Ticket_Type] = 'Product Feedback' OR [SE_Ticket_Type] = 'Product Feedback')`
    );
  }

  if (where.tenant) {
    const t = escapeWIQL(where.tenant);
    clauses.push(
      `([Custom.SE_Subscription_Name] = '${t}' OR [SE_Subscription_Name] = '${t}')`
    );
  }

  if (where.scope === "mine" && where.currentUser) {
    // 用 CONTAINS 容忍顯示名/帳號差異
    clauses.push(
      `[System.CreatedBy] CONTAINS '${escapeWIQL(where.currentUser)}'`
    );
  }

  if (where.keyword) {
    const kw = escapeWIQL(where.keyword);
    const maybeId = Number(where.keyword);
    const idCond =
      !Number.isNaN(maybeId) && Number.isFinite(maybeId)
        ? ` OR [System.Id] = ${maybeId}`
        : "";
    clauses.push(`([System.Title] CONTAINS '${kw}'${idCond})`);
  }

  if (where.service) {
    const sv = escapeWIQL(where.service);
    clauses.push(
      `([Custom.FB_Service_Name] = '${sv}')`
    );
  }

  // 狀態條件
  if (where.statusView === "active") {
    clauses.push(
      `[System.State] NOT IN ('${CLOSED_STATES.join("','")}')`
    );
  } else if (where.statusView === "closed") {
    clauses.push(
      `[System.State] IN ('${CLOSED_STATES.join("','")}')`
    );
  }
  // statusView = all -> 不加條件

  const whereStr = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  return `
    SELECT [System.Id]
    FROM WorkItems
    ${whereStr}
    ORDER BY [System.ChangedDate] DESC
  `;
}

// 讀取Subscription小工具
function readTenantField(f: Record<string, any>) {
  const v = f["Custom.SE_Subscription_Name"] ?? f["SE_Subscription_Name"] ?? "";
  return (typeof v === "string" ? v : String(v || "")).trim();
}

// 將帶數字的優先權（例：1-Critical/2-High）正規化
function normalizePriority(
  raw: string | undefined
): "Low" | "Medium" | "High" | "Urgent" {
  if (!raw) return "Low";
  const v = raw.toLowerCase();
  if (v.includes("critical")) return "Urgent";
  if (v.includes("high")) return "High";
  if (v.includes("medium")) return "Medium";
  if (v.includes("low")) return "Low";
  return "Low";
}

function normalizeHtmlForAdo(html: string) {
  if (!html) return "";
  return html.replace(
    /src="\/api\/ado\/attachment-proxy\?url=([^"]+)"/g,
    (_match, encoded) => `src="${decodeURIComponent(encoded)}"`
  );
}

export async function GET(req: NextRequest) {
  try {
    const org = process.env.ADO_ORG;
    const project = process.env.ADO_PROJECT;
    if (!org || !project) throw new Error("Missing env ADO_ORG/ADO_PROJECT");

    const orgEnc = encodeURIComponent(org);
    const projEnc = encodeURIComponent(project);

    const { searchParams } = new URL(req.url);
    // 新增：是否只撈 Technical Support
    const onlyTechParam = searchParams.get("onlyTech");        // "1" 啟用
    const enforceTech =
      (onlyTechParam === "1") ||
      (String(process.env.ADO_ONLY_TECHNICAL || "").trim() === "1");
    const tenant = searchParams.get("tenant") || undefined;
    const scope = (searchParams.get("scope") as Scope) || "org";
    const keyword = (searchParams.get("keyword") || "").trim() || undefined;
    const currentUser = searchParams.get("currentUser") || undefined;
    const service = searchParams.get("service") || undefined;  // ⬅ 新增for service

    // 新增：前端若有傳 statusView（active|all|closed）就用它；
    // 相容舊參數 exclude（逗號分隔），若有傳且 statusView 未提供，則當作 active。
    let statusView = (searchParams.get("statusView") as StatusView) || undefined;
    if (!statusView) {
      const excludeParam = (searchParams.get("exclude") || "").trim();
      if (excludeParam) statusView = "active";
    }

    // 1) WIQL 取回符合條件的 ID（專案路徑 + 顯式 TeamProject 限制）
    const wiql = buildWiql({
      project,
      tenant,
      scope,
      keyword,
      currentUser,
      statusView,
      enforceTech,
      service,
    });

    const wiqlUrl = `https://dev.azure.com/${orgEnc}/${projEnc}/_apis/wit/wiql?api-version=${ADO_API_VERSION}`;
    const wiqlJson = await adoFetch(wiqlUrl, {
      method: "POST",
      body: JSON.stringify({ query: wiql }),
    });

    const ids: number[] = (wiqlJson.workItems || []).map((w: any) => w.id);
    if (!ids.length) {
      return NextResponse.json({ items: [], tenants: [] });
    }

    // 2) 批次讀取必要欄位（含 TeamProject 以便二次過濾）
    const batchUrl = `https://dev.azure.com/${orgEnc}/_apis/wit/workitemsbatch?api-version=${BATCH_API_VERSION}`;
    const fields = [
      "System.Id",
      "System.Title",
      "System.State",
      "System.WorkItemType",
      "System.CreatedDate",
      "System.ChangedDate",
      "System.TeamProject",
      "System.CreatedBy",
      // 自訂欄位（存在則回傳，不在也不會壞）
      "Custom.SE_Ticket_Priority",
      "SE_Ticket_Priority",
      "Custom.SE_Subscription_Name",
      "SE_Subscription_Name",
      "Custom.FB_Service_Name",
      "Custom.SE_Ticket_From_Name",
    ];

    const take = 200;
    const chunks: number[][] = [];
    for (let i = 0; i < ids.length; i += take) chunks.push(ids.slice(i, i + take));

    const allItems: any[] = [];
    for (const part of chunks) {
      const body = { ids: part, fields, errorPolicy: "Omit" as const };
      const batch = await adoFetch(batchUrl, { method: "POST", body: JSON.stringify(body) });
      allItems.push(...(batch.value || []));
    }

    // 3) 二次保險：只留本專案
    const items = allItems
      .filter((w) => w?.fields?.["System.TeamProject"] === project)
      .map((w) => {
        const f = w.fields || {};

        const createdBy =
          typeof f["System.CreatedBy"] === "string"
            ? f["System.CreatedBy"]
            : f["System.CreatedBy"]?.displayName ||
              f["System.CreatedBy"]?.uniqueName ||
              "";

        const priorityRaw =
          f["Custom.SE_Ticket_Priority"] ?? f["SE_Ticket_Priority"];

        const tenantVal = readTenantField(f);  // 仍然讀出來給前端用（如果要）

        return {
          id: String(f["System.Id"] ?? w.id),
          priority: normalizePriority(priorityRaw),
          title: f["System.Title"] || "",
          description: f["System.Description"] || "",
          status: f["System.State"] || "Open",
          workItemType: f["System.WorkItemType"] || "",
          createdAt: f["System.CreatedDate"] || "",
          updatedAt: f["System.ChangedDate"] || "",
          tenant: tenantVal,
          createdBy,
          project: f["System.TeamProject"],
          service: f["Custom.FB_Service_Name"] ?? "",
          fromName: f["Custom.SE_Ticket_From_Name"] || "",
        };
      });

    // tenants 下拉
    const tenants = Array.from(new Set(items.map((i) => i.tenant).filter(Boolean)))
      .sort()
      .map((x) => ({ value: x, label: x }));

    return NextResponse.json({ items, tenants });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || String(err) }, { status: 500 });
  }
}

// POST建立workitem
export async function POST(req: NextRequest) {
  try {
    const org = process.env.ADO_ORG!;
    const project = process.env.ADO_PROJECT!;
    const orgEnc = encodeURIComponent(org);
    const projEnc = encodeURIComponent(project);

    const body = await req.json();  

    // 你前端送來的欄位
    const {
      category,
      priority,
      subject,
      product,
      casetype,
      message,
      fromName,
      firstName,
      lastName,
      company,
      phone,
      email,
    } = body;

    // Azure DevOps WorkItem API
    const ALLOWED_TYPES = ["Bug and Quality", "Requirement"] as const;

    const fallbackType = "Bug and Quality"

    const wiType = ALLOWED_TYPES.includes(casetype) ? casetype : fallbackType;

    const url = `https://dev.azure.com/${orgEnc}/${projEnc}/_apis/wit/workitems/$${encodeURIComponent(wiType)}?api-version=7.1`;

    const safePriority = priority && priority.trim() ? priority : "3-Medium";

    // 先把 message 裡的 proxy src 還原成 ADO attachment URL
    const safeMessage = normalizeHtmlForAdo(message || "");

    // Patch 欄位 (依你 ADO 欄位實際名稱修改)
    const patchDoc = [
      { op: "add", path: "/fields/System.Title", value: subject },
      { op: "add", path: "/fields/System.Description", value: safeMessage },
      { op: "add", path: "/fields/Custom.SE_Ticket_Type", value: category },
      { op: "add", path: "/fields/Custom.SE_Ticket_Priority", value: safePriority },
      { op: "add", path: "/fields/Custom.FB_Service_Name", value: product },
      //{ op: "add", path: "/fields/System.SE_Ticket_Case_Type", value: casetype },
      //{ op: "add", path: "/fields/Custom.SE_Ticket_Contact_FirstName", value: firstName },
      //{ op: "add", path: "/fields/Custom.SE_Ticket_Contact_LastName", value: lastName },
      //{ op: "add", path: "/fields/Custom.SE_Ticket_Contact_Company", value: company },
      //{ op: "add", path: "/fields/Custom.SE_Ticket_Contact_Phone", value: phone },
      //{ op: "add", path: "/fields/Custom.SE_Ticket_Contact_Email", value: email },
    ];

    // ✅ 只有 fromName 有值時才寫入 ADO 欄位
    if (fromName && fromName.trim() !== "") {
      patchDoc.push({
        op: "add",
        path: "/fields/Custom.SE_Ticket_From_Name",
        value: fromName.trim(),
      });
    }

    // 呼叫 ADO 建立 WorkItem
    const wi = await adoWrite(url, patchDoc);

    // 回傳 WorkItem ID 給前端
    return NextResponse.json(
      { id: wi.id, url: wi.url },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("建立工單失敗:", err);
    return NextResponse.json(
      { error: err?.message || String(err) },
      { status: 500 }
    );
  }
}