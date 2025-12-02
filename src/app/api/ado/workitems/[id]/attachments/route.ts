import { NextRequest, NextResponse } from "next/server";

const ORG = process.env.ADO_ORG!;
const PROJECT = process.env.ADO_PROJECT!;
const PAT = process.env.ADO_PAT!;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

function auth() {
  return "Basic " + Buffer.from(":" + PAT).toString("base64");
}

const API_VER = "7.1-preview.3";

// 取得某 work item 的附件列表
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
    )}/_apis/wit/workItems/${id}?$expand=relations&api-version=${API_VER}`;

    const res = await fetch(url, {
      headers: { Authorization: auth() },
      cache: "no-store",
    });

    const j = await res.json();

    if (!res.ok) {
      console.error("ADO GET workItem attachments failed:", res.status, j);
      return NextResponse.json(j, { status: res.status });
    }

    const relations: any[] = Array.isArray(j.relations) ? j.relations : [];

    const items = relations
      .filter((r) => r.rel === "AttachedFile")
      .map((r) => {
        const originalUrl = r.url as string;
        const nameFromAttr = r.attributes?.name as string | undefined;
        const fileName =
          nameFromAttr ||
          new URL(originalUrl).searchParams.get("fileName") ||
          "Attachment";

        const downloadUrl = `/api/ado/attachment-proxy?url=${encodeURIComponent(
          originalUrl
        )}`;

        return {
          url: originalUrl,
          downloadUrl,
          name: fileName,
        };
      });

    return NextResponse.json({ items });
  } catch (err: any) {
    console.error("GET /workitems/[id]/attachments error:", err);
    return NextResponse.json(
      { error: err?.message || String(err) },
      { status: 500 }
    );
  }
}

// 上傳附件到指定 work item
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const form = await req.formData();

    // 取出所有 files 欄位，挑出有 arrayBuffer 的物件當作檔案
    const entries = form.getAll("files");
    const files = entries.filter(
      (f: any) => f && typeof f.arrayBuffer === "function"
    ) as Blob[];

    if (!files.length) {
        return NextResponse.json(
            { error: "files is required" },
            { status: 400 }
        );
        }

        for (const f of files) {
        const size = typeof f.size === "number" ? f.size : 0;
        if (size > MAX_FILE_SIZE) {
            return NextResponse.json(
            { error: `file ${name} too large` },
            { status: 400 }
            );
        }
    }

    const createdAttachments: {
      url: string;
      downloadUrl: string;
      name: string;
    }[] = [];

    for (const file of files as any[]) {
      const blob = file as Blob;
      const arrayBuf = await blob.arrayBuffer();

      // 檔名處理
      const rawName =
        file.name && typeof file.name === "string"
          ? file.name
          : "attachment.bin";

      const fileName = encodeURIComponent(rawName);

      // 1) 先上傳 attachment 到 ADO
      const uploadUrl = `https://dev.azure.com/${encodeURIComponent(
        ORG
      )}/${encodeURIComponent(
        PROJECT
      )}/_apis/wit/attachments?fileName=${fileName}&api-version=${API_VER}`;

      const uploadRes = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          Authorization: auth(),
          "Content-Type": "application/octet-stream",
        },
        body: Buffer.from(arrayBuf),
      });

      const uploadJson = await uploadRes.json();

      if (!uploadRes.ok) {
        console.error(
          "ADO upload attachment for workitem failed:",
          uploadRes.status,
          uploadJson
        );
        return NextResponse.json(uploadJson, { status: uploadRes.status });
      }

      const attachmentUrl = uploadJson.url as string;

      // 2) 再把這個 attachment 綁到 work item 的 relations
      const patchUrl = `https://dev.azure.com/${encodeURIComponent(
        ORG
      )}/${encodeURIComponent(
        PROJECT
      )}/_apis/wit/workItems/${id}?api-version=${API_VER}`;

      const patchBody = [
        {
          op: "add",
          path: "/relations/-",
          value: {
            rel: "AttachedFile",
            url: attachmentUrl,
            attributes: {
              name: rawName,
              comment: "Uploaded from ticket portal",
            },
          },
        },
      ];

      const patchRes = await fetch(patchUrl, {
        method: "PATCH",
        headers: {
          Authorization: auth(),
          "Content-Type": "application/json-patch+json",
        },
        body: JSON.stringify(patchBody),
      });

      const patchJson = await patchRes.json();

      if (!patchRes.ok) {
        console.error(
          "ADO patch workitem add attachment failed:",
          patchRes.status,
          patchJson
        );
        return NextResponse.json(patchJson, { status: patchRes.status });
      }

      const downloadUrl = `/api/ado/attachment-proxy?url=${encodeURIComponent(
        attachmentUrl
      )}`;

      createdAttachments.push({
        url: attachmentUrl,
        downloadUrl,
        name: rawName,
      });
    }

    return NextResponse.json({ items: createdAttachments });
  } catch (err: any) {
    console.error("POST /workitems/[id]/attachments error:", err);
    return NextResponse.json(
      { error: err?.message || String(err) },
      { status: 500 }
    );
  }
}


