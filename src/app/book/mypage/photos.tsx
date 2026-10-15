"use client";

import { useActionState, useTransition } from "react";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { MAX_PHOTOS_PER_RESERVATION } from "@/lib/domain/reservation-photo";
import { addMyReservationPhoto, removeMyReservationPhoto, type PhotoState } from "../actions";
import { PhotoInput } from "../photo-input";

type Photo = { id: number };

/** 予約カードの参考画像: サムネイル・削除・追加 */
export function ReservationPhotos({ reservationId, photos, canEdit, enabled }: { reservationId: number; photos: Photo[]; canEdit: boolean; enabled: boolean }) {
  const [state, action] = useActionState<PhotoState, FormData>(addMyReservationPhoto.bind(null, reservationId), null);
  const [pending, start] = useTransition();
  if (!photos.length && !(canEdit && enabled)) return null;
  return (
    <div className="space-y-2 border-t border-border pt-2">
      <p className="text-[12px] text-subtle">参考画像</p>
      {photos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {photos.map((p) => (
            <div key={p.id} className="relative">
              <a href={`/api/book/photos/${p.id}`} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- 本人の写真(認可付き API) */}
                <img src={`/api/book/photos/${p.id}`} alt="" className="size-20 rounded-lg border border-border object-cover" />
              </a>
              {canEdit && (
                <button
                  type="button"
                  className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full bg-foreground text-[12px] leading-none text-background shadow"
                  aria-label="この写真を削除"
                  disabled={pending}
                  onClick={() => confirm("この写真を削除しますか？") && start(() => removeMyReservationPhoto(p.id))}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {canEdit && enabled && photos.length < MAX_PHOTOS_PER_RESERVATION && (
        <form key={photos.length} action={action} className="flex flex-wrap items-start gap-2">
          <PhotoInput max={MAX_PHOTOS_PER_RESERVATION} initial={photos.length} />
          <SubmitButton className="btn-primary">送る</SubmitButton>
          <FormError message={state?.error} />
        </form>
      )}
    </div>
  );
}
