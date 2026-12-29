"use client";

import { useEffect, useState } from "react";
import styles from "./moca.module.css";

export function MocaPurchaseCelebration() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 1500);
    const onPreferenceChange = () => { if (reducedMotion.matches) setVisible(false); };
    reducedMotion.addEventListener("change", onPreferenceChange);
    return () => {
      window.clearTimeout(timer);
      reducedMotion.removeEventListener("change", onPreferenceChange);
    };
  }, []);
  return visible ? <div className={styles.celebration} aria-hidden="true"><span className={styles.purchaseFrames}/></div> : null;
}
