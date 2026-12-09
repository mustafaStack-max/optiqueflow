import type { Metadata, Viewport } from "next";
import { Alexandria } from "next/font/google";
import "./globals.css";

const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "OptiqueFlow — أتيليه البصريات",
  description:
    "متجر بصريات فاخر ونظام متكامل: الفحص، الوصفات، الإطارات، نقطة البيع، المخزون والتقارير",
  applicationName: "OptiqueFlow",
  openGraph: {
    title: "OptiqueFlow — أتيليه البصريات",
    description:
      "متجر بصريات فاخر ونظام متكامل: الفحص، الوصفات، الإطارات، نقطة البيع، المخزون والتقارير",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf7f0" },
    { media: "(prefers-color-scheme: dark)", color: "#181818" },
  ],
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
