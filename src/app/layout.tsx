import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OptiqueFlow — إدارة محلات البصريات",
  description: "نظام إدارة محل البصريات: العملاء، الوصفات، الطلبات، المخزون، المبيعات والصندوق",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
