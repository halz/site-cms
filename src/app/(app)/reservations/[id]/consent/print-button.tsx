"use client";

export function PrintButton() {
  return (
    <button type="button" className="btn-secondary" onClick={() => window.print()}>
      印刷 / PDF
    </button>
  );
}
