"use client";

import { usePathname } from "next/navigation";
import Banner from "./banner";

export default function BannerSwitch() {
  const pathname = usePathname();
  const show =
    pathname === "/" || pathname.startsWith("/tickets"); // 會包含 /tickets、/tickets/new、/tickets/123...

  if (!show) return null;
  return <Banner />;
}
