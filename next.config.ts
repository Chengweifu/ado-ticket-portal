import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 你原本就有的設定放這裡，例如:
  // experimental: { turbo: true },

  eslint: {
    // build 的時候先不要因為 ESLint fail
    ignoreDuringBuilds: true,
  },
  typescript: {
    // build 的時候先不要因為 TS 型別錯誤 fail
    ignoreBuildErrors: true,
  },
};

export default nextConfig;