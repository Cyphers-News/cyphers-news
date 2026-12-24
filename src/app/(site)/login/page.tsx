import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";
import { Gate } from "@/components/auth/Gate";
import { successClass } from "@/components/form-styles";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Gate
      title="Log in"
      why
      aside={
        <>
          New here? <Link href="/signup">Join free</Link>
        </>
      }
    >
      <Suspense>
        <Notice searchParams={searchParams} />
      </Suspense>
      <LoginForm />
    </Gate>
  );
}

async function Notice({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { notice } = await searchParams;
  const key = Array.isArray(notice) ? notice[0] : notice;
  if (key !== "confirmed") return null;
  return (
    <p role="status" className={`${successClass} m-0`}>
      Email confirmed. You can log in now.
    </p>
  );
}
