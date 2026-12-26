import type { Metadata } from "next";
import Link from "next/link";
import { DoorForm } from "@/components/simple-forms";

export const metadata: Metadata = { title: "Create an account" };

export default function Register() {
  return (
    <>
      <h1 className="mb-7 text-4xl">Create an account</h1>
      <DoorForm mode="register" />
      <p className="mt-6 text-soft">Already have one? <Link href="/login" className="font-medium text-ink underline underline-offset-4">Log in</Link></p>
    </>
  );
}
