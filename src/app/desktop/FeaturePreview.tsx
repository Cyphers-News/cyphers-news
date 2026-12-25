"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import s from "./desktop.module.css";

const features = ["Calculator", "Log", "Sync", "Index"];
const interval = 6000;

const paths = ["/desktop/calculator", "/desktop/tour/log", "/desktop/tour/sync", "/almanac"];

export function FeaturePreview() {
  const frame = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const resize = new ResizeObserver(([entry]) => setSize(entry.contentRect));
    resize.observe(stage.current!);
    return () => resize.disconnect();
  }, []);
  const scale = size.width / (index === 0 ? 980 : size.width < 450 ? 625 : 960);
  const startX = useRef<number | null>(null);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setPaused(motion.matches);
    syncMotion();
    motion.addEventListener("change", syncMotion);
    let onscreen = false;
    const syncVisibility = () => setVisible(onscreen && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      onscreen = entry.isIntersecting && entry.intersectionRatio >= 0.25;
      syncVisibility();
    }, { threshold: 0.25 });
    observer.observe(frame.current!);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
      motion.removeEventListener("change", syncMotion);
    };
  }, []);

  useEffect(() => {
    if (!visible || paused) return;
    const timer = window.setInterval(() => setIndex(i => (i + 1) % features.length), interval);
    return () => window.clearInterval(timer);
  }, [visible, paused]);

  function select(i: number) {
    setIndex((i + features.length) % features.length);
    setPaused(true);
  }

  return <div className={s.window} ref={frame} role="region" aria-label="Desktop feature preview"
    onKeyDown={event => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        select(index + (event.key === "ArrowLeft" ? -1 : 1));
      }
    }}>
    <div className={s.bar}>
      <Image src="/res/cyphers-glitch.png" alt="" width={26} height={26} />
      <b>Cyphers Desktop</b>
      <button type="button" aria-label={paused ? "Play preview" : "Pause preview"} onClick={() => setPaused(!paused)}>
        <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
          <path d={paused ? "M5 3L17 10L5 17Z" : "M4 3H8V17H4ZM12 3H16V17H12Z"} />
        </svg>
      </button>
    </div>
    <div ref={stage} className={s.stage}
      onTouchStart={e => { startX.current = e.touches[0].clientX; }}
      onTouchEnd={e => {
        if (startX.current === null) return;
        const delta = e.changedTouches[0].clientX - startX.current;
        if (Math.abs(delta) > 50) select(index + (delta < 0 ? 1 : -1));
        startX.current = null;
      }}>
      {visible && scale > 0 && <div key={index} className={s.scene} inert>
        <iframe title={features[index] + " preview"} src={paths[index]} tabIndex={-1}
          style={{ width: size.width / scale, height: size.height / scale, transform: `scale(${scale})` }} />
      </div>}
    </div>
    <div className={s.keys} role="group" aria-label="Choose a sample">
      {features.map((name,i) =>
        <button type="button" key={name} aria-pressed={i === index} onClick={() => select(i)}>
          <kbd aria-hidden="true">{i+1}</kbd>{name}
          {i === index && !paused && visible && <i style={{ animationDuration: interval + "ms" }} />}
        </button>)}
    </div>
  </div>;
}
