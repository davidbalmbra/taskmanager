"use client";

import { animate, motion, useInView, useMotionValue, useTransform, type HTMLMotionProps } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "./ui";

export const spring = { type: "spring", stiffness: 260, damping: 24 } as const;

export function FadeIn({ delay = 0, y = 16, ...props }: HTMLMotionProps<"div"> & { delay?: number; y?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y, filter: "blur(6px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ ...spring, delay }}
      {...props}
    />
  );
}

export function Stagger({ children, className, gap = 0.06 }: { children: ReactNode; className?: string; gap?: number }) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: gap } } }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ className, ...props }: HTMLMotionProps<"div">) {
  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y: 18, scale: 0.97 },
        show: { opacity: 1, y: 0, scale: 1, transition: spring },
      }}
      {...props}
    />
  );
}

/** Card that tilts slightly towards the cursor. */
export function TiltCard({ children, className }: { children: ReactNode; className?: string }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateX = useTransform(y, [-0.5, 0.5], [6, -6]);
  const rotateY = useTransform(x, [-0.5, 0.5], [-6, 6]);
  return (
    <motion.div
      className={className}
      style={{ rotateX, rotateY, transformPerspective: 800 }}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left) / r.width - 0.5);
        y.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onMouseLeave={() => {
        animate(x, 0, spring);
        animate(y, 0, spring);
      }}
      whileHover={{ scale: 1.02 }}
      transition={spring}
    >
      {children}
    </motion.div>
  );
}

/** Number that counts up when it scrolls into view. */
export function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    if (!inView || !ref.current) return;
    const node = ref.current;
    const controls = animate(0, value, {
      duration: 1.2,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => (node.textContent = Math.round(v).toLocaleString()),
    });
    return () => controls.stop();
  }, [inView, value]);
  return (
    <span ref={ref} className={className}>
      0
    </span>
  );
}

/** Slow-moving coloured blobs behind the auth screens. */
export function Aurora() {
  const blobs = [
    { c: "bg-[color-mix(in_oklab,var(--tm-aurora-1)_40%,transparent)]", s: "h-[38rem] w-[38rem]", x: ["-10%", "15%", "-10%"], y: ["-20%", "10%", "-20%"], d: 18 },
    { c: "bg-[color-mix(in_oklab,var(--tm-aurora-2)_30%,transparent)]", s: "h-[30rem] w-[30rem]", x: ["60%", "40%", "60%"], y: ["50%", "20%", "50%"], d: 22 },
    { c: "bg-[color-mix(in_oklab,var(--tm-aurora-3)_25%,transparent)]", s: "h-[26rem] w-[26rem]", x: ["10%", "45%", "10%"], y: ["60%", "70%", "60%"], d: 26 },
  ];
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-zinc-950">
      {blobs.map((b, i) => (
        <motion.div
          key={i}
          className={`absolute rounded-full blur-3xl ${b.c} ${b.s}`}
          animate={{ left: b.x, top: b.y, scale: [1, 1.15, 1] }}
          transition={{ duration: b.d, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,var(--color-zinc-950)_75%)]" />
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.6) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(ellipse at center, black 20%, transparent 70%)",
        }}
      />
    </div>
  );
}

/** Wraps a form error so it shakes in and out. */
export function FormError({ message, className }: { message?: string | null; className?: string }) {
  if (!message) return null;
  return (
    <motion.p
      key={message}
      initial={{ opacity: 0, x: 0 }}
      animate={{ opacity: 1, x: [0, -8, 8, -6, 6, -3, 0] }}
      transition={{ duration: 0.45 }}
      className={cn("rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300", className)}
      role="alert"
    >
      {message}
    </motion.p>
  );
}

export function Spinner() {
  return (
    <motion.span
      className="inline-block h-4 w-4 rounded-full border-2 border-white/30 border-t-white"
      animate={{ rotate: 360 }}
      transition={{ duration: 0.7, repeat: Infinity, ease: "linear" }}
    />
  );
}
