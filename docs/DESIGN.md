---
version: alpha
name: NavaMedicus (Logo-Anchored Clinical Editorial + Mobile-Native System)
description: |
  NavaMedicus builds its visual identity directly from the real brand emblem
  (logo.jpeg): warm ivory paper (#F8F8F0), midnight clinical navy (#103048),
  ocean teal (#208890 / #146E74 for WCAG AA button contrast), and aqua pulse
  (#30B0B0). Layout combines Apple surgical typography and /mobile-native touch
  ergonomics with an authentic clinical-chart layout (zero AI template cards,
  zero em-dashes, zero left-stripe decorations).
designRead: "Reading this as: an offline pre-consultation clinical chart for patients and rural clinics, in a Swiss-clinical editorial + Apple precision language anchored to logo.jpeg, dial ENERGY 2 / RHYTHM 3 / MOTION 1."
source:
  logoFile: "logo.jpeg"
  mobileSkill: "https://aiforui.dev/skills/mobile-native"
  tokensMeasured: true
colors:
  ground: "#F8F8F0"         # Warm ivory paper sampled directly from logo.jpeg
  paper: "#FFFFFF"          # Active clinical intake sheet surface
  surfaceRaised: "#EEF1EB"  # Subtle interactive hover/table header tint
  ink: "#103048"            # Midnight Navy sampled from logo.jpeg ("Nava")
  body: "#182B3A"           # Deep slate-navy body copy (>= 12:1 on paper/ground)
  muted: "#4B5E6B"          # Accessible secondary label (>= 6.2:1 on ground)
  hairline: "#D4DBD3"       # Structural 1px clinical chart rules
  primary: "#146E74"        # Deepened logo teal (passes WCAG AA 5.7:1 with #FFF)
  teal: "#208890"           # Exact logo.jpeg "Medicus" / cross teal
  accent: "#30B0B0"         # Exact logo.jpeg aqua ribbon highlight
  safe: "#15803D"
  safeBg: "#ECFDF5"
  prompt: "#9A3412"
  promptBg: "#FFF7ED"
  urgent: "#B91C1C"
  urgentBg: "#FEF2F2"
dial:
  ENERGY: 2
  RHYTHM: 3
  MOTION: 1
rounded:
  none: "0px"
  xs: "6px"
  sm: "10px"
  md: "18px"
  pill: "9999px"
themes:
  light:
    bg: "#F8F8F0"
    paper: "#FFFFFF"
    text: "#103048"
    primary: "#146E74"
  dark:
    bg: "#09131C"
    paper: "#101E2B"
    text: "#F2F7F7"
    primary: "#30B0B0"
---

# NavaMedicus Design & Purpose Ledger

## Purpose-Gate Decisions (Anti-Slop R-31)
1. **Why `#F8F8F0` / `#103048` / `#146E74` / `#30B0B0`?** Sampled directly from the real `logo.jpeg` (`1600x1600`) so the entire interface belongs unmistakably to the emblem; `#208890` is deepened slightly to `#146E74` on text-bearing fills to guarantee WCAG AA `>= 4.5:1` contrast.
2. **Why varied clinical-chart rhythm (`RHYTHM 3`) instead of stacked rounded grey cards?** Replaces AI-default uniform card grids and "1-2-3 circular step badges" with an asymmetrical editorial opening, hairline-ruled intake chart, contrasting navy-headed sticky Decision Monitor, and full-width empirical benchmark table.
3. **Why system SF/Segoe sans + `tabular-nums`?** Zero external CDN font requests (mandatory for strict `connect-src 'self'` offline PWA) with crisp numeric alignment on vital signs, NEWS2 scores, and blood lab values.
4. **Why calm motion (`MOTION 1`)?** Critically damped `180-240ms` state transitions and `:active { transform: scale(0.97); }` touch press feedback without distracting bounces in a medical context, wrapped in `@media (prefers-reduced-motion: reduce)`.
5. **Why `/mobile-native` rules?** `@media (hover: hover)` prevents sticky tap highlights, `100dvh` avoids mobile address-bar jumps, `17px` inputs prevent iOS/Android auto-zoom, and `44px` minimum targets with `env(safe-area-inset-*)` support real phones.
