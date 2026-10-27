/** Reveal an invalid field, including when it sits inside nested collapsed sections. */
export function expandEditorDetails(element: Element): void {
  let parent = element.parentElement;
  while (parent) {
    if (parent instanceof HTMLDetailsElement) parent.open = true;
    parent = parent.parentElement;
  }
}

/** Open an anchor target before navigating to it from an editor's section links. */
export function expandEditorAnchor(id: string): void {
  const target = document.getElementById(id);
  if (target instanceof HTMLDetailsElement) target.open = true;
}
