import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // إخفاء شارة أدوات التطوير — تنظف المعاينة وتزيل تعارضها مع زر العودة للأعلى
  devIndicators: false,
};

export default nextConfig;
