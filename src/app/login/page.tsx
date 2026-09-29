import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "ログイン" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-accent font-serif text-3xl font-bold text-accent-ink">
          R
        </div>
        <h1 className="text-xl font-bold">Rota Hair 管理</h1>
      </div>
      <LoginForm next={typeof next === "string" ? next : "/"} />
    </main>
  );
}
