/** スタッフ(共通パスワードでのログイン)に許可する操作。Godmode は常にすべてできる */
export type PermissionSettings = {
  staffCanEditSale: boolean; // 会計の修正
  staffCanVoidSale: boolean; // 会計の削除
  staffCanManageSms: boolean; // SMS 連携の設定(API トークンなど)を見る・変える
};

export const DEFAULT_PERMISSIONS: PermissionSettings = { staffCanEditSale: false, staffCanVoidSale: false, staffCanManageSms: false };

export function normalizePermissions(v: unknown): PermissionSettings {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof PermissionSettings, unknown>>;
  return { staffCanEditSale: o.staffCanEditSale === true, staffCanVoidSale: o.staffCanVoidSale === true, staffCanManageSms: o.staffCanManageSms === true };
}

type Role = "god" | "staff" | null;

/** 会計を修正できるか */
export function mayEditSale(role: Role, p: PermissionSettings): boolean {
  return role === "god" || (role === "staff" && p.staffCanEditSale);
}

/** 会計を削除できるか */
export function mayVoidSale(role: Role, p: PermissionSettings): boolean {
  return role === "god" || (role === "staff" && p.staffCanVoidSale);
}

/** SMS 連携の設定を見る・変えられるか(Godmode は常に可。スタッフは SMS 機能がオンで、権限で許可されているときだけ) */
export function mayManageSms(role: Role, p: PermissionSettings, smsEnabled: boolean): boolean {
  return role === "god" || (role === "staff" && smsEnabled && p.staffCanManageSms);
}
