import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react';
import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useMediaQuery } from '../lib/useMediaQuery';

/**
 * Bottom sheet on phones (drag the handle or header down to dismiss),
 * centered dialog on wider screens. Closes on Escape and backdrop tap.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'auto',
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'auto' | 'tall';
  labelledBy?: string;
}) {
  const wide = useMediaQuery('(min-width: 720px)');
  const drag = useDragControls();
  const panel = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    restoreFocus.current = document.activeElement as HTMLElement;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => {
      const target = panel.current?.querySelector<HTMLElement>('[data-autofocus]') ?? panel.current;
      target?.focus({ preventScroll: true });
    }, 60);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      clearTimeout(t);
      restoreFocus.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 600) onClose();
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="sheet-root">
          <motion.div
            className="sheet-scrim"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            aria-label={labelledBy ? undefined : typeof title === 'string' ? title : undefined}
            tabIndex={-1}
            className={`sheet ${wide ? 'sheet-dialog' : 'sheet-bottom'} ${size === 'tall' ? 'sheet-tall' : ''}`}
            initial={wide ? { opacity: 0, scale: 0.96, y: 8 } : { y: '100%' }}
            animate={wide ? { opacity: 1, scale: 1, y: 0 } : { y: 0 }}
            exit={wide ? { opacity: 0, scale: 0.97, y: 4 } : { y: '100%' }}
            transition={wide ? { duration: 0.18, ease: [0.22, 1, 0.36, 1] } : { type: 'spring', stiffness: 420, damping: 40, mass: 0.9 }}
            drag={wide ? false : 'y'}
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            <div className="sheet-head" onPointerDown={(e) => !wide && drag.start(e)}>
              {!wide && <span className="sheet-handle" />}
              {title !== undefined && (
                <div className="sheet-titlebar">
                  <h2 className="t-h3" id={labelledBy}>
                    {title}
                  </h2>
                  <button className="icon-btn" onClick={onClose} aria-label="Close">
                    <X size={20} />
                  </button>
                </div>
              )}
            </div>
            <div className="sheet-body">{children}</div>
            {footer && <div className="sheet-footer">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function ActionList({ children }: { children: ReactNode }) {
  return <div className="action-list">{children}</div>;
}

export function Action({ icon, children, onClick, danger }: { icon: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button className={`action ${danger ? 'is-danger' : ''}`} onClick={onClick}>
      <span className="action-icon">{icon}</span>
      {children}
    </button>
  );
}
