// templates/chapter.jsx
// A manuscript's chapter (#/manuscript/WORK/CHAPTER). To change it, copy this file into your repository and
// name the copy in views.yaml, `templates: {chapter: PATH}`. It imports only "mantle", so the copy works as it is.
// To add to it rather than change it, import it from "mantle/pages/chapter" and need no copy. The guide: https://dmarx.github.io/mantle/#/doc/DOC-002
//
// <Body/> is its text, title included, <Graph/> the graph of what it cites, and <Source/> a link to its file.
// useManuscript() gives:
//   title
//   work             the manuscript: {title, href}
//   source           its file in the repository: {href, label, path}; null when that is shown nowhere
//   graph            whether it has a graph
//   previous, next   the chapters either side: {title, href}, or null
import { Body, Graph, Source, useManuscript } from "mantle";

const Text = () => <Body as="article" className="body manuscript" />;

export default function Chapter() {
  const { work, graph, previous, next } = useManuscript();
  return (
    <>
      <p className="crumbs"><a href={work.href}>{work.title}</a><Source /></p>
      {graph ? <div className="doc"><Text /><aside><Graph /></aside></div> : <Text />}
      <nav className="chapters" aria-label="Chapters">
        {previous && <a rel="prev" href={previous.href}>← {previous.title}</a>}
        {next && <a rel="next" href={next.href}>{next.title} →</a>}
      </nav>
    </>
  );
}
