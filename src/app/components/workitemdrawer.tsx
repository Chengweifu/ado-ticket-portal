"use client";

import React, { useState, useEffect, useCallback } from "react";

type WorkItemDetail = {
  id?: string;
  title?: string;
  status?: string;
  workItemType?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  assignedTo?: string;
  priority?: string;
  tenant?: string;
  service?: string;
  description?: string;
  html?: string;
  fromName?: string;
};

type Props = {
  id: string;
  onClose: () => void;
  onUpdated?: () => Promise<void>;
};

type AttachmentInfo = {
  url: string;
  downloadUrl: string;
  name: string;
};

function WorkItemDrawer({ id, onClose, onUpdated }: Props) {
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<WorkItemDetail | null>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [reply, setReply] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);          //使用者剛選好、尚未上傳 的檔案
  const [attachments, setAttachments] = useState<AttachmentInfo[]>([]);  //是已經在 ADO 上的檔案
  const [uploading, setUploading] = useState(false);
  const MAX_FILE_SIZE = 10 * 1024 * 1024;                                //限制上傳檔案大小10MB

  const isClosed =
    (info?.status ?? "").toString().toLowerCase() === "closed";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // 1. 先拿 work item 詳細資料
      const detailRes = await fetch(`/api/ado/workitems/${id}`);
      const detail = await detailRes.json();
      console.log("Work item detail:", detail);
      setInfo(detail);  // 👈 無論 comments 成不成功，這行一定要先做

      // 2. 再「嘗試」拿 comments，失敗就當沒留言
      try {
        const commentsRes = await fetch(`/api/ado/workitems/${id}/comments`);
        if (commentsRes.ok) {
          const commentsJson = await commentsRes.json();
          const normalized = normalizeComments(commentsJson);
          setComments(normalized);
        } else {
          console.warn("Load comments failed:", commentsRes.status);
          setComments([]);
        }
      } catch (e) {
        console.error("Error loading comments:", e);
        setComments([]);
      }
    } catch (e) {
      console.error("Error loading work item detail:", e);
      setInfo(null);
      setComments([]);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitReply = async () => {
    if (!reply.trim() && pendingFiles.length === 0) {
      // 什麼都沒有就不送
      return;
    }

    setUploading(true);
    try {
      // 1) 有內容才送出 comment
      if (reply.trim()) {
        // 將 textarea 內容裡的 /api/ado/attachment-proxy?url=... 還原成 ADO URL
        const normalizedReply = normalizeHtmlForAdo(reply);

        const res = await fetch(`/api/ado/workitems/${id}/comments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: reply }),
        });
        if (!res.ok) {
          console.error("post comment failed");
          // 這裡可以加 alert 或錯誤提示
        } else {
          setReply("");
        }
      }

      // 2) 有待上傳附件才送附件
      if (pendingFiles.length > 0) {
        const formData = new FormData();
        pendingFiles.forEach((f) => formData.append("files", f));

        const res = await fetch(`/api/ado/workitems/${id}/attachments`, {
          method: "POST",
          body: formData,
        });

        if (!res.ok) {
          console.error("upload attachments failed");
        } else {
          const data = await res.json();
          setAttachments((prev) => [...prev, ...(data.items || [])]);
          setPendingFiles([]); // 上傳完就清空暫存
        }
      }
      await onUpdated?.();

    } finally {
      setUploading(false);
    }
  };

  const closeItem = async () => {
      // 沒載完資訊就不要結案，避免沒標題可顯示
      if (!info) return;

      // ① 結案前確認
      const ok = window.confirm(
        `您確定要結案這筆案件嗎？\n\n` +
          `ID：#${id}\n` +
          `主題：${info.title || ""}\n\n` +
          `按「確定」後，此案件狀態將被設為 Closed。`
      );

      if (!ok) {
        // 使用者按「取消」→ 直接返回，停留在案件頁
        return;
      }

      // ② 真的呼叫後端結案
      const res = await fetch(`/api/ado/workitems/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close" }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        console.error("Close item failed", res.status, data);
        alert(`結案失敗（${res.status}），請稍後再試或聯絡管理者。`);
        return;
      }

      // ③ 成功提示，之後回到列表
      alert(`案件 #${id} 已結案（狀態設為 Closed）。`);

      // CaseList 的 onUpdated 會 reload 並把 openId 設回 null → 回到列表畫面
      await onUpdated?.();
  };

  // 貼圖處理
  const handleReplyPaste = async (
      e: React.ClipboardEvent<HTMLTextAreaElement>
    ) => {
      const items = e.clipboardData.items;
      let handled = false;

      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (!file) continue;

          handled = true;

          const formData = new FormData();
          formData.append("file", file);

          // 上傳到通用 attachments API
          const res = await fetch("/api/ado/attachments", {
            method: "POST",
            body: formData,
          });

          if (!res.ok) {
            console.error("upload inline image failed");
            continue;
          }

          const data = await res.json();

          const imageHtml = `<img src="${data.proxyUrl}" alt="${file.name}" />`;

          // 把圖插入到目前的回覆內容最後
          setReply((prev) =>
            prev ? `${prev}\n${imageHtml}\n` : `${imageHtml}\n`
          );
        }
      }

      // 如果有處理圖片，就阻止預設貼上動作（避免貼出 base64 文字）
      if (handled) {
        e.preventDefault();
      }
    };

  // 載入附件列表
  useEffect(() => {
        const fetchAttachments = async () => {
          try {
            const res = await fetch(`/api/ado/workitems/${id}/attachments`);
            if (!res.ok) return;
            const data = await res.json();
            setAttachments(data.items || []);
          } catch (err) {
            console.error("fetch attachments error", err);
          }
        };

        fetchAttachments();
  }, [id]);
    
  //附件上傳處理
  const handleAttachmentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const valid: File[] = [];
    const tooLarge: File[] = [];

    files.forEach((f) => {
      if (f.size > MAX_FILE_SIZE) {
        tooLarge.push(f);
      } else {
        valid.push(f);
      }
    });

    if (tooLarge.length) {
      alert(
        `有 ${tooLarge.length} 個檔案超過 10MB：\n` +
          tooLarge.map((f) => `- ${f.name}`).join("\n")
      );
    }

    if (valid.length) {
      setPendingFiles((prev) => [...prev, ...valid]);
    }

    // 清空 input，避免同檔案不能再選
    e.target.value = "";
  };
  
  //刪除待上傳檔案
  const removePendingFile = (index: number) => {
  setPendingFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // 把 ADO attachment URL → 轉成你前端 proxy URL
  const rewriteImgSrc = (html: string) =>
  html.replace(
    /src="(https:\/\/dev\.azure\.com[^"]+)"/g,
    (match, url) =>
      `src="/api/ado/attachment-proxy?url=${encodeURIComponent(url)}"`
  );

  // ADO貼圖正規化
  const normalizeHtmlForAdo = (html: string) =>
    html.replace(
      /src="\/api\/ado\/attachment-proxy\?url=([^"]+)"/g,
      (_, encoded) => `src="${decodeURIComponent(encoded)}"`
    );

  return (
    <div className="w-full bg-white p-5">
      <header className="mb-4 flex items-center justify-between border-b bg-white px-4 py-3">
        <h3 className="text-lg font-semibold">Work Item #{id}</h3>
      </header>

      {loading ? (
        <div className="p-6 text-sm text-gray-500">載入中…</div>
      ) : (
        <div className="space-y-6 px-4 pb-6">
          {/* 基本資訊 */}
          <section className="w-full rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <h4 className="mb-4 font-medium">Basic Information：</h4> 

            {/* Title 獨立一列 */}
            <div className="w-full grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm text-gray-700">
              <span className="w-14 shrink-0 text-gray-500">Title：</span>
              <span className="font-semibold text-gray-900 break-words">
                {info?.title || "-"}
              </span>
            </div>

            {/* 其他欄位：兩欄排版，label 固定寬度對齊 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm text-gray-700">
              <div className="flex">
                <span className="w-24 shrink-0 text-gray-500">Type：</span>
                <span className="text-gray-800">{info?.workItemType || "-"}</span>
              </div>
              <div className="flex">
                <span className="w-24 shrink-0 text-gray-500">Status：</span>
                <span className="text-gray-800">{info?.status || "-"}</span>
              </div>

              <div className="flex">
                <span className="w-24 shrink-0 text-gray-500">Priority：</span>
                <span className="text-gray-800">{info?.priority || "-"}</span>
              </div>
              <div className="flex">
                <span className="w-24 shrink-0 text-gray-500">Service：</span>
                <span className="text-gray-800">{info?.service || "-"}</span>
              </div>

              <div className="flex">
                <span className="w-24 shrink-0 text-gray-500">Subscription：</span>
                <span className="text-gray-800">{info?.tenant || "-"}</span>
              </div>
              <div className="flex">
                <span className="w-24 shrink-0 text-gray-500">Assigned To：</span>
                <span className="text-gray-800">{info?.assignedTo || "-"}</span>
              </div>

              <div className="flex">
                <span className="w-24 shrink-0 text-gray-500">Created By：</span>
                <span className="text-gray-800">{info?.createdBy || "-"}</span>
              </div>
              <div className="flex">
                <span className="w-24 shrink-0 text-gray-500">From Name：</span>
                <span className="text-gray-800">{info?.fromName || "-"}</span>
              </div>

              <div className="flex">
                <span className="w-24 shrink-0 text-gray-500">Created：</span>
                <span className="text-gray-800">
                  {formatDateTime(info?.createdAt)}
                </span>
              </div>
              <div className="flex">
                <span className="w-24 shrink-0 text-gray-500">Updated：</span>
                <span className="text-gray-800">
                  {formatDateTime(info?.updatedAt)}
                </span>
              </div>
            </div>

            {/* 已上傳附件列表 */}
            {attachments.length > 0 && (
              <div className="mt-4">
                <span className="w-18 shrink-0 text-gray-500">已附加附件：</span>
                <ul className="space-y-1 text-sm">
                  {attachments.map((a) => (
                    <li key={a.url} className="flex items-center gap-2">
                      <a
                        href={a.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-600 hover:underline"
                      >
                        {a.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {attachments.length === 0 && pendingFiles.length === 0 && (
              <p className="mt-2 text-xs text-gray-500">目前尚無附件</p>
            )}

            {/* 描述（後端回傳的是 HTML） */}
            <div className="w-full grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm text-gray-700">
              <span className="w-14 shrink-0 text-gray-500">Description：</span>
            </div>
            <div className="mt-4">
              <div
                className="w-full text-sm text-gray-800 leading-relaxed whitespace-pre-wrap break-words"
                dangerouslySetInnerHTML={{
                  __html: rewriteImgSrc(info?.description || ""),
                }}
              />
            </div>
           
          </section>

          {/* 討論串 */}
          <section className="w-full rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <h4 className="mb-3 font-medium">Discussion：</h4>
            <div className="space-y-3">
              {comments.length === 0 && (
                <div className="text-sm text-gray-500">尚無留言</div>
              )}
              {comments.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg p-3 bg-gray-100 shadow-sm"
                >
                  <div className="mb-1 text-sm">
                    <span className="font-medium">{c.author}</span>
                    <span className="text-gray-500">
                      {" "}
                      ・ {formatDateTime(c.createdDate)}
                    </span>
                  </div>
                  <div
                      className="whitespace-pre-wrap text-gray-800"
                      dangerouslySetInnerHTML={{ __html: rewriteImgSrc(String(c.html || "")) }}
                    />
                  </div>
              ))}
            </div>

            {!isClosed && (
              <div className="mt-4 space-y-2">
                <textarea
                  className="w-full rounded-lg border p-2 text-sm"
                  rows={4}
                  placeholder="輸入回覆內容…"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onPaste={handleReplyPaste}
                />
                
                {/* === 附件區塊開始 === */}
                <section className="mt-6">
                  <div className="mb-1 text-sm font-medium text-gray-700">
                    上傳附件（可協助我們更快了解問題）
                  </div>

                  <div className="mt-1 rounded-md border border-dashed border-gray-300 p-4 text-sm text-gray-600">
                    {/* 檔案選擇（只暫存，不立即上傳） */}
                    <input
                      type="file"
                      multiple
                      onChange={handleAttachmentChange}
                      accept=".csv,.txt,.pdf,.jpg,.jpeg,.png,.json,.zip"
                      className="block w-full text-sm file:mr-4 file:rounded-md file:border-0 file:bg-sky-600 file:px-3 file:py-2 file:text-white hover:file:bg-sky-700"
                    />
                    <p className="mt-2 text-xs text-gray-500">
                      檔案最大 10MB；支援 CSV、TXT、PDF、JPG、PNG、JSON、ZIP 等格式
                    </p>

                    {/* 待上傳附件列表（可刪除） */}
                      {pendingFiles.length > 0 && (
                        <div className="mt-3">
                          <div className="mb-1 text-xs font-semibold text-gray-700">
                            待上傳附件（會在按下「提交回覆」時一併上傳）：
                          </div>
                          <ul className="space-y-1 text-sm">
                            {pendingFiles.map((f, idx) => (
                              <li
                                key={idx}
                                className="flex items-center justify-between rounded bg-gray-50 px-2 py-1"
                              >
                                <span className="truncate">
                                  {f.name}{" "}
                                  <span className="text-xs text-gray-500">
                                    ({(f.size / 1024).toFixed(1)} KB)
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removePendingFile(idx)}
                                  className="ml-2 text-xs text-red-500 hover:underline"
                                >
                                  ✕
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </section>
                {/* === 附件區塊結束 === */}
                
                <div className="flex gap-2">
                  <button
                    onClick={submitReply}
                    disabled={uploading}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {uploading ? "處理中..." : "提交回覆 / 提供更新"}
                  </button>
                  <button
                    onClick={closeItem}
                    className="rounded-lg bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700"
                  >
                    結案（設為 Closed）
                  </button>
                  <button
                    onClick={onClose}
                    className="rounded-lg border px-4 py-2 text-sm"
                  >
                    返回
                  </button>
                </div>
              </div>
            )}
          </section>

        </div>
      )}
    </div>
  );
}

function formatDateTime(s?: string) {
  if (!s) return "-";
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export default WorkItemDrawer;

function normalizeComments(raw: any): any[] {
  if (!raw) return [];

  // 如果後端已經是陣列，直接用
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.items)) return raw.items;

  // ADO 原生格式 value[]
  if (Array.isArray(raw.value)) {
    return raw.value.map((c: any) => ({
      id: c.id,
      author:
        c.createdBy?.displayName ||
        c.createdBy?.uniqueName ||
        c.createdBy?.name ||
        "",
      createdDate: c.publishedDate || c.createdDate,
      text: c.text || "",
    }));
  }

  return [];
}