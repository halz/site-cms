import { isEmbedSession } from "@/lib/mycrm/embed-view";

/** 「見るだけです」の案内。MyCRM の中から入った人には、変えられる場所(新しいタブの MyCMS)を示す */
export async function ReadOnlyNote() {
  if (await isEmbedSession()) {
    return (
      <p className="banner-warning text-[13px]" data-embed-readonly>
        見るだけです。変えるには、新しいタブで MyCMS を開き、オーナーのパスワードで入ってください。{" "}
        <a href="/admin" target="_blank" rel="noopener noreferrer" data-new-tab className="underline">
          MyCMS を新しいタブで開く
        </a>
      </p>
    );
  }
  return <p className="banner-warning text-[13px]">見るだけです。変更は、LP を公開できる人（オーナー、または設定 → 権限で許可されたスタッフ）ができます。</p>;
}
