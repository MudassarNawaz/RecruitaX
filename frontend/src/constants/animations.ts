// src/constants/animations.ts
// Framer Motion animation variants — DO NOT redefine inline, always import from here

import type { Variants } from 'framer-motion';

export const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 20 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' } },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  show:   { opacity: 1, transition: { duration: 0.3 } },
};

export const staggerContainer: Variants = {
  hidden: {},
  show:   { transition: { staggerChildren: 0.06, delayChildren: 0.1 } },
};

export const cardHover: Variants = {
  rest:  { y: 0,  borderColor: 'rgba(var(--neutral-rgb),0.06)' },
  hover: { y: -2, borderColor: 'rgba(0,212,255,0.20)', transition: { duration: 0.2 } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.95 },
  show:   { opacity: 1, scale: 1,   transition: { duration: 0.3 } },
};

export const slideFromRight: Variants = {
  hidden: { opacity: 0, x: 40  },
  show:   { opacity: 1, x: 0,  transition: { duration: 0.4 } },
};

export const slideFromLeft: Variants = {
  hidden: { opacity: 0, x: -40 },
  show:   { opacity: 1, x: 0,  transition: { duration: 0.4 } },
};

export const slideDown: Variants = {
  hidden: { opacity: 0, y: -10, scaleY: 0.95 },
  show:   { opacity: 1, y: 0,  scaleY: 1, transition: { duration: 0.25 } },
  exit:   { opacity: 0, y: -10, scaleY: 0.95, transition: { duration: 0.2 } },
};

export const overlayFade: Variants = {
  hidden: { opacity: 0 },
  show:   { opacity: 1, transition: { duration: 0.3 } },
  exit:   { opacity: 0, transition: { duration: 0.2 } },
};

export const slideOverPanel: Variants = {
  hidden: { x: 360, opacity: 0 },
  show:   { x: 0,   opacity: 1, transition: { type: 'spring', damping: 30, stiffness: 300 } },
  exit:   { x: 360, opacity: 0, transition: { duration: 0.25 } },
};

export const leaderboardRow: Variants = {
  hidden: { opacity: 0, x: 20 },
  show:   { opacity: 1, x: 0,  transition: { duration: 0.3 } },
};

export const countUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};
