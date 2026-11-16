import { estimateSegments, SMS_MAX_LENGTH, smsLength } from "@/lib/domain/sms";

/** 文字数と通数の目安(SMS は 70 文字で 1 通) */
export function SmsCounter({ text }: { text: string }) {
  const len = smsLength(text);
  const seg = estimateSegments(len);
  const over = len > SMS_MAX_LENGTH;
  return (
    <span className={`text-[12px] tabular-nums ${over ? "text-danger" : seg > 1 ? "text-warning" : "text-subtle"}`}>
      {len} / 70 文字{seg > 1 && ` ・ ${seg} 通分の料金`}
      {over && `（${SMS_MAX_LENGTH} 文字まで）`}
    </span>
  );
}
