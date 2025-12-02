export default function Banner() {
  return (
    <section className="relative w-full overflow-hidden bg-cover bg-left bg-no-repeat">
      {/* 頂部 Banner（沿用你在 new 頁的風格；若想改成純色，可改為背景色區塊） */}
      <div
        className="w-full bg-center bg-no-repeat h-40 md:h-56 lg:h-64"
        style={{
          backgroundImage: "url(/images/contact-us_tech-support_banner.webp)",
          backgroundSize: "conver", 
        }}
      >
        <div className="mx-auto w-full max-w-7xl px-6 py-6 md:py-10">
          <h1 className="text-3xl font-extrabold text-black">服務產品反饋案件管理中心</h1>
          <p className="mt-2 text-black/90">
            Product Service Feedback Case Management Center
          </p>
          <p className="mt-2 text-black/90">
            在這裡建立、瀏覽與追蹤您的產品服務需求與反饋請求；需要幫忙時，我們隨時支援。
          </p>
        </div>
      </div>
    </section>
  );
}
