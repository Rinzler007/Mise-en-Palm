import { useLayoutEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";
export default function Modal({
  title,
  onClose,
  children,
  wide = false,
  page = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  page?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    // The native dialog contains keyboard focus. Remember where to return it.
    const previousFocus = document.activeElement;
    const el = ref.current;
    el?.showModal();
    el?.focus({ preventScroll: true });
    el?.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const listener = (e: Event) => {
      e.preventDefault();
      close.current();
    };
    el?.addEventListener("cancel", listener);
    return () => {
      el?.removeEventListener("cancel", listener);
      el?.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
        previousFocus.focus({ preventScroll: true });
      else document.getElementById("main")?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      className={`modal ${wide ? "wide" : ""} ${page ? "recipe-page" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <div className="modal-heading">
        <h2 id={titleId} className={page ? "visually-hidden" : undefined}>
          {title}
        </h2>
        {page && (
          <a className="recipe-page-wordmark" href="/">
            mise en palm
          </a>
        )}
        {page ? (
          <a
            className="back-link"
            href="/?view=recipes"
            onClick={(e) => {
              e.preventDefault();
              onClose();
            }}
          >
            <span aria-hidden="true">←</span> Back to recipes
          </a>
        ) : (
          <button
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={21} />
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}
