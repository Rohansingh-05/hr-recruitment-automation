import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "TalentFlow AI — HR Recruitment Automation",
  description:
    "Centralized zero-dummy-data HR recruitment automation platform with Indeed tracking, resume parsing, AI scoring, India-compliant calling gates, and interview scheduling.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="flex-1 min-w-0 lg:ml-64 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px]">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
