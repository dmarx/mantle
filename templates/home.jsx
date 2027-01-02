// templates/home.jsx
// The front page where it is a file of the repository, its README unless views.yaml's `home` says otherwise. To change
// it, copy this file into your repository and name the copy in views.yaml, `templates: {home: PATH}`. It imports
// nothing, so the copy works as it is. For a front page of your own, name a page as `home` instead.
//
// It is given, as props:
//   body     the file as written, a node
//   source   the file in the repository: {href, label, path}; null when that is shown nowhere

export default function Home({ body, source }) {
  return (
    <>
      {body}
      {source && <a className="source-link" href={source.href} rel="noopener" target="_blank" title={source.path}>Source on {source.label}</a>}
    </>
  );
}
