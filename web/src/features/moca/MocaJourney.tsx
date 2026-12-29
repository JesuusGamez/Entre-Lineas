"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./moca.module.css";

function MocaVisit() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 1950);
    const onPreferenceChange = () => { if (reducedMotion.matches) setVisible(false); };
    reducedMotion.addEventListener("change", onPreferenceChange);
    return () => {
      window.clearTimeout(timer);
      reducedMotion.removeEventListener("change", onPreferenceChange);
    };
  }, []);
  return visible ? <div className={styles.visit} aria-hidden="true"><span className={styles.paw}/><span className={styles.sprite}/></div> : null;
}

export function MocaJourney() {
  const pathname = usePathname();
  return <MocaVisit key={pathname}/>;
}
