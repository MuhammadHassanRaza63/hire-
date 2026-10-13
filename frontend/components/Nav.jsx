"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { clearSession, getCompany } from "../lib/api";
import { useEffect, useState } from "react";

export default function Nav() {
  const router = useRouter();
  const [company, setCompany] = useState("");
  useEffect(() => setCompany(getCompany()), []);

  return (
    <header className="border-b border-mist bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
        <Link href="/dashboard" className="font-display text-xl font-semibold tracking-tight text-ink" aria-label="HirePlus dashboard">
          Hire<span className="text-tide">+</span>
        </Link>
        <div className="flex items-center gap-5 text-sm">
          {company && <span className="text-slate2">{company}</span>}
          <button
            onClick={() => { clearSession(); router.replace("/login"); }}
            className="rounded-md px-3 py-1.5 text-ink hover:bg-fog"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
