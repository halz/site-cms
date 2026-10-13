import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { jstDate } from "@/lib/domain/time";
import { getMember } from "@/lib/member";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "お客様情報" };

export default async function ProfilePage() {
  const member = await getMember();
  if (!member) redirect("/book/login?next=/book/mypage/profile");
  return (
    <div className="space-y-4">
      <Link href="/book/mypage" className="text-[13px] text-accent underline">
        ← マイページ
      </Link>
      <h1 className="text-[20px] font-semibold tracking-tight">お客様情報</h1>
      <ProfileForm
        today={jstDate()}
        p={{
          name: member.name,
          kana: member.kana ?? "",
          phone: member.phone ?? "",
          birthday: member.birthday ?? "",
          allowContact: member.allowContact,
        }}
      />
    </div>
  );
}
