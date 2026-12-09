import type { Metadata, Viewport } from "next";
import { Alexandria } from "next/font/google";
import "./globals.css";

const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "OptiqueFlow — إدارة محلات البصريات",
  description:
    "نظام إدارة محل البصريات: العملاء، الوصفات، الطلبات، المخزون، المبيعات والصندوق",
  applicationName: "OptiqueFlow",
  openGraph: {
    title: "OptiqueFlow — إدارة محلات البصريات",
    description:
      "نظام إدارة محل البصريات: العملاء، الوصفات، الطلبات، المخزون، المبيعات والصندوق",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0c3d3d",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body
        className={`${alexandria.variable} min-h-screen bg-background text-foreground antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
