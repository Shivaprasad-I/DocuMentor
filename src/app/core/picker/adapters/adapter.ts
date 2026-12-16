/**
 * Framework-specific locator hooks plugged into the shared element-locator engine.
 * Keep implementations pure DOM + TypeScript (no Angular DI or browser-extension APIs).
 */
export interface LocatorAdapter {
  /** Stable identifier persisted as optional metadata on recorded flows (e.g. 'generic', 'qooxdoo'). */
  readonly name: string;

  /** Returns true when this adapter's framework is detected inside the given DOM root. */
  detect(root: ParentNode): boolean;

  /** Optional extra attribute names checked ahead of default priority attributes. */
  readonly priorityAttributes?: readonly string[];

  /** Maps a hovered/clicked DOM element to its logical target control. */
  snapInteractiveTarget(el: Element): Element;

  /** Returns true when an element id is framework-generated / unstable across loads. */
  isGeneratedId(id: string): boolean;

  /** Converts a class name into a CSS selector token (or null to skip it). */
  classSelectorToken(cls: string): string | null;
}
