// LP の編集画面・管理ページが使う、サロンの管理画面の部品(アイコン・タグ・ページの見出し・送信ボタンなど)。
// LP を別のアプリへ切り出すときは、ここを差し替える(公開ページの表示 src/lp/ui は、これらを使わない)
export * from "@/components/icons";
export * from "@/components/editor-icons";
export { Tag } from "@/components/ui";
export type { TagTone } from "@/lib/labels";
export { FormError, PageHeader, Toolbar } from "@/components/page-header";
export { SubmitButton } from "@/components/submit-button";
export { CopyButton } from "@/components/copy-button";
export { KeepForm } from "@/components/keep-form";
export { resizeImage } from "@/lib/image";
