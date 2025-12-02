import "./globals.css";
import Image from "next/image";
import Link from "next/link";
import BannerSwitch from "./components/bannerswitch";

export const metadata = {
  title: "WISE-Edge DevOps",
  description: "服務產品反饋案件管理中心",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body className="bg-white shadow-lg">
        {/* NAVBAR */}
        <header className="relative z-50 w-full bg-white shadow-header-normal shadow-lg">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
            <Link href="/tickets/" className="flex items-center" aria-label="首頁">
              <Image
                src="/images/wiseedge_logo.png"   // <<--- 你的 logo 路徑（在 public/images）
                alt="Company Logo"
                width={120}
                height={40}
                priority
              />
            </Link>
            <nav className="hidden gap-6 text-sm font-medium md:flex">
              <Link href="/resources" className="hover:text-sky-600">資源</Link>
              <Link href="/about" className="hover:text-sky-600">關於工單</Link>
              <Link href="/login" className="rounded-md bg-sky-600 px-4 py-1.5 text-white hover:bg-sky-700">
                登入
              </Link>
            </nav>
          </div>
        </header>
        <BannerSwitch /> 
        <main>{children}</main>
      </body>
    </html>
  );
}
