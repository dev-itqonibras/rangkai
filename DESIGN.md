# DESIGN.md — rangkai.

## Identity & Audience
- **Product:** `rangkai.` — mobile-first PWA for creating vertical Reels/Shorts/Feed videos with Indonesian quote typography.
- **Audience:** Non-technical adult users (parents) on Android phones (Samsung A54 / Chrome standalone PWA).
- **Wordmark:** Pure typographic lowercase `rangkai.` in **Lora** SemiBold (`#F6F5F2`) with a warm amber-brown period (`.`, `#E6A96B`). No brand icon or mascot.

## Three Dials
- **ENERGY:** 1 (Calm, focused creative studio — video content is the hero, UI stays quiet).
- **RHYTHM:** 1 (Consistent locked-viewport mobile app rhythm: fixed preview stage + fixed `212px` bottom dock across preview, editor, and export so the video never jumps).
- **MOTION:** 1 (Functional state transitions only: 200ms slide-up/down tool panel and header collapse; respects `prefers-reduced-motion`).

## Palette & Rationale
- **Canvas (`#0C0C0E`) & Surface (`#141417`):** Dark creative-tool backdrop keeps color grading and video contrast accurate without glaring light chrome.
- **Primary Accent (`#E6A96B`):** Warm amber-brown reflects calm editorial quotes and provides high contrast on `#0C0C0E`.
- **Selected State:** Outlined (`border-primary bg-primary/10 text-primary`) instead of solid filled blocks so video preview stays visually dominant.

## Typography
- **Wordmark & Headlines:** `Lora` (warm editorial serif).
- **UI & Controls:** `Plus Jakarta Sans` (clean, legible Indonesian sans-serif at small mobile sizes).
- **Quote Presets:** `Plus Jakarta Sans`, `Lora`, `Cormorant Garamond`, `Reenie Beanie`, `Playfair Display`.

## Explicit Owner Overrides
- **Icons:** 100% `lucide-react` across all controls (owner requirement), including `Sparkles`/`Wand2` for AI actions so non-technical users immediately recognize automated features.
- **Mobile-First Column (`max-w-md`):** Enforced standalone phone PWA framing; desktop/tablet browsers are intentionally secondary.
