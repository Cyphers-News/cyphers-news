import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "./SignUpForm";
import { Gate } from "@/components/auth/Gate";
import g from "@/components/auth/gate.module.css";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <Gate
      title="Join free"
      why
      aside={
        <>
          Already a member? <Link href="/login">Log in</Link>
        </>
      }
    >
      <SignUpForm />
      <p className={g.small}>
        By creating an account you agree to the <Link href="/privacy">privacy policy</Link>.
      </p>
    </Gate>
  );
}
