// src/document-nodes.jsx
// What a document's template is given that mantle draws, as ordinary nodes: `{title}`, `{body}`, `{field.value}`.
import { useLayoutEffect, useRef, useState } from "react";

// An element another part of mantle fills in, once.
function Filled({ as: As = "span", fill, ...rest }) {
  const node = useRef(null);
  useLayoutEffect(() => { node.current.replaceChildren(); fill(node.current); }, [fill]);
  return <As ref={node} {...rest} />;
}

export function DocumentPage({ value: { fill, graph, ...doc }, children }) {
  const [gone, setGone] = useState(false);
  const [nodes] = useState(() => {
    const field = (f) => ({ ...f, raw: f.value, label: <Filled fill={(n) => fill.name(n, f)} />, value: <Filled fill={(n) => fill.value(n, f)} /> });
    return {
      title: <Filled fill={fill.title} />, body: <Filled as="div" className="body" fill={fill.body} />,
      graph: graph ? <Filled as="section" className="graph" fill={(n) => fill.graph(n, () => setGone(true))} /> : null,
      header: doc.header.map(field), facts: doc.facts.map(field),
      relations: doc.relations.map((g) => ({ ...g, label: <Filled fill={(n) => fill.name(n, g)} /> })),
    };
  });
  return children({ ...doc, ...nodes, name: doc.title, graph: gone ? null : nodes.graph });
}
