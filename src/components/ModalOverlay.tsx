import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from 'react';

type ModalOverlayProps = ComponentPropsWithoutRef<'dialog'> & {
  onDismiss?: () => void;
};

export function ModalOverlay({ onDismiss, className = '', ...props }: ModalOverlayProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // Native dialogs isolate focus and restore it to the trigger, including stacked PIN prompts.
    if (typeof dialog.showModal !== 'function') {
      dialog.open = true;
      return;
    }
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-modal="true"
      className={`bb-modal ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss?.();
      }}
      {...props}
    />
  );
}
