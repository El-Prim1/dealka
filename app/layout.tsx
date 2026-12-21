import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Header } from "@/components/Header";
import { EmailModal } from "@/components/EmailModal";

export const metadata: Metadata = {
  title: "Dealka",
  description: "Самый дешёвый нормальный вариант",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <Providers>
          <div className="min-h-screen overflow-x-clip">
            <Header />
            <main className="mx-auto max-w-[1440px] px-4 sm:px-6 xl:px-10">{children}</main>
          </div>
          <EmailModal />
        </Providers>
      </body>
    </html>
  );
}
