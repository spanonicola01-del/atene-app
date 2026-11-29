// Generato da scripts/build-tokens.py: non modificare a mano.
export const tokens = {
  "light": {
    "bg": "#ffffff",
    "surface": "#f6f7f9",
    "surface-2": "#eceff3",
    "border": "#e1e5ea",
    "border-input": "#7b8490",
    "text": "#15191e",
    "text-muted": "#59626e",
    "accent": "#3a4a5e",
    "accent-hover": "#2c3a4b",
    "on-accent": "#ffffff",
    "accent-soft": "#e7ecf2",
    "focus": "#2a64d6",
    "danger": "#b42318",
    "on-danger": "#ffffff",
    "danger-soft": "#fdecea",
    "warning": "#985407",
    "warning-soft": "#fcf1df",
    "success": "#1b6b40",
    "success-soft": "#e5f3ea",
    "highlight": "#fff0a3",
    "overlay": "#0b0e12"
  },
  "dark": {
    "bg": "#111418",
    "surface": "#181c21",
    "surface-2": "#21262d",
    "border": "#2d333b",
    "border-input": "#7d8691",
    "text": "#e7eaee",
    "text-muted": "#a2abb6",
    "accent": "#a9bbcf",
    "accent-hover": "#c2d0de",
    "on-accent": "#111418",
    "accent-soft": "#25303c",
    "focus": "#79a6ff",
    "danger": "#f4786f",
    "on-danger": "#111418",
    "danger-soft": "#3b1e1c",
    "warning": "#e8a94d",
    "warning-soft": "#382a13",
    "success": "#62c690",
    "success-soft": "#17301f",
    "highlight": "#5b4b0f",
    "overlay": "#000000"
  },
  "type": {
    "xs": {
      "size": 12,
      "line": 16,
      "weight": 500
    },
    "sm": {
      "size": 14,
      "line": 20,
      "weight": 400
    },
    "base": {
      "size": 16,
      "line": 24,
      "weight": 400
    },
    "reading": {
      "size": 17,
      "line": 28,
      "weight": 400,
      "font": "serif"
    },
    "lg": {
      "size": 20,
      "line": 28,
      "weight": 600
    },
    "xl": {
      "size": 26,
      "line": 32,
      "weight": 650
    },
    "display": {
      "size": 36,
      "line": 42,
      "weight": 700
    }
  },
  "space": [
    0,
    4,
    8,
    12,
    16,
    20,
    24,
    32,
    40,
    48,
    64
  ],
  "radius": {
    "sm": 6,
    "md": 8,
    "lg": 12,
    "pill": 999
  },
  "motion": {
    "fast": "120ms",
    "base": "200ms",
    "slow": "320ms",
    "ease": "cubic-bezier(.2,.8,.2,1)"
  },
  "layout": {
    "sidebar": 264,
    "sidebar-collapsed": 64,
    "header": 56,
    "chat-column": 760,
    "side-panel": 400,
    "page-max": 1200,
    "touch-target": 44,
    "breakpoints": {
      "sm": 640,
      "md": 768,
      "lg": 1024,
      "xl": 1280
    }
  }
} as const;
export type ColorRole = keyof typeof tokens.light;
