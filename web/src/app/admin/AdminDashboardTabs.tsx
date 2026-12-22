"use client";

import { useState, type ReactNode } from "react";
import styles from "./products/admin.module.css";

type Section = { id: string; label: string; content: ReactNode };

export function AdminDashboardTabs({ sections, initialTab }: { sections: Section[]; initialTab?: string }) {
  const start = sections.some((section) => section.id === initialTab) ? initialTab! : sections[0]?.id ?? "";
  const [selected, setSelected] = useState(start);
  const current = sections.find((section) => section.id === selected) ?? sections[0];
  return <section className={styles.adminWorkspace}>
    <nav className={styles.adminTabs} aria-label="Secciones de administración" role="tablist">
      {sections.map((section) => <button key={section.id} id={`tab-${section.id}`} type="button" role="tab" aria-selected={selected === section.id} aria-controls={`panel-${section.id}`} onClick={() => setSelected(section.id)}>{section.label}</button>)}
    </nav>
    {current && <div id={`panel-${current.id}`} role="tabpanel" aria-labelledby={`tab-${current.id}`} className={styles.adminTabContent}>{current.content}</div>}
  </section>;
}
