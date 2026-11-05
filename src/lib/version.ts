/** 今動いているデプロイの識別子(Vercel のシステム環境変数)。ローカルでは空 */
export function currentVersion(): string {
  return process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "";
}
