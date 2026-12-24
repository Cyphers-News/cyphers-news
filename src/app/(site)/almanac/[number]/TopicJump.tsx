"use client";

import { useEffect } from "react";
import styles from "../almanac.module.css";

/** With ?topic=god-and-christ in the address, scroll to that section and light it, as #god-and-christ would. */
export function TopicJump({ id }: { id: string }) {
  useEffect(() => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: "start" });
    el.classList.add(styles.topicLit);
    const t = setTimeout(() => el.classList.remove(styles.topicLit), 2500);
    return () => clearTimeout(t);
  }, [id]);
  return null;
}
