import { useEffect, useId, useRef } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Accessible native <dialog> confirmation modal following Modern Web Guidance:
 * - Uses native showModal() (no redundant role="dialog", aria-modal, or custom focus trap)
 * - Uses autofocus on the safe Cancel action for destructive confirmations
 * - Provides Safari pointerdown/pointerup fallback when closedby="any" is unsupported
 * - Resets dialog.returnValue on close to prevent stale choices leaking
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = true,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      const value = dialog.returnValue;
      dialog.returnValue = '';
      if (value === 'confirm') {
        onConfirm();
      } else {
        onCancel();
      }
    };

    dialog.addEventListener('close', handleClose);

    // Light-dismiss fallback when <dialog closedby="any"> is unsupported (e.g. Safari)
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close('cancel');
      }
      pressedOutside = false;
    };

    const needsLightDismissFallback =
      typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype);

    if (needsLightDismissFallback) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (needsLightDismissFallback) {
        dialog.removeEventListener('pointerdown', handlePointerDown);
        dialog.removeEventListener('pointerup', handlePointerUp);
      }
    };
  }, [onConfirm, onCancel]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="w-full max-w-md"
    >
      <div className="p-6 space-y-4">
        <h1 id={titleId} className="font-serif text-2xl font-bold text-navy-900">
          {title}
        </h1>
        <p id={descId} className="text-sm sm:text-base text-ink-700 leading-relaxed">
          {message}
        </p>
        <form method="dialog" className="pt-2 flex flex-wrap justify-end gap-3">
          {destructive && (
            <button
              type="submit"
              value="confirm"
              className="min-h-[44px] px-4 py-2 rounded-md bg-crimson-700 text-white font-semibold text-sm hover:bg-red-800 cursor-pointer"
            >
              {confirmLabel}
            </button>
          )}
          <button
            type="submit"
            value="cancel"
            autoFocus
            className="min-h-[44px] px-5 py-2 rounded-md border border-parchment-300 bg-white text-navy-900 font-semibold text-sm hover:bg-parchment-100 cursor-pointer"
          >
            {cancelLabel}
          </button>
          {!destructive && (
            <button
              type="submit"
              value="confirm"
              className="min-h-[44px] px-5 py-2 rounded-md bg-navy-900 text-white font-semibold text-sm hover:bg-navy-800 cursor-pointer"
            >
              {confirmLabel}
            </button>
          )}
        </form>
      </div>
    </dialog>
  );
}
