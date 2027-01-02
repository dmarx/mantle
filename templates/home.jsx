// templates/home.jsx
// The front page where it is a file of the repository, its README unless views.yaml's `home` says otherwise. To change it, copy this file into your repository and
// name the copy in views.yaml, `templates: {home: PATH}`. It imports only "mantle", so the copy works as it is.
// To add to it rather than change it, import it from "mantle/pages/home" and need no copy. The guide: https://dmarx.github.io/mantle/#/doc/DOC-002
//
// <Body/> is the file as written, and <Source/> a link to it. For a front page of your own, name a page as `home` instead.
import { Body, Source } from "mantle";

export default function Home() {
  return (
    <>
      <Body as="article" className="body page home" />
      <Source />
    </>
  );
}
