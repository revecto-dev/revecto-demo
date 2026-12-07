/** The Mod-Enter key binding: runs the function `ref.current` holds when the key is pressed. */
export function submitBinding(ref) {
  return {
    key: "Mod-Enter",
    preventDefault: true,
    run() {
      ref.current();
      return true;
    },
  };
}
