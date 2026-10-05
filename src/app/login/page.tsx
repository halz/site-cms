import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "ログイン" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-[360px] overflow-hidden rounded-xl border border-line-strong bg-popover shadow-overlay">
        <div className="flex items-center gap-3 border-b border-line-strong px-6 py-5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-[16px] font-semibold shadow-raised">R</span>
          <div>
            <h1 className="text-[16px] leading-none font-semibold">Rota Hair</h1>
            <p className="mt-1.5 text-[12px] leading-none text-subtle">サロン管理にログイン</p>
          </div>
        </div>
        <LoginForm next={typeof next === "string" ? next : "/"} />
      </div>
    </main>
  );
}
