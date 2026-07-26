import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/* ---------------------------------------------------------------------------
   prefersReducedMotion — read once, then react to changes. Every Tier-1
   effect gates on this in addition to the CSS media query, because JS-driven
   motion (count-ups, spotlight, loops) can't be stopped from a stylesheet.
   ------------------------------------------------------------------------ */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    const observer = new MutationObserver(() => {
      setReduced(mq.matches || document.documentElement.dataset.reducedMotion === 'true');
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-reduced-motion'] });
    return () => {
      mq.removeEventListener('change', on);
      observer.disconnect();
    };
  }, []);
  return reduced;
}

/* ---------------------------------------------------------------------------
   useReveal — scroll reveal that fires ONCE. Deliberately never re-animates on
   scroll-up; re-triggering reveals is the fastest way to make a page feel
   cheap.
   ------------------------------------------------------------------------ */
export function useReveal(options = {}) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!('IntersectionObserver' in window)) {
      el.classList.add('is-in');
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.08, ...options }
    );
    const targets = el.matches('.reveal') ? [el] : el.querySelectorAll('.reveal');
    targets.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, [options.rootMargin, options.threshold]);
  return ref;
}

/* ---------------------------------------------------------------------------
   useInView — plain visibility flag, used to pause off-screen loops.
   ------------------------------------------------------------------------ */
export function useInView(threshold = 0.15) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) {
      setInView(true);
      return undefined;
    }
    const io = new IntersectionObserver((e) => setInView(e[0].isIntersecting), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, inView];
}

/* ---------------------------------------------------------------------------
   useCountUp — tweens a figure from 0 on first view. Monospace + tabular-nums
   at the call site keeps the width stable so nothing reflows mid-count.
   ------------------------------------------------------------------------ */
export function useCountUp(target, { duration = 1200, decimals = 0, start = false } = {}) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(reduced || !start ? target : 0);
  const raf = useRef(0);

  useEffect(() => {
    if (reduced || !start) {
      setValue(target);
      return undefined;
    }
    const t0 = performance.now();
    const from = 0;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - (1 - p) ** 3;
      setValue(from + (target - from) * eased);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [target, duration, start, reduced]);

  return decimals ? value.toFixed(decimals) : Math.round(value).toLocaleString('en-US');
}

/* ---------------------------------------------------------------------------
   useSpotlight — faint radial highlight tracking the pointer. Writes a CSS
   custom property from a throttled pointermove; desktop pointers only.
   ------------------------------------------------------------------------ */
export function useSpotlight() {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return undefined;
    if (!window.matchMedia('(pointer: fine)').matches) return undefined;
    let queued = false;
    let lx = 0;
    let ly = 0;
    const apply = () => {
      queued = false;
      el.style.setProperty('--mx', `${lx}px`);
      el.style.setProperty('--my', `${ly}px`);
    };
    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      lx = e.clientX - r.left;
      ly = e.clientY - r.top;
      if (!queued) {
        queued = true;
        requestAnimationFrame(apply);
      }
    };
    el.addEventListener('pointermove', onMove);
    return () => el.removeEventListener('pointermove', onMove);
  }, [reduced]);
  return ref;
}

/* ---------------------------------------------------------------------------
   useMagnetic — primary CTAs drift <=6px toward the cursor and spring back.
   Any more travel than this reads as a gimmick.
   ------------------------------------------------------------------------ */
export function useMagnetic(strength = 6, radius = 100) {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return undefined;
    if (!window.matchMedia('(pointer: fine)').matches) return undefined;

    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > radius + Math.max(r.width, r.height) / 2) {
        el.style.transform = '';
        return;
      }
      const k = Math.max(0, 1 - dist / (radius * 2));
      el.style.transform = `translate3d(${(dx / radius) * strength * k}px, ${(dy / radius) * strength * k}px, 0)`;
    };
    const onLeave = () => {
      el.style.transition = `transform var(--m1-magnet) var(--m1-spring)`;
      el.style.transform = '';
      setTimeout(() => { if (el) el.style.transition = ''; }, 340);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [strength, radius, reduced]);
  return ref;
}

/* ---------------------------------------------------------------------------
   useParallax — <=40px of travel, transform only.
   ------------------------------------------------------------------------ */
export function useParallax(amount = 28) {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return undefined;
    let queued = false;
    const apply = () => {
      queued = false;
      const r = el.getBoundingClientRect();
      const progress = (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight;
      el.style.transform = `translate3d(0, ${Math.max(-1, Math.min(1, progress)) * -amount}px, 0)`;
    };
    const onScroll = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(apply);
      }
    };
    apply();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [amount, reduced]);
  return ref;
}

/* ---------------------------------------------------------------------------
   useOnClickOutside / useEscape — every popover, menu and dialog uses both.
   ------------------------------------------------------------------------ */
export function useOnClickOutside(ref, handler, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const on = (e) => {
      if (!ref.current || ref.current.contains(e.target)) return;
      handler(e);
    };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, [ref, handler, active]);
}

export function useEscape(handler, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const on = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        handler(e);
      }
    };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, [handler, active]);
}

/* Focus trap for dialogs — Tab cycles inside, focus returns to the trigger. */
export function useFocusTrap(active) {
  const ref = useRef(null);
  const restore = useRef(null);
  useLayoutEffect(() => {
    if (!active) return undefined;
    restore.current = document.activeElement;
    const el = ref.current;
    const focusables = () =>
      Array.from(
        el?.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])') || []
      ).filter((n) => !n.disabled && n.offsetParent !== null);
    const first = focusables()[0];
    if (first) first.focus();
    const onKey = (e) => {
      if (e.key !== 'Tab') return;
      const list = focusables();
      if (!list.length) return;
      const idx = list.indexOf(document.activeElement);
      if (e.shiftKey && idx <= 0) {
        e.preventDefault();
        list[list.length - 1].focus();
      } else if (!e.shiftKey && idx === list.length - 1) {
        e.preventDefault();
        list[0].focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (restore.current && restore.current.focus) restore.current.focus();
    };
  }, [active]);
  return ref;
}

/* Toast queue with a 2.2s auto-dismiss, matching the design's timing. */
export function useToast() {
  const [toast, setToast] = useState(null);
  const timer = useRef(0);
  const push = useCallback((msg) => {
    setToast(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2200);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [toast, push];
}

/* localStorage-backed state, used for theme and panel layout preferences. */
export function usePersisted(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initial : JSON.parse(raw);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore quota */
    }
  }, [key, value]);
  return [value, setValue];
}
