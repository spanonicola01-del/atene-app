// Generato da scripts/build-tokens.py: non modificare a mano.
// Spacing: la scala 0-10 sostituisce quella di Tailwind (p-4 = 16px, p-7 = 32px).
module.exports = {
  "theme": {
    "colors": {
      "transparent": "transparent",
      "current": "currentColor",
      "bg": "var(--color-bg)",
      "surface": "var(--color-surface)",
      "surface-2": "var(--color-surface-2)",
      "border": "var(--color-border)",
      "border-input": "var(--color-border-input)",
      "text": "var(--color-text)",
      "text-muted": "var(--color-text-muted)",
      "accent": "var(--color-accent)",
      "accent-hover": "var(--color-accent-hover)",
      "on-accent": "var(--color-on-accent)",
      "accent-soft": "var(--color-accent-soft)",
      "focus": "var(--color-focus)",
      "danger": "var(--color-danger)",
      "on-danger": "var(--color-on-danger)",
      "danger-soft": "var(--color-danger-soft)",
      "warning": "var(--color-warning)",
      "warning-soft": "var(--color-warning-soft)",
      "success": "var(--color-success)",
      "success-soft": "var(--color-success-soft)",
      "highlight": "var(--color-highlight)",
      "overlay": "var(--color-overlay)"
    },
    "fontFamily": {
      "sans": [
        "var(--font-sans)"
      ],
      "serif": [
        "var(--font-serif)"
      ],
      "mono": [
        "var(--font-mono)"
      ]
    },
    "fontSize": {
      "xs": [
        "12px",
        {
          "lineHeight": "16px",
          "fontWeight": "500"
        }
      ],
      "sm": [
        "14px",
        {
          "lineHeight": "20px",
          "fontWeight": "400"
        }
      ],
      "base": [
        "16px",
        {
          "lineHeight": "24px",
          "fontWeight": "400"
        }
      ],
      "reading": [
        "17px",
        {
          "lineHeight": "28px",
          "fontWeight": "400"
        }
      ],
      "lg": [
        "20px",
        {
          "lineHeight": "28px",
          "fontWeight": "600"
        }
      ],
      "xl": [
        "26px",
        {
          "lineHeight": "32px",
          "fontWeight": "650"
        }
      ],
      "display": [
        "36px",
        {
          "lineHeight": "42px",
          "fontWeight": "700"
        }
      ]
    },
    "spacing": {
      "0": "0px",
      "1": "4px",
      "2": "8px",
      "3": "12px",
      "4": "16px",
      "5": "20px",
      "6": "24px",
      "7": "32px",
      "8": "40px",
      "9": "48px",
      "10": "64px"
    },
    "borderRadius": {
      "sm": "var(--radius-sm)",
      "md": "var(--radius-md)",
      "lg": "var(--radius-lg)",
      "pill": "var(--radius-pill)",
      "none": "0"
    },
    "boxShadow": {
      "card": "var(--shadow-card)",
      "pop": "var(--shadow-pop)",
      "sheet": "var(--shadow-sheet)",
      "none": "none"
    },
    "screens": {
      "sm": "640px",
      "md": "768px",
      "lg": "1024px",
      "xl": "1280px"
    },
    "extend": {
      "transitionDuration": {
        "fast": "120ms",
        "base": "200ms",
        "slow": "320ms"
      },
      "transitionTimingFunction": {
        "DEFAULT": "cubic-bezier(.2,.8,.2,1)"
      },
      "width": {
        "sidebar": "264px",
        "panel": "400px"
      },
      "maxWidth": {
        "chat": "760px",
        "page": "1200px"
      },
      "height": {
        "header": "56px"
      }
    }
  }
};
