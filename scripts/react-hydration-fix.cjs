/**
 * Loader for webpack and Turbopack, used in next.config.js.
 *
 * The React inside Next.js 15 has a bug: when a part of the page arrives in the
 * moment React attaches to the HTML around it, React loses its place, reports
 * error #418 and draws the whole page again (react/react#37584). This adds the
 * fix React made later (react/react#35494): go back to the element before trying
 * it again. The React inside Next.js 16.4 has the fix, and then this changes nothing.
 */
module.exports = function fixReactHydration(source) {
  return source.replace(
    /(case 5:\s+resetHooksOnUnwind\((\w+)\);)(\s+default:)/,
    (_, before, fiber, after) => `${before}
      if (${fiber} === hydrationParentFiber) {
        popToNextHostParent(${fiber});
        if (!isHydrating) isHydrating = true;
        else if (${fiber}.stateNode) nextHydratableInstance = ${fiber}.stateNode;
      }${after}`,
  );
};
