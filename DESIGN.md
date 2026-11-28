# Target Tribunal: design system

**Direction: "Night Court in a Lab".** An original pixel-art courtroom where AI agents argue
about drug targets. Playful on the surface, rigorous underneath: every game mechanic is tied to
real pipeline data (citations, concessions, the verdict scorecard). There's no gamification
that isn't grounded in that data.

> Not based on reference sites (UXKIN not connected). Derived from the product and the genre.
> Original characters and UI. Don't borrow catchphrases, layouts or art from existing courtroom games.

## Color (dark only, since the game screen is the product)

| Token | Value | Role |
|---|---|---|
| `ink` | `#0f0d1a` | App background |
| `panel` | `#1d1930` | Dialogue box, locker, cards |
| `panel-2` | `#2a2445` | Raised / hovered surfaces, courtroom wall |
| `line` | `#4a4170` | Pixel borders, dividers |
| `text` | `#f2ecdc` | Primary text (14:1 on ink) |
| `muted` | `#b9afd0` | Secondary text (7.6:1 on panel) |
| `wood` / `wood-hi` / `wood-lo` | `#7a4826` / `#a8683a` / `#4a2a14` | Bench, podiums, railing |
| `bull` | `#4cc9f0` | Bull side: name, meter, chips. Dark text on it |
| `bear` | `#ff9f43` | Bear side. Dark text on it |
| `judge` | `#ffd23f` | Judge, highlights, "cited now" |
| `verified` | `#8ee08e` | Citation verified (always with ✓ + label) |
| `struck` | `#ff6b81` | Challenged / struck citations (always with label) |

Blue vs orange (not green vs red) keeps the two sides distinct for colour-blind players. Status
colors never carry meaning alone: every event also has a text label.

## Typography

- **Press Start 2P** for HUD labels, nameplates, stamps, buttons. Sizes 10 / 12 / 16 / 24 / 40. Uppercase.
- **VT323** for everything people read: dialogue (30/34), evidence cards (20/22), body (22/26).
  Never set long text in Press Start 2P.

## Spacing, shape and depth

- 4 px grid (pixel art snaps to it). Steps: 4, 8, 12, 16, 24, 32, 48.
- No border radius anywhere. Borders are 4 px solid; "pixel corners" via notched box-shadow.
- One shadow: hard offset `4px 4px 0 #000` for raised buttons. No blur.

## Sprites

16×16 grids scaled by an integer (4×, 7×, 8×, 10×), `image-rendering: pixelated`. One shared
outline color `#120f1c`. Cast: Bull, Bear, Judge (owl), Biologist, Geneticist, Chemist, Clinician.

## Components

- **Dialogue box**: nameplate tab in the speaker's colour, VT323 text, exhibit chips, Back/Next.
- **Exhibit chip**: `[GEN-1]` button. Click → highlights the card in the Evidence Locker.
- **Credibility meter**: tug-of-war bar, Bull fill from left, Bear from right, marker = current balance.
- **Event stamp**: rotated -6°, 4 px border: VERIFIED · CHALLENGED · UNCITED · CONCESSION.
- **Buttons**: primary = judge yellow on ink text; secondary = panel with line border. Focus: 3 px
  `text` outline offset 2 px. Disabled: 40% opacity. Min 44 px tall.

## Game rules (grounded in pipeline data)

| Mechanic | Source in run.json |
|---|---|
| Credibility shift | Cited point (+), uncited point (small), challenged citation (−), concession (honesty bonus) |
| VERIFIED stamp | Point whose evidence_ids all exist in the ledger |
| UNCITED stamp | Point with empty evidence_ids |
| CHALLENGED stamp | Cited exhibit doesn't support the claim (future: claim-vs-evidence checker agent) |
| STRUCK stamp | citation warning (fabricated ID removed) |
| Verdict screen | verdict.decision, confidence, scorecard, what_would_change_my_mind |
