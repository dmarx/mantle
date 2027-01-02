// templates/chapter.jsx
// A manuscript's chapter (#/manuscript/WORK/CHAPTER). To change it, copy this file into your repository and name the
// copy in views.yaml, `templates: {chapter: PATH}`. It imports nothing, so the copy works as it is.
//
// It is given, as props:
//   title
//   work             the manuscript: {title, href}
//   source           its file in the repository: {href, label, path}; null when that is shown nowhere
//   body             its text, title included, beside the graph of what it cites where the site draws one; a node
//   previous, next   the chapters either side: {title, href}, or null

export default function Chapter({ work, source, body, previous, next }) {
  return (
    <>
      <p className="crumbs">
        <a href={work.href}>{work.title}</a>
        {source && <a className="source-link" href={source.href} rel="noopener" target="_blank" title={source.path}>Source on {source.label}</a>}
      </p>
      {body}
      <nav className="chapters" aria-label="Chapters">
        {previous && <a rel="prev" href={previous.href}>← {previous.title}</a>}
        {next && <a rel="next" href={next.href}>{next.title} →</a>}
      </nav>
    </>
  );
}
