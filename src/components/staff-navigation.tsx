"use client";

import { useTranslator } from "@/components/preference-controls";

import { useEffect, useRef, useState } from "react";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createStore, useStore } from "zustand";

function createNavigation() {
  return createStore<{ open: boolean; setOpen: (open: boolean) => void }>()((set) => ({
    open: false, setOpen: (open) => set({ open }),
  }));
}

export function StaffNavigation({ shopId, owner }: { shopId: string; owner: boolean }) {
  const { t } = useTranslator();
  const [store] = useState(createNavigation);
  const open = useStore(store, (state) => state.open);
  const setOpen = useStore(store, (state) => state.setOpen);
  const reduced = useReducedMotion();
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => { setOpen(false); }, [pathname, setOpen]);
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) {
      if (typeof window.matchMedia === "function" && !window.matchMedia("(max-width: 690px)").matches) {
        setOpen(false);
        return;
      }
      element.showModal();
    }
    if (!open && element?.open) {
      element.close();
      trigger.current?.focus();
    }
  }, [open, setOpen]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 690px)");
    const change = () => { if (!query.matches) setOpen(false); };
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, [setOpen]);

  const renderLinks = () => <>
    <Link onClick={() => setOpen(false)} className="quiet" href={`/staff/${shopId}/jobs`}>{t("Repairs")}</Link>
    {owner && <Link onClick={() => setOpen(false)} className="quiet" href={`/staff/${shopId}/team`}>{t("Team")}</Link>}
    <Link onClick={() => setOpen(false)} className="quiet" href="/staff">{t("Your shops")}</Link>
  </>;

  return <>
    <nav className="staff-nav" aria-label={t("Staff")}>{renderLinks()}</nav>
    <div className="mobile-menu">
      <button ref={trigger} type="button" className="secondary" aria-expanded={open} aria-controls="staff-menu" onClick={() => setOpen(true)}>{t("Menu")}</button>
      <dialog ref={dialog} id="staff-menu" aria-label={t("Staff navigation")}
        onCancel={(event) => { event.preventDefault(); setOpen(false); }}>
        <MotionConfig reducedMotion="user">
          <motion.div initial={false} animate={open && !reduced ? { x: 0, opacity: 1 } : { x: reduced ? 0 : -8, opacity: reduced ? 1 : 0 }} transition={{ duration: reduced ? 0 : .18 }}>
            <button autoFocus type="button" className="secondary" onClick={() => setOpen(false)}>{t("Close menu")}</button>
            <nav aria-label={t("Staff mobile")}>{renderLinks()}</nav>
          </motion.div>
        </MotionConfig>
      </dialog>
    </div>
  </>;
}
