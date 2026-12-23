import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: 'center' | 'sheet-mobile';
  children: React.ReactNode;
}

export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  variant = 'sheet-mobile',
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => {
      dialog.returnValue = '';
      onCloseRef.current();
    };

    dialog.addEventListener('close', handleNativeClose);

    // Coordinate-based light-dismiss fallback for browsers without <dialog closedby> (e.g. Safari)
    let cleanupFallback: (() => void) | undefined;
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };

      let pressedOutside = false;

      const handlePointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };

      const handlePointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e) && dialog.open) {
          dialog.close();
        }
        pressedOutside = false;
      };

      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);

      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', handlePointerDown);
        dialog.removeEventListener('pointerup', handlePointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      cleanupFallback?.();
    };
  }, []);

  const layoutClassName =
    variant === 'sheet-mobile'
      ? 'mt-auto mb-0 mx-0 w-full max-w-full rounded-t-2xl rounded-b-none max-h-[88dvh] md:m-auto md:w-[calc(100%-32px)] md:max-w-[440px] md:rounded-2xl md:max-h-[calc(100dvh-48px)]'
      : 'm-auto w-[calc(100%-32px)] max-w-[440px] rounded-2xl max-h-[calc(100dvh-48px)]';

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      className={`open:flex open:flex-col p-0 overflow-hidden shadow-xl ${layoutClassName}`}
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {variant === 'sheet-mobile' && (
        <div
          aria-hidden="true"
          className="flex justify-center pt-2.5 pb-1 md:hidden shrink-0"
        >
          <span
            className="h-1 w-10 rounded-full"
            style={{ backgroundColor: 'var(--border-subtle)' }}
          />
        </div>
      )}

      <div
        className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 shrink-0"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="min-w-0 flex-1 pt-1">
          <h2
            id={titleId}
            className="text-lg font-semibold leading-snug tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            {title}
          </h2>
          {subtitle && (
            <p
              className="mt-1 text-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {subtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Đóng"
          className="shrink-0 flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg transition-colors cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X size={20} strokeWidth={1.5} />
        </button>
      </div>

      <div
        className="overflow-y-auto px-5 py-4"
        style={{
          paddingBottom:
            variant === 'sheet-mobile'
              ? 'calc(20px + env(safe-area-inset-bottom))'
              : '20px',
        }}
      >
        {children}
      </div>
    </dialog>
  );
}
