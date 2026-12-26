"use client";

export default function Broken() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 p-6 text-center">
      <h1 className="text-5xl">That didn&apos;t work</h1>
      <p className="text-soft">Something went wrong on our side. Your sites are still being watched.</p>
      <button className="pill pill-ink" onClick={() => location.reload()}>Try again</button>
    </main>
  );
}
