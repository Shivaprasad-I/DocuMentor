# DocuMentor

> **Document + Mentor — Learn software by making mistakes, without real-world consequences.**

---

## The Idea

You know how when you buy a product from IKEA that needs assembling, IKEA gives you a beautifully illustrated guidebook — and you go home, throw that guide away, and straight up try to assemble it while figuring it out as you go along? This project makes that guidebook **interactive and interesting enough** to actually learn from.

In software as well, people hate going through static documentation, even with screenshots, or sitting through information-heavy screen recordings hoping they understood the feature.

**DocuMentor** gamifies software documentation by letting people play around inside a safe, surface-level replica of your application, **let them make mistakes**, and show them **real-world consequences** when critical steps or fields are missed — all without anyone's involvement.

---

## Key Features

- **Playable UI Replica (No Backend Required):** Loads separated `application.html`, `application.css`, and `application.js` inside a sandboxed `<iframe>`.
- **Non-Intrusive Next-Step Highlighting:** Uses dynamic CSS to glow the next expected button while keeping the entire screen interactive so users can explore, type, add table rows, and experiment freely.
- **Mistake & Consequence Engine:** Validates form fields and multi-row editable tables on submission — even if the mock UI proceeds — and explains the real-world consequences of anything missed.
- **Auto Scroll Detection:** Detects when a target button/field is hidden inside a scrollable container or below the fold and displays a scroll hint with one-click auto-scroll.
- **Reusable Multi-Flow Bundles:** Reuse the same `application.html/.css/.js` across multiple use-case walkthroughs (`flows/*.json`).
- **Guided vs. Sandbox Modes:** Switch between glowing step hints (**Guided**) or testing yourself from memory (**Sandbox**).
- **Zero-Config Local Folder Loading:** Open any demo folder directly from your computer using **Open Local Folder**, or ship built-in demos in `public/demos/`.
- **NgRx State Management:** Predictable, event-driven architecture (`@ngrx/store`, `@ngrx/effects`, `@ngrx/store-devtools`) with a built-in live **NgRx Log** drawer.

---

## Quick Start

### 1. Build & Load the Extension

```bash
npm install
npm run build:extension
```

1. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
2. Click **Load unpacked** and select `dist/docu-mentor-extension`.
3. Open any target web app (or serve the included sample ERP page locally: `npx http-server public/demos/erp-purchase-order -p 4300` and open `http://localhost:4300/application.html`).
4. Click the **DocuMentor** toolbar icon to open the Side Panel, pick a flow (or **Open Flows Folder**), and start walking through!

---

## Local Development, Testing & Debugging

### Live Watch Build
Run the extension in watch mode so edits to Angular UI, NgRx store, `content-script.ts`, or `background.ts` automatically rebuild `dist/docu-mentor-extension`:

```bash
npm run watch:extension
```

- **Side Panel / NgRx edits:** Just press `Ctrl+R` inside the Side Panel DevTools (no need to reload the whole extension).
- **Content Script / Manifest edits:** Click the **Reload (↻)** button on the DocuMentor card in `chrome://extensions`, then refresh the target app tab.

### Where to Debug in Chrome DevTools

1. **Side Panel UI & NgRx State**
   - Right-click anywhere inside the **DocuMentor Side Panel** → **Inspect**.
   - Use the **Console**, **Network** (to verify `flows/*.json` loading), and **NgRx Log** drawer (or Redux DevTools) to trace every dispatched action and validation result.
2. **Content Script (Highlights, Scroll Detection, Form Scraping, Capture-Phase Gate)**
   - Open DevTools on the **target web page tab** (`F12`).
   - Go to **Sources → Content scripts → DocuMentor** to set breakpoints directly inside `content-script.js` (inline sourcemaps are enabled in `watch:extension`).
   - In the **Console** tab, switch the context dropdown (defaults to `top`) to **`DocuMentor`** if you want to inspect the Content Script's isolated world.
3. **Background Service Worker**
   - Go to `chrome://extensions` and click the **`service worker`** link on the DocuMentor card to inspect `background.js` logs.

### Automated Unit Tests
```bash
npm test
```

---

## How to Create Your Own Demo

You can create a demo **with AI from screenshots** (fastest) or **by hand**.

### Option A: Generate from Screenshots Using an AI Agent (Recommended)

Take screenshots of the screens/popups in your application and pass them to any AI coding agent along with the instructions and prompt template in [`AGENT_BUNDLE_GUIDE.md`](AGENT_BUNDLE_GUIDE.md). The agent will generate the full bundle (`manifest.json`, `application.html`, `application.css`, `application.js`, and `flows/*.json`) ready to load.

---

### Option B: Create a Demo Manually

#### 1. Create a Bundle Folder

```text
my-demo/
├── manifest.json
├── application.html
├── application.css
├── application.js
└── flows/
    └── create-ticket.json
```

#### 2. Add `application.html`, `application.css`, and `application.js`

Put a unique `data-id="..."` on every menu item, button, modal, and form field you want to track or validate:

```html
<!-- application.html -->
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <link rel="stylesheet" href="application.css" />
</head>
<body>
  <button type="button" data-id="open-form-btn">New Ticket</button>

  <div id="ticket-modal" class="hidden">
    <input type="text" data-id="ticket-title" placeholder="Issue summary" />
    <select data-id="ticket-priority">
      <option value="">-- Priority --</option>
      <option value="High">High</option>
      <option value="Low">Low</option>
    </select>
    <button type="button" data-id="save-ticket-btn">Save Ticket</button>
  </div>

  <script src="application.js"></script>
</body>
</html>
```

- **Multi-row editable tables:** Wrap repeatable rows in `data-table-group="<name>"`, mark each row with `data-row`, and give inputs `data-field="<col>"` (see [`public/demos/erp-purchase-order/application.html`](public/demos/erp-purchase-order/application.html) for a full working example).
- **`application.css`:** Standard plain CSS (define `.hidden { display: none !important; }`). Do not override `outline` or `animation` with `!important` on interactive elements.
- **`application.js`:** Vanilla JS wrapped in an IIFE `(function () { ... })();` for toggling screens/modals/rows in memory. Avoid `alert()`/`confirm()`/`prompt()` (blocked inside sandboxed iframes).

#### 3. Define `manifest.json`

```json
{
  "id": "my-demo",
  "title": "Support Portal",
  "description": "Mock helpdesk UI for onboarding support agents",
  "files": {
    "html": "application.html",
    "css": "application.css",
    "js": "application.js"
  },
  "flows": [
    {
      "id": "create-ticket",
      "title": "Create a Support Ticket",
      "description": "Learn how to log and prioritize a customer ticket.",
      "file": "flows/create-ticket.json"
    }
  ]
}
```

#### 4. Define the Walkthrough Flow (`flows/create-ticket.json`)

```json
{
  "flowId": "create-ticket",
  "title": "Create a Support Ticket",
  "steps": [
    {
      "id": "open-modal",
      "title": "Click New Ticket",
      "target": "[data-id=\"open-form-btn\"]",
      "instruction": null,
      "advanceOn": "click"
    },
    {
      "id": "save-ticket",
      "title": "Fill Details & Save Ticket",
      "target": "[data-id=\"save-ticket-btn\"]",
      "instruction": "Enter a summary, choose a priority, and click Save Ticket.",
      "advanceOn": "click",
      "validations": [
        {
          "field": "ticket-title",
          "label": "Issue Summary",
          "rule": "required",
          "message": "Issue summary is missing.",
          "consequence": "Engineers receive an empty ticket with no context to investigate."
        },
        {
          "field": "ticket-priority",
          "label": "Priority",
          "rule": "required",
          "message": "Priority was not set.",
          "consequence": "Critical customer outages won't trigger SLA escalation alerts."
        }
      ]
    }
  ]
}
```

> **Tip:** To reuse the same UI for another workflow, just add another JSON file under `flows/` and list it in `manifest.json`'s `flows` array.

#### 5. Load and Test Your Demo

- **Quickest (no rebuild):** Click **Open Local Folder** in the top toolbar and select your `my-demo/` folder.
- **Built-in static demo:** Copy `my-demo/` into `public/demos/my-demo/` and register it in [`public/demos/index.json`](public/demos/index.json):

```json
[
  {
    "id": "my-demo",
    "title": "Support Portal",
    "description": "Mock helpdesk UI for onboarding support agents",
    "path": "demos/my-demo"
  }
]
```

---

## Roadmap

The current application acts as **Demo Mode** (guided, non-blocking next-step highlights, scroll hints, and consequence feedback). Upcoming modes planned on the roadmap:

- [ ] **Test Mode:** Runs with **no instructions, step lists, or highlights**—silently tracks the user's clicks, form entries, and missed requirements, then scores completion and reports accuracy & mistake breakdowns at the end.
- [ ] **Create Demo Mode (Visual Studio):** Built-in authoring workspace to click elements directly inside `application.html` to record steps, attach validation rules & real-world consequences, and export ready-to-share demo bundles (alongside screenshot-to-bundle AI generation).

---

## Further Reading

- [`AGENT_BUNDLE_GUIDE.md`](AGENT_BUNDLE_GUIDE.md) — Full schema reference, multi-row table rules, and AI prompt template
- [`public/demos/erp-purchase-order/`](public/demos/erp-purchase-order/) — Reference demo bundle with submenus, scrollable modal, multi-row table, and two reusable flows
