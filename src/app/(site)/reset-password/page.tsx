import type { Metadata } from "next";
import { ResetForm } from "./ResetForm";
import { Gate } from "@/components/auth/Gate";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

/** Where a reset link ends up, signed in by /auth/callback (or, for an older link, by the token it carries, once the visitor has said yes to it). */
export default function ResetPasswordPage() {
  return (
    <Gate title="Choose a new password">
      <ResetForm />
    </Gate>
  );
}
