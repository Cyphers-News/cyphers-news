import Link from "next/link";
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { secondaryBtn } from "@/components/form-styles";
import g from "@/components/auth/gate.module.css";

export default function AuthErrorPage({ searchParams }: PageProps<"/auth/error">) {
  return (
    <Gate title="Log-in didn't finish">
      <Suspense>
        <Reason searchParams={searchParams} />
      </Suspense>
      <Link href="/login" className={`${secondaryBtn} ${g.submit} no-underline`}>
        Try again
      </Link>
    </Gate>
  );
}

/** What the page may say: one of these, picked by the callback, never text taken from the address. */
const REASONS: Record<string, string> = {
  expired: "That log-in link has expired or was already used. Ask for a new one.",
  denied: "The log-in was cancelled before it finished.",
};

async function Reason({ searchParams }: { searchParams: PageProps<"/auth/error">["searchParams"] }) {
  const { reason } = await searchParams;
  const key = Array.isArray(reason) ? reason[0] : reason;
  return <p className={g.lede}>{(key && REASONS[key]) ?? "Something went wrong on the way back from the log-in provider."}</p>;
}
