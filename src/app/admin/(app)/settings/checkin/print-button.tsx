"use client";

/** QR コードを A4 1 枚の掲示用に印刷する(別ウィンドウで印刷ダイアログ) */
export function PrintQrButton({ svg, url }: { svg: string; url: string }) {
  return (
    <button
      type="button"
      className="btn-secondary"
      onClick={() => {
        const w = window.open("", "_blank", "width=600,height=800");
        if (!w) return;
        w.document.write(
          `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>チェックイン QR</title>` +
            `<style>body{font-family:system-ui,sans-serif;text-align:center;padding:40px}svg{width:70vw;max-width:480px;height:auto}h1{font-size:28px;margin:0 0 8px}p{color:#555;font-size:16px;word-break:break-all}</style></head>` +
            `<body><h1>チェックインはこちら</h1><p>スマホのカメラで読み取ってください</p>${svg}<p>${url}</p></body></html>`,
        );
        w.document.close();
        w.focus();
        setTimeout(() => w.print(), 300);
      }}
    >
      QR を印刷
    </button>
  );
}
