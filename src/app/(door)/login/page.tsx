import type { Metadata } from "next";
import Link from "next/link";
import { DoorForm } from "@/components/simple-forms";

export const metadata: Metadata = { title: "Log in" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  const busy = (await searchParams).busy;
  return (
    <>
      <h1 className="mb-7 text-4xl">Welcome back</h1>
      <DoorForm mode="login" note={busy ? "Too many demos were started from here. Try again in an hour." : undefined} />
      <p className="mt-6 text-soft">New here? <Link href="/register" className="font-medium text-ink underline underline-offset-4">Create an account</Link></p>
    </>
  );
}
