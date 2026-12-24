/**
 * Fires the browser events a visitor causes, so a test goes through the same
 * path as a real click or key press. React 19 has no `Simulate` any more.
 */
const send = (target: Element, type: "Event" | "FocusEvent" | "MouseEvent", name: string) =>
  target.dispatchEvent(new (target.ownerDocument.defaultView as any)[type](name, { bubbles: true, cancelable: true }));

export const fire = {
  click: (target: Element) => send(target, "MouseEvent", "click"),
  focus: (target: Element) => send(target, "FocusEvent", "focusin"),
  submit: (form: Element) => send(form, "Event", "submit"),
  change(field: Element, value: string) {
    // React watches the element's own `value`. Only the original setter leaves
    // the new text for the event to report, as typing does.
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, value);
    send(field, "Event", field.tagName === "SELECT" ? "change" : "input");
  },
};
