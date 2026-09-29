import Link from "next/link";
import { ChevronLeft } from "./icons";

export function PageHeader({
  title,
  back,
  action,
}: {
  title: string;
  back?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-center gap-2">
      {back && (
        <Link href={back} className="-ml-2 rounded-lg p-2 text-muted" aria-label="戻る">
          <ChevronLeft />
        </Link>
      )}
      <h1 className="flex-1 text-xl font-bold">{title}</h1>
      {action}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p className="rounded-xl bg-[var(--st-no-show-bg)] px-3 py-2 text-sm text-danger">{message}</p>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted">{children}</p>;
}
