"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

export default function NewTicket() {
  const [description, setDescription] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();
  const [fromName, setFromName] = useState("");  //提交人

  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

  const [values, setValues] = useState({
    category: "Product Feedback",
    subject: "",
    priority: "3-Medium",
    product: "",
    casetype: "",
    message: "",
    fromName: "",
    //firstName: "",
    //lastName: "",
    //company: "",
    //email: "",
  });

  const onChange =
    (key: keyof typeof values) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setValues((v) => ({ ...v, [key]: e.target.value }));
   
  // 送出建立工單
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();        // 建議打開，避免表單真的送出刷新頁面
    if (submitting) return;

    setSubmitting(true);
    try {
      // 先把 message 裡的 proxy src 還原成 ADO attachment URL
      const payload = {
        ...values,
        fromName,
        message: normalizeHtmlForAdo(values.message || ""),
      };

      // 1) 先建立工單本身
      const res = await fetch("/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      // ⬅ 這裡把回傳結果抓出來
      const data = await res.json();
      const workItemId = data?.id as number | undefined;

      // 2) 有待上傳附件才上傳（此時已經有 workItemId）
      if (pendingFiles.length > 0 && workItemId) {
        const formData = new FormData();
        pendingFiles.forEach((f) => formData.append("files", f));

        const attachRes = await fetch(
          `/api/ado/workitems/${workItemId}/attachments`,
          {
            method: "POST",
            body: formData,
          }
        );

        if (!attachRes.ok) {
          console.error("upload attachments failed");
          // 可以在這裡提示「工單已建立，但附件上傳失敗」
          alert("工單已建立，但附件上傳失敗，請稍後再試。");
        }
      }

      setPendingFiles([]);

      // 3) 成功後清空並導回列表或跳到詳細頁
      if (workItemId) {
        alert(`工單已建立，Work Item ID：${workItemId}`);
        router.push(`/tickets`);
      } else {
        alert("工單已建立，但未取得 Work Item ID。");
        router.push("/tickets");
      }
    } catch (err) {
        console.error(err);
      alert("建立工單失敗，請稍後再試。");
    } finally {
      setSubmitting(false);
    }
  };

  // 插圖處理
  const handleDescriptionPaste = async (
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

          const res = await fetch("/api/ado/attachments", {
            method: "POST",
            body: formData,
          });

          if (!res.ok) {
            console.error("upload inline image failed");
            continue;
          }

          const data = await res.json();

          const imageHtml = `<img src="${data.proxyUrl}" alt="${data.name}" />`;

          // ✅ 直接更新 values.message
          setValues((prev) => {
            const prevDesc = prev.message || "";
            const nextDesc = prevDesc
              ? `${prevDesc}\n${imageHtml}\n`
              : `${imageHtml}\n`;

            return { ...prev, message: nextDesc };
          });
        }
      }

      if (handled) {
        e.preventDefault();
      }
    };
  
  // 附件上傳處理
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

    //清空input，避免同檔案不能再選
    e.target.value = "";
  };

  // 刪除待上傳檔案
  const removePendingFile = (index: number) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // 把 ADO attachment URL → 轉成你前端 proxy URL
  const normalizeHtmlForAdo = (html: string) =>
  html.replace(
    /src="\/api\/ado\/attachment-proxy\?url=([^"]+)"/g,
    (_, encoded) => `src="${decodeURIComponent(encoded)}"`
  );

  //更新寫入提交人
  useEffect(() => {
  const loginName = "tony.fu@advantech.com.tw";   // TODO: 改成實際登入者名稱
  setFromName(loginName);
  // 同步更新 values 裡的 fromName
  setValues((v) => ({ ...v, fromName: loginName }));
}, []);

  return (
    <div className="min-h-screen bg-white">
      {/* 主要內容：左表單 / 右資源 */}
      <div className="mx-auto max-w-7xl px-6 py-10">
          <header className="mb-4">
            <h2 className="text-xl font-semibold text-gray-800">創建案件</h2>
          </header>
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* 左：表單 */}
          <div className="md:col-span-8">
            <form onSubmit={onSubmit} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* 類別 */}
                <Field>
                  <Label htmlFor="category">
                    提報類型 <Required />
                  </Label>
                  <select
                    id="category"
                    value={values.category}   
                    onChange={onChange("category")}
                    className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-gray-100 disabled:text-gray-600 disabled:cursor-not-allowed"
                    //required
                    disabled    // 關閉選擇功能
                  >
                    <option value="">請選擇</option>
                    <option value="Business Support">商務支持</option>
                    <option value="Product Feedback">產品/功能反饋</option>
                    <option value="Team Tasks">團隊任務</option>
                    <option value="Technical Support">技術支援</option>
                  </select>
                </Field>
                <Field>
                    <Label htmlFor="priority">
                      緊急程度 <Required />
                    </Label>
                    <select
                      id="priority"
                      value={values.priority}
                      onChange={onChange("priority")}
                      className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-gray-100 disabled:text-gray-600 disabled:cursor-not-allowed"
                      //required
                      disabled    // 關閉選擇功能
                    >
                      <option value="">請選擇</option>
                      <option value="1-Critical">緊急</option>
                      <option value="2-Hight">嚴重</option>
                      <option value="3-Medium">高</option>
                      <option value="4-Low">普通</option>
                    </select>
                  </Field>
              </div>

              {/* 產品 */}
              <Field>
                <Label htmlFor="product">產品與服務<Required />
                </Label>
                <select
                  id="product"
                  value={values.product}
                  onChange={onChange("product")}
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                  required
                >
                  <option value="">請選擇</option>
                  <option value="Common-DataBase Services">Common-DataBase Services</option>
                  <option value="Common-MaintenacneTool">Common-MaintenacneTool</option>
                  <option value="Common-RabbitMQ">Common-RabbitMQ</option>
                  <option value="Common-SSO/EnSaaS service">Common-SSO/EnSaaS service</option>
                  <option value="iFactory-OEE Pro">iFactory-OEE Pro</option>
                  <option value="iFactory-old solutions">iFactory-old solutions</option>
                  <option value="iFactory-PHM">iFactory-PHM</option>
                  <option value="InsightAPM-CarbonR">InsightAPM-CarbonR</option>
                  <option value="InsightAPM-Compressor">InsightAPM-Compressor</option>
                  <option value="InsightAPM-Deployment">InsightAPM-Deployment</option>
                  <option value="InsightAPM-Desk/Org relative">InsightAPM-Desk/Org relative</option>
                  <option value="InsightAPM-ECOWatch">InsightAPM-ECOWatch</option>
                  <option value="InsightAPM-HVAC">InsightAPM-HVAC</option>
                  <option value="InsightAPM-IAM">InsightAPM-IAM</option>
                  <option value="InsightAPM-InsightAPM">InsightAPM-InsightAPM</option>
                  <option value="InsightAPM-MachineUnite">InsightAPM-MachineUnite</option>
                  <option value="InsightAPM-Patrol Inspection">InsightAPM-Patrol Inspection</option>
                  <option value="IoTSuite-AgentBuilder">IoTSuite-AgentBuilder</option>
                  <option value="IoTSuite-Dashboard">IoTSuite-Dashboard</option>
                  <option value="IoTSuite-DataInsight">IoTSuite-DataInsight</option>
                  <option value="IoTSuite-Deployment">IoTSuite-Deployment</option>
                  <option value="IoTSuite-Desk/UserManagement/etc">IoTSuite-Desk/UserManagement/etc</option>
                  <option value="IoTSuite-EventCenter/Notification">IoTSuite-EventCenter/Notification</option>
                  <option value="IoTSuite-IoTEdge">IoTSuite-IoTEdge</option>
                  <option value="IoTSuite-KBInsight">IoTSuite-KBInsight</option>
                  <option value="IoTSuite-Others">IoTSuite-Others</option>
                  <option value="IoTSuite-SaaS Composer">IoTSuite-SaaS Composer</option>
                  <option value="IoTSuite-SI Console">IoTSuite-SI Console</option>
                  <option value="WEDA-Core">WEDA-Core</option>
                  <option value="WEDA-Edge">WEDA-Edge</option>
                </select>
              </Field>
              
              {/* 案件類型 */}
              <Field>
                <Label htmlFor="casetype">案件類型<Required />
                </Label>
                <select
                  id="casetype"
                  value={values.casetype}
                  onChange={onChange("casetype")}
                  className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                  required
                >
                  <option value="">請選擇</option>
                  <option value="Bug and Quality">錯誤與品質回報</option>
                  <option value="Requirement">需求提出</option>
                </select>
              </Field>
              {/* 新增欄位：提交人 / From Name */}
              <div>
                <label className="block text-xs font-semibold text-gray-500">
                  提交人 (From Name)
                </label>
                <input
                  className="mt-1 w-full rounded-md border border-gray-300 bg-gray-100 px-3 py-2 text-sm shadow-sm focus:outline-none"
                  value={fromName}
                  readOnly   // 不讓使用者改，只當顯示登入者
                />
              </div>

              {/* 主題 */}
              <Field>
                <Label htmlFor="subject">
                  主題 <Required />
                </Label>
                <Input
                  id="subject"
                  type="subject"
                  placeholder="這邊填寫便於追蹤與識別的反饋主題描述"
                  value={values.subject}
                  onChange={onChange("subject")}
                  required
                />
              </Field>

              {/* 留言說明 */}
              <Field>
                <Label htmlFor="message">
                  需求描述 <Required />
                </Label>
                <textarea
                  id="message"
                  rows={6}
                  placeholder="請描述需求、現象、環境、版本、操作步驟等資訊"
                  value={values.message}
                  onChange={onChange("message")}
                  onPaste={handleDescriptionPaste}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                  required
                />
              </Field>

              {/* 附件（之後可升級為多檔/拖放） */}
              <Field>
                <Label>上傳附件（可協助我們更快了解問題）</Label>
                <div className="mt-1 rounded-md border border-dashed border-gray-300 p-4 text-sm text-gray-600">
                  <input
                    type="file"
                    multiple
                    onChange={handleAttachmentChange}
                    className="block w-full text-sm file:mr-4 file:rounded-md file:border-0 file:bg-sky-600 file:px-3 file:py-2 file:text-white hover:file:bg-sky-700"
                  />
                  <p className="mt-2 text-xs text-gray-500">
                    檔案最大 10MB；支援 CSV、TXT、PDF、JPG、PNG、JSON、ZIP等格式
                  </p>
                </div>
              </Field>

              {/* 待上傳附件列表(可刪除) */}
              <section className="mt-6">
                {pendingFiles.length > 0 && (
                  <div className="mt-3">
                    <div className="mb-1 text-xs font-semibold text-gray-700">
                      待上傳附件（會在按下「建立工單」時一併上傳）：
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

                {pendingFiles.length === 0 && (
                  <p className="mt-2 text-xs text-gray-500">目前尚無附件</p>
                )}
              </section>

              {/* 結束 */}
              <div className="flex space-x-2">
                <button
                  type="submit"
                  className="inline-flex items-center rounded-md bg-sky-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  {submitting ? "送出中..." : "送出"}
                </button>
                <Link
                  href="/tickets"
                  className="inline-flex items-center rounded-md bg-sky-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  取消
                </Link>
              </div>
            </form>
          </div>

          {/* 右：協助資源 */}
          <aside className="md:col-span-4">
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-gray-900">取得其他協助</h2>
              <p className="mt-1 text-sm text-gray-600">
                若您是會員並需要其他協助，請參考這些資源：
              </p>
              <div className="mt-4 space-y-3">
                <HelpLink href="https://learn.advantech.com/" label="專業技術文件" />
                <HelpLink href="https://wise-iot.advantech.com/zh-tw/marketplace/training" label="培訓與認證" />
                <HelpLink href="https://github.com/WISE-PaaS" label="GitHub" />
                <HelpLink href="https://wise-iot.advantech.com/zh-tw/marketplace/help/contact-us" label="客服聯絡方式" />
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

/* ---- 小元件 ---- */
function Field({ children }: { children: React.ReactNode }) {
  return <div className="w-full">{children}</div>;
}
function Label(props: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      {...props}
      className={`block text-sm font-medium text-gray-700 ${props.className ?? ""}`}
    />
  );
}
function Required() {
  return <span className="ml-1 text-red-600">*</span>;
}
function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500 ${props.className ?? ""}`}
    />
  );
}
function HelpLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="flex items-center justify-between rounded-md border px-3 py-2 text-sm text-sky-700 hover:bg-sky-50"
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
    </a>
  );
}
