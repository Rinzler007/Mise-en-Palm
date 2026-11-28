import { useEffect, useRef, useState } from "react";
// Keep an off-screen mobile menu out of the keyboard order. While it is open,
// contain focus inside it and let Escape return to the menu-opening button.
export function useMobileNavigation(open: boolean, onClose: () => void) {
  const sidebarRef = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [isMobile, setIsMobile] = useState(
    () => window.matchMedia("(max-width: 1100px)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1100px)");
    const changed = () => {
      setIsMobile(query.matches);
      if (!query.matches) close.current();
    };
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  }, []);
  useEffect(() => {
    if (!open || !isMobile) return;
    const sidebar = sidebarRef.current;
    if (!sidebar) return;
    const previous = document.activeElement;
    const controls = () =>
      Array.from(
        sidebar.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]),[tabindex="0"]',
        ),
      );
    controls()[0]?.focus();
    const keydown = (event: KeyboardEvent) => {
      // A native dialog owns keyboard interaction while it is open.
      if (event.defaultPrevented || document.querySelector("dialog[open]"))
        return;
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = controls();
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, [open, isMobile]);
  return { sidebarRef, isMobile };
}
