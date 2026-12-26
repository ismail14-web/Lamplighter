import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 p-6 text-center">
      <h1 className="text-5xl">No lamp here</h1>
      <p className="text-soft">This page doesn&apos;t exist, or it was removed.</p>
      <Link href="/" className="pill pill-ink">Back to the start</Link>
    </main>
  );
}
