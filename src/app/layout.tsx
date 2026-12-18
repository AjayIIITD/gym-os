import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GYM OS — Gym Management Platform",
  description:
    "Modern multi-tenant SaaS dashboard for independent gym owners to manage members, memberships, payments, and attendance.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900 font-sans">
        {children}
      </body>
    </html>
  );
}
