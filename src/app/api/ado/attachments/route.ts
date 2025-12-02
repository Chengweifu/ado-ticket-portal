import { NextRequest, NextResponse } from "next/server";

const ORG = process.env.ADO_ORG!;
const PROJECT = process.env.ADO_PROJECT!;
const PAT = process.env.ADO_PAT!;

function auth() {
  return "Basic " + Buffer.from(":" + PAT).toString("base64");
}

const API_VER = "7.1-preview.3";

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");

    // 從 FormData 取得不到檔案，或不是有 arrayBuffer 的物件，就視為錯誤
    if (!file || typeof (file as any).arrayBuffer !== "function") {
      return NextResponse.json(
        { error: "file is required" },
        { status: 400 }
      );
    }

    const blob = file as Blob;
    const arrayBuf = await blob.arrayBuffer();

    // 處理檔名：剪貼簿貼上的圖片有可能沒有 name
    const rawName =
      (file as any).name && typeof (file as any).name === "string"
        ? (file as any).name
        : "clipboard-image.png";

    const fileName = encodeURIComponent(rawName);

    // 1) 上傳到 ADO attachments
    const adoUrl = `https://dev.azure.com/${encodeURIComponent(
      ORG
    )}/${encodeURIComponent(
      PROJECT
    )}/_apis/wit/attachments?fileName=${fileName}&api-version=${API_VER}`;

    const adoRes = await fetch(adoUrl, {
      method: "POST",
      headers: {
        Authorization: auth(),
        "Content-Type": "application/octet-stream",
      },
      body: Buffer.from(arrayBuf),
    });

    const j = await adoRes.json();

    if (!adoRes.ok) {
      console.error("ADO upload attachment failed:", adoRes.status, j);
      return NextResponse.json(j, { status: adoRes.status });
    }

    const originalUrl = j.url as string;

    // 2) 組 proxy url（避免 dev.azure.com 登入問題）
    const proxyUrl = `/api/ado/attachment-proxy?url=${encodeURIComponent(
      originalUrl
    )}`;

    // 🔴 這裡要用 rawName，不是 file.rawName
    return NextResponse.json({
      url: originalUrl,
      proxyUrl,
      name: rawName,
    });
  } catch (err: any) {
    console.error("POST /attachments error:", err);
    return NextResponse.json(
      { error: err?.message || String(err) },
      { status: 500 }
    );
  }
}
