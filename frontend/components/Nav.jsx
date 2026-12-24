"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clearSession, getCompany } from "../lib/api";
import { Avatar, Wordmark } from "./Brand";
import Icon from "./Icon";

export default function Nav() {
  const router = useRouter();
  const pathname = usePathname();
  const [company, setCompany] = useState("");
  useEffect(() => setCompany(getCompany()), []);

  const onDashboard = pathname?.startsWith("/dashboard");

  return (
    <header className="sticky top-0 z-30 border-b border-mist/80 bg-white/80 backdrop-blur-md print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Link href="/dashboard" aria-label="HirePlus dashboard">
            <Wordmark />
          </Link>
          <nav className="hidden items-center gap-1 text-sm sm:flex">
            <Link
              href="/dashboard"
              className={`rounded-lg px-3 py-1.5 font-medium transition ${
                onDashboard ? "bg-fog text-ink" : "text-slate2 hover:text-ink"
              }`}
            >
              Interviews
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {company && (
            <div className="hidden items-center gap-2.5 rounded-full border border-mist bg-white py-1 pl-1 pr-3.5 sm:flex">
              <Avatar name={company} size="h-7 w-7 text-xs" />
              <span className="max-w-[180px] truncate text-sm font-medium">{company}</span>
            </div>
          )}
          <button
            onClick={() => { clearSession(); router.replace("/login"); }}
            className="btn-ghost"
          >
            <Icon name="logout" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
