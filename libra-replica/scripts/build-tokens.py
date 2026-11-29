#!/usr/bin/env python3
"""Genera i file dei token da replica/design/tokens.json e controlla il contrasto.

    python3 scripts/build-tokens.py           # genera + controlla (exit 1 se un contrasto fallisce)
    python3 scripts/build-tokens.py --check   # solo controllo

Output in replica/design/:
  tokens.css         variabili CSS, tema chiaro + scuro (prefers-color-scheme e [data-theme])
  tailwind.preset.js preset Tailwind che punta alle variabili (bg-surface, text-muted, ...)
  tokens.ts          oggetti per React Native (light, dark) + scale
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DESIGN = ROOT / "replica" / "design"
CONTRAST = ROOT / ".replica-pack" / "replica-design" / "contrast.py"
SHARED = ROOT / "packages" / "shared" / "src" / "design"


def load():
    return json.loads((DESIGN / "tokens.json").read_text())


def check(tokens):
    if not CONTRAST.exists():
        print("contrast.py non trovato: controllo saltato", file=sys.stderr)
        return True
    ok = True
    for theme in ("color", "color-dark"):
        data = {"color": tokens[theme], "pairs": tokens["pairs"]}
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
            json.dump(data, f)
        print(f"== {theme}")
        res = subprocess.run([sys.executable, str(CONTRAST), f.name])
        Path(f.name).unlink()
        ok = ok and res.returncode == 0
    return ok


def css_vars(colors, indent="  "):
    return "\n".join(f"{indent}--color-{k}: {v};" for k, v in colors.items())


def build_css(t):
    lines = ["/* Generato da scripts/build-tokens.py: non modificare a mano. */", ":root {"]
    lines.append(css_vars(t["color"]))
    for k, v in t["font"].items():
        lines.append(f"  --font-{k}: {v};")
    for k, v in t["type"].items():
        lines.append(f"  --text-{k}: {v['size']}px;")
        lines.append(f"  --leading-{k}: {v['line']}px;")
        lines.append(f"  --weight-{k}: {v['weight']};")
    for i, v in enumerate(t["space"]):
        lines.append(f"  --space-{i}: {v}px;")
    for k, v in t["radius"].items():
        lines.append(f"  --radius-{k}: {v}px;")
    for k, v in t["shadow"].items():
        lines.append(f"  --shadow-{k}: {v};")
    for k, v in t["motion"].items():
        lines.append(f"  --motion-{k}: {v};")
    for k, v in t["layout"].items():
        if isinstance(v, (int, float)):
            lines.append(f"  --layout-{k}: {v}px;")
    lines.append("  color-scheme: light;")
    lines.append("}")
    dark = css_vars(t["color-dark"], "    ")
    lines += [
        "@media (prefers-color-scheme: dark) {",
        "  :root:not([data-theme=\"light\"]) {",
        dark,
        "    color-scheme: dark;",
        "  }",
        "}",
        ":root[data-theme=\"dark\"] {",
        css_vars(t["color-dark"]),
        "  color-scheme: dark;",
        "}",
        "body { background: var(--color-bg); color: var(--color-text); font-family: var(--font-sans); }",
        ":focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }",
        "@media (prefers-reduced-motion: reduce) { * { transition-duration: 0ms !important; animation-duration: 0ms !important; } }",
        "",
    ]
    return "\n".join(lines)


def build_tailwind(t):
    colors = {k: f"var(--color-{k})" for k in t["color"]}
    font_size = {k: [f"{v['size']}px", {"lineHeight": f"{v['line']}px", "fontWeight": str(v["weight"])}]
                 for k, v in t["type"].items()}
    cfg = {
        "theme": {
            "colors": {"transparent": "transparent", "current": "currentColor", **colors},
            "fontFamily": {k: [f"var(--font-{k})"] for k in t["font"]},
            "fontSize": font_size,
            "borderRadius": {**{k: f"var(--radius-{k})" for k in t["radius"]}, "none": "0"},
            "boxShadow": {**{k: f"var(--shadow-{k})" for k in t["shadow"]}, "none": "none"},
            "screens": {k: f"{v}px" for k, v in t["layout"]["breakpoints"].items()},
            "extend": {
                "transitionDuration": {k: v for k, v in t["motion"].items() if k != "ease"},
                "transitionTimingFunction": {"DEFAULT": t["motion"]["ease"]},
                "width": {"sidebar": f"{t['layout']['sidebar']}px", "panel": f"{t['layout']['side-panel']}px"},
                "maxWidth": {"chat": f"{t['layout']['chat-column']}px", "page": f"{t['layout']['page-max']}px"},
                "height": {"header": f"{t['layout']['header']}px"},
            },
        }
    }
    return ("// Generato da scripts/build-tokens.py: non modificare a mano.\n"
            "// Spacing: resta la scala di Tailwind (multipli di 4 px, p-4 = 16px), coerente con tokens.space.\n"
            f"module.exports = {json.dumps(cfg, indent=2, ensure_ascii=False)};\n")


def build_ts(t):
    body = {
        "light": t["color"],
        "dark": t["color-dark"],
        "type": t["type"],
        "space": t["space"],
        "radius": t["radius"],
        "motion": {k: v for k, v in t["motion"].items()},
        "layout": t["layout"],
    }
    return ("// Generato da scripts/build-tokens.py: non modificare a mano.\n"
            f"export const tokens = {json.dumps(body, indent=2, ensure_ascii=False)} as const;\n"
            "export type ColorRole = keyof typeof tokens.light;\n")


def main():
    t = load()
    assert set(t["color"]) == set(t["color-dark"]), "chiaro e scuro devono avere gli stessi ruoli"
    if "--check" not in sys.argv:
        outputs = {"tokens.css": build_css(t), "tailwind.preset.js": build_tailwind(t), "tokens.ts": build_ts(t)}
        for folder in (DESIGN, SHARED):
            folder.mkdir(parents=True, exist_ok=True)
            for name, text in outputs.items():
                (folder / name).write_text(text)
        print("scritti: tokens.css, tailwind.preset.js, tokens.ts in replica/design e packages/shared/src/design")
    sys.exit(0 if check(t) else 1)


if __name__ == "__main__":
    main()
