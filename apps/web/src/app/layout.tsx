import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vercleft — Stack-Aware Breaking Change & Pricing Radar",
  description:
    "Monitor official changelogs, GitHub Releases, and API pricing pages for your exact tech stack. Get alerted only on breaking changes, deprecations, security patches, and pricing hikes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100 font-sans antialiased">
        {/* Shared Top Navbar */}
        <header className="border-b border-zinc-900">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
            <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
              <span className="text-lg">Vercleft</span>
            </Link>
            <nav className="flex items-center gap-6 text-sm text-zinc-400">
              <Link href="/" className="hover:text-zinc-100 transition">
                Scanner
              </Link>
              <Link href="/pricing" className="hover:text-zinc-100 transition">
                Pricing
              </Link>
              <Link
                href="/pricing"
                className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition"
              >
                Get Alerts
              </Link>
            </nav>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1">{children}</div>

        {/* Shared KYC-Compliant Footer */}
        <footer className="border-t border-zinc-900 mt-16">
          <div className="mx-auto flex max-w-5xl flex-col sm:flex-row items-center justify-between gap-4 px-4 py-8 text-xs text-zinc-500">
            <p>© {new Date().getFullYear()} Vercleft. All rights reserved.</p>
            <div className="flex flex-wrap items-center gap-5">
              <Link href="/pricing" className="hover:text-zinc-300 transition">
                Pricing
              </Link>
              <Link href="/terms" className="hover:text-zinc-300 transition">
                Terms
              </Link>
              <Link href="/privacy" className="hover:text-zinc-300 transition">
                Privacy
              </Link>
              <Link href="/refund" className="hover:text-zinc-300 transition">
                Refund Policy
              </Link>
              <Link href="/contact" className="hover:text-zinc-300 transition">
                Contact
              </Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}