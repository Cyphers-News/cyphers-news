import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "./ForgotForm";
import { Gate } from "@/components/auth/Gate";
import g from "@/components/auth/gate.module.css";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };

/**
 * Asks Supabase Auth to email a reset link. The link comes back through
 * /auth/callback, which signs the member in, and lands on /reset-password.
 */
export default function ForgotPasswordPage() {
  return (
    <Gate
      title="Reset your password"
      aside={
        <>
          Remembered it? <Link href="/login">Log in</Link>
        </>
      }
    >
      <p className={g.lede}>Enter the email you signed up with and we&apos;ll send you a link to choose a new password.</p>
      <ForgotForm />
    </Gate>
  );
}
