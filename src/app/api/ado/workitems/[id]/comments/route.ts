import { NextRequest, NextResponse } from "next/server";

const ORG = process.env.ADO_ORG!;
const PROJECT = process.env.ADO_PROJECT!;
const PAT = process.env.ADO_PAT!;

function auth() {
  return "Basic " + Buffer.from(":" + PAT).toString("base64");
}

const API_VER = "7.1-preview.3";

// 取得留言
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    const url = `https://dev.azure.com/${encodeURIComponent(
      ORG
    )}/${encodeURIComponent(
      PROJECT
    )}/_apis/wit/workItems/${id}/comments?order=asc&api-version=${API_VER}`;

    const res = await fetch(url, {
      headers: { Authorization: auth() },
      cache: "no-store",
    });

    const j = await res.json();

    if (!res.ok) {
      console.error("ADO GET comments failed:", res.status, j);
      return NextResponse.json(j, { status: res.status });
    }

    // ADO 回傳格式
    const rawComments = Array.isArray(j.comments)
      ? j.comments
      : Array.isArray(j.value)
      ? j.value
      : [];

    const items =
      rawComments.map((c: any) => {
        const rawText = c.text || "";
        const html = rewriteAttachmentUrls(rawText);

        return {
          id: c.id ?? c.commentId,
          text: rawText,
          html,
          createdDate: c.createdDate || c.publishedDate,
          author:
            c.createdBy?.displayName ||
            c.createdBy?.uniqueName ||
            c.createdBy?.name ||
            "",
        };
      }) || [];

    return NextResponse.json({ items });
  } catch (err: any) {
    console.error("GET /comments error:", err);
    return NextResponse.json(
      { error: err?.message || String(err) },
      { status: 500 }
    );
  }
}

// 新增留言
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {

  // 將 proxy URL 還原成 ADO 原生 attachment URL
  function normalizeHtmlForAdo(html: string) {
    if (!html) return "";
    return html.replace(
      /src="\/api\/ado\/attachment-proxy\?url=([^"]+)"/g,
      (_match, encoded) => `src="${decodeURIComponent(encoded)}"`
    );
  }

  try {
    const { id } = params;
    const body = await req.json().catch(() => ({} as any));
    const rawText = String(body.text || "").trim();

    if (!rawText) {
      return NextResponse.json(
        { error: "text is required" },
        { status: 400 }
      );
    }

    // 核心：還原 HTML 裡的圖片 src
    const safeText = normalizeHtmlForAdo(rawText);

    const url = `https://dev.azure.com/${encodeURIComponent(
      ORG
    )}/${encodeURIComponent(
      PROJECT
    )}/_apis/wit/workItems/${id}/comments?api-version=${API_VER}`;

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: auth(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: safeText }),   // ← **這裡要換成 safeText**
    });

    const j = await res.json();

    if (!res.ok) {
      console.error("ADO POST comment failed:", res.status, j);
      return NextResponse.json(j, { status: res.status });
    }

    return NextResponse.json({ ok: true, id: j.id });
  } catch (err: any) {
    console.error("POST /comments error:", err);
    return NextResponse.json(
      { error: err?.message || String(err) },
      { status: 500 }
    );
  }
}

//取得ADO圖片HTML
function rewriteAttachmentUrls(text: string): string {
  if (!text) return "";
  // 把所有 ADO attachment 連結替換成 /api/ado/attachment-proxy?url=...
  return text.replace(
    /https:\/\/dev\.azure\.com\/[^"]+\/_apis\/wit\/attachments\/[^"]+/g,
    (match) => `/api/ado/attachment-proxy?url=${encodeURIComponent(match)}`
  );
}

// 還原成 ADO 原生 attachment URL
function normalizeHtmlForAdo(html: string) {
  if (!html) return "";
  return html.replace(
    /src="\/api\/ado\/attachment-proxy\?url=([^"]+)"/g,
    (_match, encoded) => `src="${decodeURIComponent(encoded)}"`
  );
}