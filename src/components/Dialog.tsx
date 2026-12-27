import { X } from 'lucide-react';
import {
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { tr } from '@/lib/i18n';
import { PASTE_WARNING } from '@/lib/labels';
import { isDoubtful, subscribePaste } from '@/lib/paste';
import { ClosingContext } from './dialogs';
import { Button, IconButton } from './ui';

/**
 * A window built on the native <dialog>: the browser handles the focus and the Escape key.
 * When something was typed, closing asks before losing it.
 */
export function Dialog({
  title,
  onClose,
  children,
  footer,
  unsaved = false,
  wide = false,
  onSubmit,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  unsaved?: boolean;
  wide?: boolean;
  onSubmit?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [asking, setAsking] = useState(false);
  const isPasteDoubtful = useSyncExternalStore(subscribePaste, () => isDoubtful(ref.current));
  const isClosing = useContext(ClosingContext);
  // While it goes away, the window keeps its last content: the saved data may already say something else.
  const kept = useRef({ title, children, footer });
  if (!isClosing) kept.current = { title, children, footer };
  const drag = useRef<{ y: number; at: number } | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    // React's autoFocus runs before the window is shown, and does nothing: fields use data-autofocus instead.
    // Without one, the window itself gets the focus, so that phones do not open the keyboard for nothing.
    (dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog).focus();
    return () => {
      // Closing gives the focus back to the page, unless another window opened in the meantime.
      const active = document.activeElement;
      dialog.close();
      if (active instanceof HTMLElement && !dialog.contains(active)) active.focus();
    };
  }, []);

  const tryClose = (): void => {
    if (isClosing) return;
    if (unsaved) setAsking(true);
    else onClose();
  };

  // On a phone, the sheet can be pulled down by its header.
  const pull = (event: PointerEvent): number => Math.max(0, event.clientY - (drag.current?.y ?? event.clientY));
  const letGo = (event: PointerEvent): void => {
    const sheet = ref.current;
    if (!drag.current || !sheet) return;
    const distance = pull(event);
    const isFast = distance > 40 && distance / (event.timeStamp - drag.current.at) > 0.6;
    drag.current = null;
    sheet.style.transition = '';
    if (event.type === 'pointerup' && (distance > 130 || isFast)) {
      if (unsaved) sheet.style.translate = '';
      tryClose();
    } else sheet.style.translate = '';
  };

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      data-wide={wide}
      data-closing={isClosing}
      className="sheet outline-none"
      onCancel={(event) => {
        event.preventDefault();
        tryClose();
      }}
      onMouseDown={(event) => {
        if (event.target === ref.current) tryClose();
      }}
    >
      <form
        noValidate
        inert={isClosing}
        className="flex max-h-[inherit] flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isClosing) onSubmit?.();
        }}
      >
        <header
          className="relative flex items-center justify-between gap-3 pt-5 pb-1 ps-5 pe-3 before:absolute before:start-1/2 before:top-2 before:h-1 before:w-10 before:-translate-x-1/2 before:rounded-full before:bg-line-strong sm:pt-4 sm:ps-6 sm:pe-4 sm:before:hidden"
          style={{ touchAction: 'none' }}
          onPointerDown={(event) => {
            if (event.pointerType !== 'touch' || window.innerWidth >= 640) return;
            if ((event.target as Element).closest('button')) return;
            drag.current = { y: event.clientY, at: event.timeStamp };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (!drag.current || !ref.current) return;
            ref.current.style.transition = 'none';
            ref.current.style.translate = `0 ${pull(event)}px`;
          }}
          onPointerUp={letGo}
          onPointerCancel={letGo}
        >
          <h2 id={titleId} dir="auto" className="wide text-xl font-semibold wrap-anywhere">
            {kept.current.title}
          </h2>
          <IconButton icon={X} label={tr('Fermer', 'Close')} onClick={tryClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3 pb-5 sm:px-6">
          {kept.current.children}
        </div>
        {isPasteDoubtful && (
          <p role="status" className="bg-warn-soft px-5 py-2.5 text-sm font-medium text-warn sm:px-6">
            {PASTE_WARNING}
          </p>
        )}
        {asking ? (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 pt-3.5 sm:px-6 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
            <p className="me-auto font-medium" role="alert">
              {tr('Fermer sans enregistrer ?', 'Close without saving?')}
            </p>
            <Button look="danger" onClick={onClose}>
              {tr('Fermer', 'Close')}
            </Button>
            <Button look="primary" autoFocus onClick={() => setAsking(false)}>
              {tr('Continuer la saisie', 'Keep editing')}
            </Button>
          </footer>
        ) : (
          kept.current.footer && (
            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 pt-3.5 sm:px-6 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
              {kept.current.footer}
            </footer>
          )
        )}
      </form>
    </dialog>
  );
}
