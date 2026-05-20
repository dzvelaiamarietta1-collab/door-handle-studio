export type Handle = {
  id: string;
  name: string;
  src: string;
};

/**
 * Drop transparent-PNG handle images into /public/handles/ matching these filenames,
 * or edit this array to point at your own filenames / add more products.
 */
export const HANDLES: Handle[] = [
  { id: "h1", name: "Classic Lever",  src: "/handles/handle-1.png" },
  { id: "h2", name: "Modern Bar",     src: "/handles/handle-2.png" },
  { id: "h3", name: "Round Knob",     src: "/handles/handle-3.png" },
  { id: "h4", name: "Brass Pull",     src: "/handles/handle-4.png" },
  { id: "h5", name: "Square Lever",   src: "/handles/handle-5.png" },
  { id: "h6", name: "Vertical Bar",   src: "/handles/handle-6.png" },
];
