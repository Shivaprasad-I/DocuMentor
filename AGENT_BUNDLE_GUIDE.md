# DocuMentor — Agent Guide for Creating Application Bundles

This guide tells any AI coding agent (or developer) how to generate a **DocuMentor-compatible** application bundle (`application.html`, `application.css`, `application.js`, `manifest.json`, and `flows/*.json`) from **UI screenshots and plain-English action descriptions**.

---

## 1. Expected Bundle Folder Structure

Create one self-contained folder per application (e.g. `my-app/`):

```text
my-app/
├── manifest.json           # App metadata, file entry points, and flow list
├── application.html        # Mock screens, menus, forms, popups, and tables
├── application.css         # Plain browser CSS (no SCSS/Sass compilation)
├── application.js          # Vanilla JS for UI transitions (IIFE, no backend calls)
└── flows/
    ├── flow-one.json       # Use-case walkthrough #1
    └── flow-two.json       # Use-case walkthrough #2 (reuses the same UI files)
```

Users can load this folder in two ways:
1. **Zero-config local test:** Click **Open Local Folder** in DocuMentor's top toolbar and select `my-app/`.
2. **Built-in static demo:** Place `my-app/` under `public/demos/my-app/` and add an entry to [`public/demos/index.json`](public/demos/index.json).

---

## 2. How DocuMentor Runs Your Files

At runtime, [`IframeBridgeService`](src/app/core/bridge/iframe-bridge.service.ts) stitches `application.html`, `application.css`, `application.js`, and its internal `vd-bridge.js` into a sandboxed `<iframe sandbox="allow-scripts allow-forms">`.

**Key implications for generated code:**
- **Do NOT include `vd-bridge.js`** manually—DocuMentor injects it automatically.
- **Standalone-friendly linking is allowed:** You may include `<link rel="stylesheet" href="application.css" />` and `<script src="application.js"></script>` in `application.html` so it also runs directly in a browser; DocuMentor strips those two relative tags when stitching.
- **No external build step:** Write pure HTML, plain CSS, and vanilla browser JS.
- **No relative image/font files if opened via Local Folder:** Prefer inline `<svg>`, CSS shapes, or Unicode icons over `./assets/logo.png`, because browser folder uploads run in `srcdoc` without a static server base path.

---

## 3. Contract for `application.html`

### A. Unique `data-id` Attributes on Every Interactive Element
DocuMentor highlights steps and evaluates form values using CSS selectors (prefer `[data-id="..."]`).

Add clear, stable `data-id` attributes to:
- Main menu items, submenu items, tabs (`data-id="menu-inventory"`, `data-id="submenu-po"`)
- Action buttons & modal triggers (`data-id="btn-new-po"`, `data-id="po-save-btn"`)
- Popups/modals (`data-id="po-modal"`)
- Top-level form inputs, selects, checkboxes, and textareas (`data-id="po-vendor"`, `data-id="po-delivery-date"`)

### B. Multi-Row Editable Tables (Dynamic Add/Remove Rows)
If a screen has a table where users can add/edit/remove multiple rows before saving, **do NOT reuse the same `data-id` across cloned rows**. Use this exact attribute convention instead:

```html
<table class="line-items-table">
  <thead>
    <tr>
      <th>Item</th>
      <th>Qty</th>
      <th>Price</th>
      <th></th>
    </tr>
  </thead>
  <tbody id="po-lines-body" data-table-group="po-lines">
    <tr data-row>
      <td><input type="text" data-field="item" /></td>
      <td><input type="number" data-field="qty" min="0" /></td>
      <td><input type="number" data-field="price" min="0" step="0.01" /></td>
      <td><button type="button" class="row-remove-btn">×</button></td>
    </tr>
  </tbody>
</table>
```

- `data-table-group="<table-name>"` goes on the row container (`<tbody>` or wrapper).
- `data-row` goes on each repeatable row (`<tr>` or row `<div>`).
- `data-field="<column-key>"` goes on every input/select/textarea inside the row.
- DocuMentor automatically collects every row into `tableGroups["<table-name>"]` and highlights only the specific invalid cells in red (e.g. Row 2's `qty`).

### C. Scrollable Panels & Modals
If a screen or modal has many fields (like in a screenshot with a scrollbar), wrap the scrollable section in a container with `overflow-y: auto` and a bounded `max-height` / `height`. DocuMentor automatically detects when the next step's target is outside the visible scroll area and displays a **"Scroll down in this area"** indicator.

### D. Screen & Modal Visibility
Keep all screens and modals inside `application.html` and toggle them with a `.hidden { display: none !important; }` class from `application.js`. Avoid removing and recreating static screens from scratch if toggling CSS classes is cleaner.

---

## 4. Contract for `application.css`

1. **Plain CSS only** — No Sass/SCSS variables (`$primary`), `@mixin`, or external CSS imports. (Wait: avoid CSS features unsupported in standard browsers; flat selectors like `.nav-item:hover` are safest.)
2. **Do NOT lock `outline` or `animation` with `!important` on interactive elements** — DocuMentor injects `<style id="vd-step-style">` and `<style id="vd-error-style">` using `outline: 3px solid ... !important` and `animation: vd-pulse ... !important`.
3. **Preserve layout faithfully from screenshots** — Match sidebar/topbar layout, card/table spacing, primary button colors, and modal sizes closely so the user recognizes their real application immediately.
4. **Always define `.hidden { display: none !important; }`** for clean screen/submenu/modal toggling.

---

## 5. Contract for `application.js`

1. **Wrap everything in an IIFE:** `(function () { ... })();` (no ES module `import`/`export`).
2. **Never use `alert()`, `confirm()`, or `prompt()`:** The iframe sandbox disables native browser dialogs (`allow-modals` is intentionally omitted). Build an HTML/CSS modal or inline banner instead.
3. **Never call real backends (`fetch` / `XMLHttpRequest`):** Simulate state transitions, table inserts, filtering, and row cloning purely in memory.
4. **Keep Save/Submit permissive — or pause for correction in Training Mode:**
   - By default, let the mock app proceed or save a draft even if fields are missing—DocuMentor's **Instruction Layer** evaluates the step's rules and shows missed fields + real-world consequences!
   - When running in **Guided (Training) Mode**, DocuMentor sets `window.VD.trainingMode = true` (and `data-vd-training="true"` on `<html>`). **Use `window.VD.runIfValid(...)` ONLY on form Save/Submit buttons that have validation rules**—never on navigation, menu, modal-open, `+ Add Row`, or `Cancel` buttons. Even on Save/Submit, it **only blocks when mistakes (validation violations) are identified**, keeping the form/modal open for corrections while still behaving like the original app when valid or when opened standalone / in Sandbox mode:
     ```js
     saveBtn.addEventListener('click', function () {
       if (window.VD && window.VD.trainingMode && typeof window.VD.runIfValid === 'function') {
         window.VD.runIfValid(performSave);
       } else {
         performSave();
       }
     });
     ```
   - If you also want the mock app's own custom validation errors merged into DocuMentor's Consequence Modal, optionally expose `window.VD.getValidationErrors`:
     ```js
     window.VD = window.VD || {};
     window.VD.getValidationErrors = function () {
       // Return array of { field: 'po-vendor', message: 'Custom app error' }
       return [];
     };
     ```
5. **Do NOT block capture-phase events on `document`:** Use normal element listeners (`btn.addEventListener('click', ...)`) and never call `event.stopImmediatePropagation()` in capture phase, because `vd-bridge.js` captures clicks and form snapshots on `document` in capture phase.
6. **Reset form/rows cleanly on Save** if appropriate, or keep mock confirmation banners lightweight.

---

## 6. Contract for `manifest.json` & `flows/*.json`

### `manifest.json`
```json
{
  "id": "my-app",
  "title": "My Application",
  "description": "Short summary of the mocked application",
  "files": {
    "html": "application.html",
    "css": "application.css",
    "js": "application.js"
  },
  "flows": [
    {
      "id": "main-flow",
      "title": "Create Record",
      "description": "Step-by-step guide for creating a record.",
      "file": "flows/main-flow.json"
    }
  ]
}
```

### `flows/<flow-id>.json`
```json
{
  "flowId": "main-flow",
  "title": "Create Record",
  "description": "Shown in the left guide sidebar.",
  "steps": [
    {
      "id": "step-1",
      "title": "Open Inventory Menu",
      "target": "[data-id=\"menu-inventory\"]",
      "instruction": null,
      "advanceOn": "click"
    },
    {
      "id": "step-2",
      "title": "Save Record",
      "target": "[data-id=\"btn-save\"]",
      "instruction": "Fill required fields, add at least one line item, and click Save.",
      "advanceOn": "click",
      "validations": [
        {
          "field": "vendor-select",
          "label": "Vendor",
          "rule": "required",
          "message": "Vendor was not selected.",
          "consequence": "Explain the real business/system consequence if missed."
        },
        {
          "field": "qty-input",
          "label": "Quantity",
          "rule": "min",
          "value": 1,
          "message": "Quantity must be at least 1.",
          "consequence": "Explain what breaks downstream if quantity is 0."
        }
      ],
      "tableValidations": [
        {
          "table": "po-lines",
          "label": "Line Items",
          "minRows": 1,
          "emptyMessage": "At least one line item is required.",
          "emptyConsequence": "Submitting without items creates an empty order.",
          "rowRules": [
            {
              "field": "item",
              "label": "Item",
              "rule": "required",
              "message": "Item name is empty.",
              "consequence": "Warehouse cannot identify what to receive."
            }
          ]
        }
      ]
    }
  ]
}
```

**Supported validation rules (`rule`):**
- `"required"` — non-empty string or checked checkbox
- `"min"` — numeric value `>= rule.value`
- `"max"` — numeric value `<= rule.value`
- `"pattern"` — string matches regex in `rule.value`

**Tips for great flows:**
- Set `"instruction": null` on obvious click steps (e.g., clicking a highlighted menu item) so the UI stays clean and unintrusive.
- Only put `"target"` on the action button that advances the step (e.g., **Save**), **not** on every individual input—users can freely fill inputs and click in-form helper buttons (like `+ Add Row`) while the Save button glows.
- Always write concrete, domain-accurate `"consequence"` text so users learn *why* a field matters, not just that it's required.

---

## 7. Step-by-Step Workflow for Agents Generating from Screenshots

When a user provides screenshots + explanations of actions:

1. **Inventory screens & transitions:** List each screen, menu/submenu, popup/modal, and editable table visible across the screenshots, plus what click opens what.
2. **Assign `data-id` & table attributes:** Map every clickable target, top-level field, and repeatable table (`data-table-group` / `data-row` / `data-field`) before writing HTML.
3. **Generate `application.html` + `application.css`:** Recreate layout, colors, typography, tables, and scrollable modals accurately using plain HTML/CSS.
4. **Generate `application.js`:** Implement only the surface-level interactions described by the user (navigation, submenu expand/collapse, modal open/close, table row add/remove, permissive mock save). **Only on validated form Save/Submit actions**, wrap the modal-close or screen-advance logic with `window.VD?.trainingMode && window.VD.runIfValid(performSave)` so Training Mode pauses **only if mistakes are identified** (never use `runIfValid` on regular button clicks like menus, `+ Add Row`, or `Cancel`).
5. **Generate `manifest.json` + `flows/*.json`:** Encode the user's walkthrough steps, required/validated fields, and realistic consequences.
6. **Verify:**
   - Check that every `target` selector in `flows/*.json` exists in `application.html` (or is rendered dynamically by `application.js`).
   - Check that every `validations[].field` matches a `data-id` (outside `[data-table-group]`) and every `tableValidations[].table` matches a `data-table-group`.
   - Load the folder via **Open Local Folder** in DocuMentor and test both the happy path and missed-field path (verifying the form stays open for fixes in Guided mode).

---

## 8. Copy-Paste Prompt Template (Give This to Any AI Agent with Screenshots)

> I am attaching screenshots of my application along with what each button/action does.
> Please generate a DocuMentor bundle folder (`manifest.json`, `application.html`, `application.css`, `application.js`, and `flows/main-flow.json`) following `AGENT_BUNDLE_GUIDE.md` in this repository.
>
> Requirements:
> - Recreate the UI from the screenshots accurately on a surface level (no backend calls).
> - Put unique `data-id="..."` attributes on every menu item, button, modal, and top-level form input.
> - For any editable multi-row table, use `data-table-group="..."`, `<tr data-row>`, and `data-field="..."` on row inputs.
> - Use plain CSS (no SCSS) and vanilla JS wrapped in an IIFE (no `alert`/`confirm`/`prompt`, no `vd-bridge.js` script tag).
> - Keep Save/Submit permissive in `application.js`, and **only on validated form Save/Submit actions** (never on regular navigation/menu/add-row buttons), wrap modal-close or screen-advance logic with `window.VD?.trainingMode && window.VD.runIfValid(performSave)` so Training Mode pauses **only when mistakes are identified** while Sandbox/standalone runs behave like the original app.
>
> Here is what the screens and actions do:
> 1. [Describe Step 1 / Screen 1...]
> 2. [Describe Step 2 / Form fields / Mandatory rules & consequences...]
