"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getToken } from "../../lib/api";
import Icon from "../Icon";

/** "Sign In" for visitors, "Dashboard" once an HR user is signed in. */
export default function AuthButton() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(Boolean(getToken())), []);

  return (
    <Link
      href={signedIn ? "/dashboard" : "/login"}
      className="inline-flex items-center gap-2 rounded-full border border-mint/70 bg-mint/10 px-5 py-2 text-sm font-semibold text-white transition hover:bg-mint hover:text-navy-deep"
    >
      {signedIn ? "Dashboard" : "Sign In"}
      <Icon name="arrowRight" className="h-4 w-4" strokeWidth={2.25} />
    </Link>
  );
}
