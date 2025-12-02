import { NextRequest, NextResponse } from "next/server";

const ORG = process.env.ADO_ORG!;
const PAT = process.env.ADO_PAT!;

function auth() {
  return "Basic " + Buffer.from(":" + PAT).toString("base64");
}

const API_VER = "7.1-preview.3";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const target = searchParams.get("url");

    if (!target) {
      return NextResponse.json({ error: "url is required" }, { status: 400 });
    }

    // 直接用 PAT 去幫你抓 ADO 的附件
    const res = await fetch(target, {
      headers: {
        Authorization: auth(),
      },
    });

    if (!res.ok) {
      const text = await res.text();
      console.error("Proxy attachment failed:", res.status, text);
      return new NextResponse(text, { status: res.status });
    }

    const contentType = res.headers.get("content-type") ?? "application/octet-stream";
    const buffer = await res.arrayBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        // inline 方式顯示圖片
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err: any) {
    console.error("GET /attachment-proxy error:", err);
    return NextResponse.json(
      { error: err?.message || String(err) },
      { status: 500 }
    );
  }
}
