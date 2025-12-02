import { NextRequest, NextResponse } from "next/server";

const ORG = process.env.ADO_ORG!;
const PAT = process.env.ADO_PAT!;

function auth() {
  return "Basic " + Buffer.from(":" + PAT).toString("base64");
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { id } = params;
  const url = `https://dev.azure.com/${encodeURIComponent(ORG)}/_apis/wit/workitems/${id}?api-version=7.1`;
  const res = await fetch(url, { headers: { Authorization: auth() }, cache: "no-store" });
  const j = await res.json();
  if (!res.ok) return NextResponse.json(j, { status: res.status });

  const f = j.fields || {};
  const assignedTo = typeof f["System.AssignedTo"] === "string"
    ? f["System.AssignedTo"]
    : f["System.AssignedTo"]?.displayName || f["System.AssignedTo"]?.uniqueName || "";

  return NextResponse.json({
    id: String(f["System.Id"] ?? id),
    title: f["System.Title"] || "",
    status: f["System.State"] || "",
    workItemType: f["System.WorkItemType"] || "",
    createdAt: f["System.CreatedDate"] || "",
    updatedAt: f["System.ChangedDate"] || "",
    createdBy: f["System.CreatedBy"]?.displayName || f["System.CreatedBy"]?.uniqueName || "",
    assignedTo,
    priority: (f["Custom.SE_Ticket_Priority"] ?? f["SE_Ticket_Priority"] ?? "") as string,
    tenant: (f["Custom.SE_Subscription_Name"] ?? f["SE_Subscription_Name"] ?? "") as string,
    service: f["Custom.FB_Service_Name"] ?? "",
    description: f["System.Description"] || "",
    fromName: f["Custom.SE_Ticket_From_Name"] || "",
  });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { id } = params;
  const body = await req.json().catch(() => ({}));
  if (body?.action !== "close") {
    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  }
  const url = `https://dev.azure.com/${encodeURIComponent(ORG)}/_apis/wit/workitems/${id}?api-version=7.1`;
  const patch = [{ op: "add", path: "/fields/System.State", value: "Closed" as const }];
  const res = await fetch(url, {
    method: "PATCH",
    headers: { Authorization: auth(), "Content-Type": "application/json-patch+json" },
    body: JSON.stringify(patch),
  });
  const j = await res.json();
  if (!res.ok) return NextResponse.json(j, { status: res.status });
  return NextResponse.json({ ok: true });
}
