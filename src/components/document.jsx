// src/components/document.jsx
// The parts of a document's page that mantle fills in, for its template to place (templates/document.jsx).
// What is inside each is not React's: it is made once, when the part is placed.
import { useLayoutEffect, useRef, useState } from "react";
import { usePage } from "./page.js";

/** The document shown: templates/document.jsx lists it all. */
export const useDocument = () => usePage(["document", "docs"], "useDocument");

function Part({ as: As, part, of, ...rest }) {
  const { fill } = useDocument();
  const node = useRef(null);
  useLayoutEffect(() => {
    node.current.replaceChildren();
    fill[part](node.current, of);
  }, [fill, part, of]);
  return <As ref={node} {...rest} />;
}

/** Its title, as its text writes it where the text opens with one. */
export const Title = (props) => <Part as="h1" part="title" {...props} />;

/** Its text, less that title. */
export const Body = (props) => <Part as="div" part="body" className="body" {...props} />;

/** The value of one of its `header` or `facts`, as the site shows that field: pills, links or text, with their notes. */
export const Value = ({ of, as = "span", ...props }) => <Part as={as} part="value" of={of} {...props} />;

/** The name of a field, or of one of its `relations` with how many there are, with its note. */
export const Name = ({ of, as = "span", ...props }) => <Part as={as} part="name" of={of} {...props} />;

/** Its graph, and nothing when it has none or the graph can't be drawn. */
export function Graph(props) {
  const { graph } = useDocument();
  return graph ? <Drawn {...props} /> : null;
}
function Drawn(props) {
  const { fill } = useDocument();
  const node = useRef(null);
  const [gone, setGone] = useState(false);
  useLayoutEffect(() => {
    node.current.replaceChildren();
    fill.graph(node.current, () => setGone(true));
  }, [fill]);
  return gone ? null : <section ref={node} className="graph" {...props} />;
}
