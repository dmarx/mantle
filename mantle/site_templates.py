# mantle/site_templates.py
"""views.yaml's `templates`: the repository's own file for a page every site has, in place of the one mantle ships.

Each of mantle's `templates/` is a page, named by its file. A site that names none gets them as they are.
"""
from pathlib import Path

from mantle.publication import template_path

SHIPPED = {p.stem: p for p in sorted((Path(__file__).parents[1] / "templates").iterdir()) if p.suffix in (".jsx", ".mdx")}


def resolve_templates(config: dict) -> dict[str, str]:
    """{page: path} for the pages the repository lays out itself."""
    own = config.get("templates") or {}
    if not isinstance(own, dict):
        raise ValueError("views.yaml: `templates` must name a file for each page it replaces, as `search: templates/search.jsx`")
    for name in own:
        if name not in SHIPPED:
            raise ValueError(f"templates: `{name}` is not a page mantle has a template for; those are {', '.join(SHIPPED)}")
    return {name: template_path(f"templates.{name}", str(path)) for name, path in own.items()}
