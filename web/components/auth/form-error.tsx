import * as React from "react";

/** Satır içi hata: aria-live ile duyurulur, gönderimde odaklanır. */
export const FormError = React.forwardRef<HTMLDivElement, { message: string | null }>(function FormError({ message }, ref) {
  return (
    <div ref={ref} tabIndex={-1} role="alert" aria-live="polite" className="outline-none">
      {message && (
        <p className="border-l-2 border-bad pl-3 text-sm text-bad">
          <span className="font-semibold">Hata: </span>
          {message}
        </p>
      )}
    </div>
  );
});
