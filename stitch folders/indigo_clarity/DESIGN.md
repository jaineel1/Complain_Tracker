# Design System Specification: The Cognitive Canvas

## 1. Overview & Creative North Star
The objective of this design system is to move beyond the "utility dashboard" and toward an **Editorial Intelligence** experience. We are not just building a tracker; we are building a high-fidelity environment where AI-driven insights feel like a natural extension of the user’s workflow.

**Creative North Star: "The Cognitive Canvas"**
This system treats the UI as a living document rather than a rigid grid. We achieve this through "Organic Brutalism"—using high-contrast, oversized editorial typography (Manrope) paired with soft, hyper-minimalist surfaces. We reject the "standard SaaS" look by removing structural lines and using tonal shifts to guide the eye. It should feel as clean as Notion, as fluid as Stripe, and as authoritative as a premium news publication.

---

## 2. Colors & Tonal Architecture
We utilize a sophisticated palette that prioritizes depth over decoration. The indigo and teal accents provide professional energy, while the neutral scale provides the "Canvas."

### Color Strategy
*   **Primary (`#3525cd`):** Used for primary actions and brand presence.
*   **Secondary (`#006b5f`):** Reserved for "AI-Assisted" features and secondary accents.
*   **Surface Hierarchy:**
    *   `background`: The base canvas layer.
    *   `surface_container_low`: Used for large layout sections (e.g., sidebars or content groupings).
    *   `surface_container_lowest`: Pure white (`#ffffff`), reserved exclusively for primary interaction cards.

### The "No-Line" Rule
Explicitly prohibit 1px solid borders for sectioning. Boundaries must be defined solely through background color shifts. To separate a sidebar from the main content, place a `surface_container_low` panel against a `background` floor. If elements feel "lost," increase the spacing scale rather than adding a line.

### The "Glass & Gradient" Rule
To signify "AI Intelligence," use glassmorphism for floating elements. Use semi-transparent `surface_tint` (10–15% opacity) with a `backdrop-blur` (20px). Main CTAs should utilize a subtle linear gradient from `primary` to `primary_container` to provide a premium, tactile "soul" that flat colors lack.

---

## 3. Typography
This system uses a dual-font strategy to balance character with utility.

*   **The Editorial Voice (Manrope):** Use Manrope for all `display`, `headline`, and `title` roles. The geometric nature of Manrope provides a "tech-forward" and "premium" feel. Use `display-lg` (3.5rem) for high-level data summaries to create an editorial impact.
*   **The Utility Voice (Inter):** Use Inter for all `body` and `label` roles. Inter’s high x-height and neutral character ensure that dense complaint data remains readable at small sizes (`body-sm` at 0.75rem).

**Hierarchy Guidance:**
*   **Aggressive Contrast:** A `display-md` headline should sit directly above `body-md` text. The jump in scale creates an intentional, modern "Stripe-like" rhythm.
*   **Leading:** Maintain a generous line-height (1.5x) for body text to allow the "Canvas" to breathe.

---

## 4. Elevation & Depth
In this design system, depth is achieved through **Tonal Layering**, not structural shadows.

### The Layering Principle
Think of the UI as stacked sheets of fine paper. 
*   **Layer 0 (Base):** `background` (#f8f9ff).
*   **Layer 1 (Sections):** `surface_container_low` (#eff4ff).
*   **Layer 2 (Interactive Cards):** `surface_container_lowest` (#ffffff).

### Ambient Shadows
When an element must float (e.g., a dropdown or a modal), use a "Long-Soft" shadow:
*   **Shadow:** `0px 12px 32px rgba(15, 23, 42, 0.06)`
*   The shadow should never be pure black; it must be tinted with the `on_surface` color to mimic natural ambient light.

### The "Ghost Border" Fallback
If a border is required for accessibility (e.g., in a high-density table), use a **Ghost Border**. Use the `outline_variant` token at **15% opacity**. Never use a 100% opaque border; it breaks the "Cognitive Canvas" aesthetic.

---

## 5. Components

### Buttons
*   **Primary:** Background: `primary` gradient; Text: `on_primary`. Roundedness: `md` (0.75rem). 
*   **Secondary:** Background: `secondary_container`; Text: `on_secondary_container`.
*   **Tertiary:** Ghost style. No background; Text: `primary`. Hover state uses `primary_fixed` at 20% opacity.

### AI Insight Cards
*   **Style:** Use `surface_container_lowest` with a 12px (`md`) corner radius.
*   **Accent:** A 4px left-border (using `secondary`) or a subtle teal glow (`secondary_fixed_dim`) to denote AI-generated content.
*   **Spacing:** Use `1.5rem` (xl) internal padding to maintain the "Notion" cleanliness.

### Input Fields
*   **State:** Default background is `surface_container`. No border.
*   **Focus:** Transition background to `surface_container_lowest` and add a 2px `primary` "Ghost Border" (20% opacity).
*   **Typography:** Labels must use `label-md` in `on_surface_variant` (caps/tracked).

### Status Chips
*   **High Priority:** `error_container` background with `on_error_container` text.
*   **Medium Priority:** `tertiary_container` background with `on_tertiary_fixed_variant` text.
*   **Low Priority:** `secondary_container` background with `on_secondary_container` text.
*   **Shape:** `full` (9999px) for a "pill" look that contrasts with the `md` cards.

### Lists & Tables
*   **Rule:** Forbid divider lines. 
*   **Separation:** Use `0.5rem` vertical margins between items. Highlight the active row by shifting the background to `surface_container_high` with a 12px corner radius.

---

## 6. Do’s and Don’ts

### Do
*   **Do** use white space as a structural element. If in doubt, add 8px more padding.
*   **Do** use `manrope` for numbers and data points to emphasize the "AI-Calculated" feel.
*   **Do** nest cards within `surface_container_low` areas to create a sense of organized containment.

### Don’t
*   **Don’t** use pure black `#000000` for text; always use `on_surface` (#0b1c30) for better optical comfort.
*   **Don’t** use standard 1px borders to separate the header from the body. Use a subtle `surface_dim` background for the header instead.
*   **Don’t** use "Drop Shadows" on every card. Let the tonal shift between `surface` and `surface_container_lowest` do the work.
*   **Don’t** cram data. If a view is complex, use "progressive disclosure" (hide details until hover/click) to maintain the clean, editorial aesthetic.