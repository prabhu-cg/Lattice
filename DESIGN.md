---
name: Lattice
description: "Butter system in the Lattice palette: warm, calm, editorial pages with one voice of amber."
colors:
  primary: "#ebaf20"
  primary-hover: "#dca114"
  primary-soft: "#fcf0cc"
  primary-text: "#7d5a00"
  secondary-accent: "#f4c94f"
  orange: "#e97812"
  orange-text: "#a35000"
  background: "#ffffff"
  surface: "#faf8f2"
  foreground: "#292929"
  muted-foreground: "#686868"
  accent: "#fbf1d5"
  muted: "#f4f1e6"
  border: "#e9e7e1"
  border-strong: "#d5d1c4"
  input: "#87837a"
  rule: "#292929"
  inverse: "#252525"
  inverse-foreground: "#faf8f2"
  inverse-muted: "#bdbab1"
  success: "#146c43"
  success-soft: "#e3f2ea"
  warning: "#8a5a00"
  warning-soft: "#fcf0d2"
  destructive: "#b3261e"
  destructive-soft: "#fbe9e7"
typography:
  display:
    fontFamily: "Newsreader, Newsreader Fallback, serif"
    fontSize: "clamp(2.5rem, 6vw, 4.5rem)"
    fontWeight: 500
    lineHeight: 1.04
    letterSpacing: "-0.018em"
  headline:
    fontFamily: "Newsreader, Newsreader Fallback, serif"
    fontSize: "clamp(2rem, 4vw, 3rem)"
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: "-0.018em"
  title:
    fontFamily: "DM Sans, DM Sans Fallback, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.005em"
  lead:
    fontFamily: "DM Sans, DM Sans Fallback, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 400
    lineHeight: 1.65
  body:
    fontFamily: "DM Sans, DM Sans Fallback, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "DM Sans, DM Sans Fallback, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1
  code:
    fontFamily: "ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "0.8125rem"
    lineHeight: 1.7
rounded:
  xs: "6px"
  sm: "8px"
  md: "11px"
  lg: "20px"
  pill: "999px"
spacing:
  gutter: "clamp(1.25rem, 4vw, 2rem)"
  band: "clamp(4rem, 9vw, 7.5rem)"
  width: "1152px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: "3rem"
    padding: "0 1.5rem"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-outline:
    textColor: "{colors.foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: "3rem"
    padding: "0 1.5rem"
  button-outline-hover:
    backgroundColor: "{colors.muted}"
  button-small:
    height: "2.5rem"
    padding: "0 1.125rem"
  nav-link-current:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.pill}"
    padding: "0.45rem 0.7rem"
  input:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sm}"
    padding: "0.6rem 0.8rem"
    height: "2.75rem"
  status-badge:
    textColor: "{colors.muted-foreground}"
    rounded: "{rounded.pill}"
    padding: "0.35rem 0.65rem"
  product-window:
    backgroundColor: "{colors.background}"
    rounded: "{rounded.lg}"
  code-block:
    backgroundColor: "{colors.surface}"
    typography: "{typography.code}"
    rounded: "{rounded.md}"
    padding: "1rem 1.125rem"
---

# Design System: Lattice

## Overview

**Creative North Star: "Paper on a Warm Desk"**

Lattice uses "Butter", the system shared with its sibling products Naviqo and Vizora, recoloured with the Lattice palette. Content sits on white paper; alternating bands and the chrome sit on a slightly warmer desk. Headings are set in a serif with an editorial calm, everything else in a plain geometric sans, and one amber marks what can be pressed or is selected.

The page is open, not boxed. Structure comes from rules, columns and space, and the one motif is a route of round nodes joined by a line: the stage tabs under the hero, the numbered steps and the diagram joints. Boxes are kept for product mockups, diagrams, code and the specimen stage. The mark, four cells of one diamond lattice, is original to this repository.

**Key Characteristics:**
- Desk and paper bands alternate; one dark band closes the page.
- Amber is a fill with charcoal text; accent text is ochre.
- Newsreader for large headings, DM Sans for everything else.
- Pill controls, 20px containers, heavy rules over open columns.
- Flat at rest; one soft shadow, on the product window.
- Light by default, with a full dark theme chosen by the visitor.

## Colors

A warm neutral field, one amber voice, and orange kept for drawing. Frontmatter values are the light theme; dark values are noted here.

### Primary
- **Lattice Amber** (#ebaf20): Primary buttons, selected stage and spec tabs, route lines, step numbers, the core box in diagrams, the 3px rule above the mobile menu. Same in both themes.
- **Pressed Amber** (#dca114; dark #f4c94f): Hover on amber fills.
- **Amber Wash** (#fcf0cc; dark #3b3117): Tinted diagram boxes.
- **Ochre Ink** (#7d5a00; dark #f4c94f): Links, focus ring, caret, tick icons.

### Secondary
- **Honey** (#f4c94f): Text selection and the top cell of the mark.

### Tertiary
- **Node Orange** (#e97812): Right cell of the mark, diagram nodes and capability glyphs.
- **Burnt Orange Ink** (#a35000; dark #ffa152): Values in code blocks.
- **Pass Green** (#146c43; dark #6fd3a2): Passing checks, available status, code strings.
- **Warn Ochre** (#8a5a00; dark #f4c94f): Warning chips.
- **Fail Red** (#b3261e; dark #ff9d94): Failures and form errors.

Each status colour has a soft wash behind it for chips and notices.

### Neutral
- **Paper** (#ffffff; dark #1c1c1b): Default ground.
- **Desk** (#faf8f2; dark #252525): Alternate bands, header, footer, window bar and sidebar, code.
- **Charcoal** (#292929; dark #f3f1ea): Body text and headings.
- **Graphite** (#686868; dark #b0ada4): Leads, descriptions, captions.
- **Butter Selection** (#fbf1d5; dark #38301b): Current page and current module.
- **Sand Hover** (#f4f1e6; dark #303030): Hover ground.
- **Hairline** (#e9e7e1; dark #3a3934): Hairlines.
- **Firm Rule** (#d5d1c4; dark #52504a): Row rules, window and control edges.
- **Control Stroke** (#87837a; dark #84817a): Form fields and the outline button.
- **Heading Rule** (#292929; dark #f3f1ea): The 2px rule above ruled lists, columns, grids and table heads.
- **Closing Charcoal** (#252525; dark #121211): The closing band.
- **Closing Graphite** (#bdbab1): Secondary text on the closing band.

**The One Voice Rule.** Amber is the only colour that asks to be pressed. Use it as a fill with charcoal text, for actions, selection and the lines of a route.

**The Ochre Text Rule.** Amber is never text. Links, accent text, focus rings and tick icons use Ochre Ink.

**The Orange Stays Drawn Rule.** Node Orange belongs to the mark and to drawn nodes and glyphs. It is not a button, band or heading colour; in code, values use the darker Burnt Orange Ink.

## Typography

**Display Font:** Newsreader variable, self-hosted (with a metric-matched Georgia fallback)
**Body Font:** DM Sans variable, self-hosted (with a metric-matched Arial fallback)
**Label/Mono Font:** system monospace, for code and data only

**Character:** A bookish serif for what the page says, a clear sans for what the reader does. Sentence case in headings.

### Hierarchy
- **Display** (500, clamp 2.5rem to 4.5rem, 1.04): home hero, centred, 17ch, with its second sentence in Graphite on its own line. Inner page heroes step down to clamp(2.25rem, 5vw, 3.75rem).
- **Headline** (500, clamp 2rem to 3rem, 1.12): section headings. Rows and releases use clamp(1.75rem, 3vw, 2.25rem); pillar and release names 1.875rem.
- **Title** (600, 1.1875rem): h3 in DM Sans; 1.0625rem in the capability grid.
- **Lead** (400, 1.125rem to 1.1875rem): intro under a heading, Graphite, about 38 to 40rem.
- **Body** (400, 1rem, 1.65): running text. Long prose is held to 42rem.
- **Label** (600, 0.9375rem): buttons and field labels. Badges, chips and captions run 0.75rem to 0.8125rem.

**The Two Voices Rule.** Newsreader speaks for the page (h1, h2, the brand, pillar and release names). DM Sans does the work, including h3 and every control.

## Layout

A centred column of 1152px with a fluid gutter. Sections are full-width bands with fluid vertical padding (see `spacing`). Section heads are at most 44rem, left aligned or centred.

Recurring arrangements: a title-left split (5fr 7fr, from 900px); an even split for text beside a diagram; open columns under heavy rules (minimum 17rem); a capability grid of one, two (640px) or four (1000px) ruled cells; release columns that run four, two by two or stacked; alternating zigzag rows; steps that run down the page and turn horizontal at 900px.

The home hero is centred, and its stage crosses from Paper to Desk behind the product window. The header is sticky at 4.25rem; full navigation appears from 1080px, and below it a menu button opens a full-height panel. Route tab labels shorten below 640px. Product windows respond to their own width: the module sidebar appears from 760px of window. Below 640px each diagram swaps to a stacked vertical composition; tables scroll sideways inside their frame.

## Elevation & Depth

Flat, layered by ground colour and rules.

### Shadow Vocabulary
- **Overlay lift** (`box-shadow: 0 24px 48px -24px rgb(41 41 41 / 0.28)`; dark `rgb(0 0 0 / 0.7)`): the product window only.

**The Flat Page Rule.** Depth is a change of ground or a rule. The only shadow lifts the product window.

## Shapes

Round where you act, gently curved where you read. Buttons, badges, chips, nav links and icon buttons are pills or circles. Windows, diagram frames and specimen stages take 20px; code blocks, notices and diagram boxes 11px; fields, sidebar items and desktop spec tabs 8px; swatches 6px. Route nodes and step numbers are true circles joined by 2px lines. Borders are 1px; section-defining rules are 2px. The mark is four diamond cells forming one larger diamond: honey, amber, orange and charcoal (the charcoal cell turns light in dark mode).

## Components

### Buttons
Calm pills, 3rem tall, or 2.5rem in the header. **Primary** is amber with charcoal text; **outline** has a Control Stroke edge and a Sand hover, and turns light on the dark band. Colour changes over 180ms; a trailing arrow slides 3px on hover. Disabled is 55% opacity. Focus is a 2px Ochre outline offset 3px. Text links are Ochre, underlined; the arrow link is semibold with a trailing arrow.

### Chips
**Status badge:** outlined pill with a small dot: hollow Ochre ring for planned, amber fill for next or in progress, green for available. The label always carries the words. **Result chip:** pass, warn or fail text on its wash.

### Cards / Containers
There is no general card. The **product window** (20px, Firm Rule edge, Desk title bar, overlay lift) frames every concept mockup. **Notices** are 11px boxes on Desk, or on the success or error wash.

### Inputs / Fields
Label above in semibold; 8px field, Control Stroke edge, Paper ground, at least 2.75rem tall. Invalid fields take a Fail Red edge with a message below. Paired fields sit side by side from 640px.

### Navigation
Desk header with a hairline. Links are pill-shaped, charcoal, Sand on hover, Butter when current. A sun and moon button switches theme. The mobile panel is ruled rows with a full-width primary button.

### Ruled lists and columns
The default way to show a set: a 2px Heading Rule, then 1px rules between items, title over Graphite description.

### Route tabs (signature)
A row of round nodes on a line that is also a tab list. Lines and node rings are amber. Each label is a bordered pill so it reads as a tab; the selected pill fills amber with bold charcoal text and its node has a charcoal centre. Nothing is shown as passed, which would read as delivery progress. The panel settles in over 220ms (`cubic-bezier(0.2, 0, 0, 1)`).

## Do's and Don'ts

### Do:
- **Do** build colour from the custom properties in src/styles/tokens.css so both themes follow.
- **Do** put charcoal text on amber fills, in light and dark.
- **Do** separate list items with rules: a 2px Heading Rule on top, 1px Firm Rule between.
- **Do** alternate Paper and Desk bands and keep the single dark band for the close.
- **Do** label product mockups as concepts and give every unreleased capability its status badge.
- **Do** keep content visible without JavaScript and turn all motion off under reduced motion.

### Don't:
- **Don't** set amber as small text or white text on amber.
- **Don't** box open lists into cards; capability lists are ruled cells.
- **Don't** add shadows to resting sections, lists or buttons.
- **Don't** use side-stripe borders, gradient text or decorative glass.
- **Don't** write literal colours in components.
