# mantle/make_data.py
"""Write the site's Parquet shards and manifest from a `luria export` database.

    python -m mantle.record_meta --root PATH/TO/record --out build/record-meta.json
    python -m mantle.make_data --db build/record.sqlite --meta build/record-meta.json --out site/data [--views views.yaml] [--root PATH/TO/record] [--copies 10]

Every file is a shard of bounded size, sorted so that the one question a
page asks of it is answered by row-group statistics (min/max), not a scan.
Bounded shards keep each footer bounded too; a first read fetches it whole.
A page computes which shard to read from its route alone.

- `documents.<k>.parquet`: every document of every scheme, with frontmatter
  and body, in shard `fnv1a(code) % documentShards`, sorted by code.
- `links.<k>.parquet`: every edge twice, once from each end (`dir` out or
  in), with the other end's title, in the shard of `doc`, sorted by `doc`.
  Inbound links are computed here, by the record's reader; no source
  stores them. Each row carries how it reads on `doc`'s page (`reading`,
  `label`): an inbound link as the declared converse (readings.py).
- `view.<SCHEME>.by-<sort>.<k>.parquet`: a list view's rows (views.py,
  views.yaml) in one sort order, `rank` 0-based in that order, ranks
  `k*shardRows` up in shard k. A many-valued field is shown joined by ", ".
- `view.<SCHEME>.by-<field>-<sort>.<k>.parquet`: the same, ranked by a
  filter field first; the manifest gives each value's first rank
  (`offset`) and count.
- `terms.<field>.<k>.parquet`: a term index (terms.py, views.yaml's
  `terms`): a row per document and value of the field, across schemes.
- `graph.<table>.parquet`: the record's graph (graph_data.py): documents,
  edges, the values the graph views read, and which document cites which.
- `manifest.json`: which build it is (`build`: the commit `--root` is at,
  when it is a git checkout, the export's own stamp, and mantle's commit), page size, shard
  sizes, the schemes (a body links their bare codes), and each view: title, blurb, columns, sorts, and filters
  with their values' labels and meanings, from the record (record-meta.json),
  how its fields look (`display`) and its document page's layout (`document`),
  and `publication`: the markdown files views.yaml's `files` binds and the
  queries their passages name (publication.py), which `scripts/publish.mjs`
  writes.

Ties break by number, ascending, and nulls sort last, so a descending page
is exactly the ascending ranks read backwards.

`--copies N` writes the whole record N times over, renumbered, to see
whether a page's cost stays bounded as the record grows.
"""

from __future__ import annotations

import json
import subprocess
from datetime import datetime
from pathlib import Path

import duckdb
import fire
import pyarrow as pa
import pyarrow.parquet as pq
from loguru import logger
from omegaconf import OmegaConf

from mantle import graph_data
from mantle.descriptions import field_descriptions, field_labels, value_meanings
from mantle.display import resolve_display
from mantle.home import resolve_home, write_home
from mantle.images import chapter_texts, write_images
from mantle.publication import page_sources, resolve_publication
from mantle.site_templates import resolve_templates
from mantle.repository import resolve_repository
from mantle.notes import resolve_notes
from mantle.neighbourhood import field_names, resolve_cited, resolve_neighbourhood, write_marks
from mantle.readings import create_links
from mantle.terms import resolve_terms, write_terms
from mantle.version import commit
from mantle.views import View, ident, literal, resolve, sort_key
from mantle.docs_part import resolve_docs
from mantle.hover import resolve_hover, write_hovers



def fnv1a(text: str) -> int:
    """32-bit FNV-1a over UTF-8: a code's document shard (the page's `fnv1a` agrees)."""
    h = 0x811C9DC5
    for b in text.encode("utf-8"):
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return h


def write(con: duckdb.DuckDBPyConnection, query: str, path: Path, row_group: int,
          stats: list[str]) -> tuple[int, int]:
    # pyarrow writes the row groups asked for; DuckDB's writer rounds a row
    # group up to its 2,048-row vector, which is what decides how much a
    # lookup reads. Statistics only for the columns a query filters by: by
    # default every column's min/max goes in the footer, and for bodies and
    # summaries that is most of their text (one documents file's footer
    # was 3.3 MB).
    pq.write_table(con.sql(query).to_arrow_table(), path, row_group_size=row_group,
                   compression="zstd", write_statistics=stats)
    return path.stat().st_size, pq.ParquetFile(path).metadata.serialized_size


def family(con: duckdb.DuckDBPyConnection, name: str, queries: list[tuple[str, Path]],
           row_group: int, stats: list[str]) -> None:
    sizes = [write(con, q, p, row_group, stats) for q, p in queries]
    logger.info(f"{name}: {len(sizes)} files, {sum(s for s, _ in sizes):,} bytes, "
                f"largest footer {max((f for _, f in sizes), default=0):,}")  # a scheme with no documents yet writes none


def filter_value(value: str, n: int, offset: int, declared: dict) -> dict:
    """A filter value as the manifest lists it: the record's label and meaning
    for it, and where it starts."""
    d = declared.get(value, {})
    return {"value": value, "label": d.get("label", value), "blurb": d.get("blurb", ""), "n": n, "offset": offset}


def write_view(con: duckdb.DuckDBPyConnection, view: View, target: Path, many: set, page_size: int,
               shard_rows: int, display: dict[str, dict] | None = None) -> dict:
    """A view's copies, one per sort and one per filter and sort, and its manifest entry."""
    names = list(dict.fromkeys([c.name for c in view.columns] + view.sorts + [f.field for f in view.filters]))
    fields = [n for n in names if n not in ("number", "code", "title", "status", "date")]
    picks = [(f"string_agg(v.value, ', ' ORDER BY v.position) FILTER (WHERE v.field = {literal(f)})"
              if (view.scheme, f) in many else
              f"coalesce(max(v.value) FILTER (WHERE v.field = {literal(f)} AND v.position = 0)"
              f"{', ' + literal(view.defaults[f]) if f in view.defaults else ''})") + f" AS {ident(f)}" for f in fields]
    con.execute(f"""CREATE OR REPLACE TEMP TABLE vrows AS
        SELECT d.number, d.code, d.title, d.status, d.date{''.join(', ' + p for p in picks)}
        FROM (SELECT * FROM docs WHERE scheme = {literal(view.scheme)}) d LEFT JOIN vals v USING (code)
        GROUP BY d.number, d.code, d.title, d.status, d.date""")
    n = con.execute("SELECT count(*) FROM vrows").fetchone()[0]
    cols = ", ".join(ident(c) for c in dict.fromkeys(["number", "code"] + [c.name for c in view.columns]))
    group = lambda f: f"{sort_key(view, f)} ASC NULLS LAST, {ident(f)} ASC NULLS LAST"
    copies = [(f"by-{s}", f"{sort_key(view, s)} ASC NULLS LAST, number ASC") for s in view.sorts]
    copies += [(f"by-{f.field}-{s}", f"{group(f.field)}, {sort_key(view, s)} ASC NULLS LAST, number ASC")
               for f in view.filters for s in view.sorts]
    for name, order in copies:
        con.execute(f"CREATE OR REPLACE TEMP TABLE ranked AS "
                    f"SELECT row_number() OVER (ORDER BY {order}) - 1 AS rank, {cols} FROM vrows")
        family(con, f"view.{view.name}.{name}", [
            (f"SELECT * FROM ranked WHERE rank // {shard_rows} = {k} ORDER BY rank",
             target / f"view.{view.name}.{name}.{k}.parquet") for k in range(-(-n // shard_rows))],
            page_size, ["rank"])
    filters = []
    for f in view.filters:
        declared = {v["value"]: v for v in f.values}
        counts = con.execute(f"""SELECT {ident(f.field)}, count(*), sum(count(*)) OVER (ORDER BY {group(f.field)}) - count(*)
            FROM vrows WHERE {ident(f.field)} IS NOT NULL GROUP BY 1 ORDER BY {group(f.field)}""").fetchall()
        filters.append({"field": f.field, "label": f.label,
                        "values": [filter_value(v, c, o, declared) for v, c, o in counts]})
    return {"name": view.name, "scheme": view.scheme, "title": view.title, "blurb": view.blurb, "n": n,
            "columns": [{"name": c.name, "label": c.label, "sort": c.sort, "vocabulary": c.vocabulary, "many": c.many}
                        for c in view.columns],
            "sorts": view.sorts, "filters": filters, "display": display or {},
            "document": {"header": view.header, "hide": view.hide}}


def _head(root: str | Path | None) -> dict[str, str]:
    """The commit a record checkout is at, and its date, or {} when it is not a git checkout."""
    if not root:
        return {}
    try:
        out = subprocess.run(["git", "-C", str(root), "log", "-1", "--format=%H%n%cI"],
                             capture_output=True, text=True, check=True).stdout.split()
    except (OSError, subprocess.CalledProcessError):
        logger.warning(f"{root}: not a git checkout, so the build names no commit")
        return {}
    if len(out) != 2:
        return {}
    # One spelling whichever git wrote it: newer gits write a UTC date with `Z`, older ones `+00:00`.
    return {"commit": out[0], "committed": datetime.fromisoformat(out[1]).isoformat()}


def site_of(record: dict, spec: dict) -> dict:
    """The site's own facts: the record's (its title), with views.yaml's `title` over it."""
    return {**record.get("site", {}), **({"title": str(spec["title"])} if spec.get("title") else {})}


def build_stamp(con, root: str | Path | None = None) -> dict[str, str]:
    """Which build of the record this is, for anything that answers from the site to say what its answer
    is as of: the commit the record's checkout (`root`) is at, with its date, and the export's own
    `exported_at` and luria version, and the commit of the mantle that built it (version.py). The export's
    `root` is a path on the building machine, and is left out. A value with no source is absent, not guessed."""
    exported = dict(con.execute("SELECT key, value FROM s.meta").fetchall())
    stamp = {**_head(root), "exported": exported.get("exported_at", ""), "luria": exported.get("luria", ""),
             "mantle": commit()}
    return {k: str(v) for k, v in stamp.items() if v}


def write_journals(con: duckdb.DuckDBPyConnection, publication: dict, target: Path) -> list[str]:
    """`journal.entries.parquet`: every entry of each journal a `journal-book` binding names, with its tags in
    the order the entry writes them (the export inserts them so; it stores no position), for `scripts/publish.mjs` to lay its books out. Only bound journals: an entry's body is
    the largest thing a record holds, and the site needs none it does not publish."""
    names = sorted({f["journal"]["name"] for f in publication.get("files", []) if f.get("layout") == "journal-book"})
    if not names:
        return []
    target.mkdir(parents=True, exist_ok=True)
    wanted = ", ".join("'" + n.replace("'", "''") + "'" for n in names)
    con.execute(f"""COPY (SELECT e.journal, e.created, e.title, e.path, e.body,
            coalesce((SELECT list(t.tag ORDER BY t.rowid) FROM s.journal_tags t
                      WHERE t.journal = e.journal AND t.created = e.created), []) AS tags
        FROM s.journal_entries e WHERE e.journal IN ({wanted}) ORDER BY e.journal, e.created, e.path)
        TO '{target / "journal.entries.parquet"}' (FORMAT parquet)""")
    return ["journal.entries.parquet"]


#: The row of the export's `descriptions` each layout is laid out from, and what to say when it is absent.
DESCRIPTIONS = {
    "record-description": ("record", "the record description"),
    "configuration-reference": ("configuration", "luria's configuration reference, which luria exports only "
                                                 "from its own tree"),
}


def attach_descriptions(con: duckdb.DuckDBPyConnection, publication: dict) -> None:
    """Each binding's facts, from its row of the export's `descriptions`, as luria worked them out: for the
    record description, each scheme's contract, the kinds `luria new` files and the settings off its
    defaults; for the configuration reference, the schema's sections with the passages describing them.
    Nothing here derives them again (luria ADR-180, item 4)."""
    bound = [f for f in publication.get("files", []) if f.get("layout") in DESCRIPTIONS]
    if not bound:
        return
    try:
        rows = dict(con.execute("SELECT name, facts FROM s.descriptions").fetchall())
    except duckdb.CatalogException:
        raise ValueError(f"files.{bound[0]['name']}: this export has no `descriptions` table to lay the "
                         "page out from; it is written by a luria newer than 3.0.0") from None
    for f in bound:
        name, what = DESCRIPTIONS[f["layout"]]
        if name not in rows:
            raise ValueError(f"files.{f['name']}: this export carries no `{name}` description, the facts of {what}")
        f["facts"] = json.loads(rows[name])


def write_citations(con: duckdb.DuckDBPyConnection, publication: dict, target: Path) -> list[str]:
    """`citations.parquet`: every citation site the export counts (path, line, code, whether the code resolves,
    whether a directive excuses it), for `scripts/publish.mjs` to load as `citations`, such as a query that
    counts what cites a document. Only for a publication that runs SQL: no page of the site reads it."""
    if "tables" not in publication:
        return []
    target.mkdir(parents=True, exist_ok=True)
    con.execute(f"""COPY (SELECT path, line, code, resolves, excused FROM s.citations ORDER BY path, line, code)
        TO '{target / "citations.parquet"}' (FORMAT parquet)""")
    return ["citations.parquet"]


def write_values(con: duckdb.DuckDBPyConnection, publication: dict, target: Path) -> list[str]:
    """`values.parquet`: every value of every field, as each document wrote it, for `scripts/publish.mjs` to load as
    `vals`. The page's own file (graph_data.py) has only the fields the graph views read, so a query of another came
    back empty. Only for a publication that runs SQL, as `citations.parquet` is."""
    if "tables" not in publication:
        return []
    target.mkdir(parents=True, exist_ok=True)
    con.execute(f"""COPY (SELECT code, field, position, value FROM vals ORDER BY field, code, position)
        TO '{target / "values.parquet"}' (FORMAT parquet, COMPRESSION zstd)""")
    return ["values.parquet"]


def main(db: str, out: str = "site/data", meta: str = "record-meta.json", views: str = "views.yaml", copies: int = 1, page_size: int = 50,
         shard_docs: int = 500, shard_rows: int = 1000, doc_group: int = 32, link_group: int = 256,
         root: str = "") -> None:
    target = Path(out)
    target.mkdir(parents=True, exist_ok=True)
    for old in [*target.glob("*.parquet"), *target.glob("manifest.json")]:
        old.unlink()
    con = duckdb.connect()
    con.execute("INSTALL sqlite; LOAD sqlite")
    con.execute(f"ATTACH '{Path(db).resolve()}' AS s (TYPE sqlite, READ_ONLY)")

    # Copy k renames every code with a `~k` suffix and renumbers past copy
    # k-1, so codes stay unique and edges stay inside their copy.
    suffix = "CASE WHEN k = 0 THEN {c} ELSE {c} || '~' || k END"
    con.execute(f"""CREATE TEMP TABLE docs AS
        SELECT {suffix.format(c='code')} AS code, scheme, number + k * 1000000 AS number,
               title, status, date, path, frontmatter, body
        FROM s.documents, range({copies}) t(k)""")
    con.execute(f"""CREATE TEMP TABLE edges AS
        SELECT {suffix.format(c='source')} AS source, relation,
               {suffix.format(c='target')} AS target, because
        FROM s.edges, range({copies}) t(k)""")
    con.execute(f"""CREATE TEMP TABLE vals AS
        SELECT {suffix.format(c='code')} AS code, field, position, value FROM s.fields, range({copies}) t(k)""")
    graph_data.create_cites(con)
    codes = [c for (c,) in con.execute("SELECT code FROM docs").fetchall()]
    shards = max(1, -(-len(codes) // shard_docs))
    shard_map = pa.table({"code": codes, "shard": [fnv1a(c) % shards for c in codes]})
    con.register("shard_map", shard_map)
    family(con, "documents", [
        (f"SELECT d.* FROM docs d JOIN shard_map USING (code) WHERE shard = {k} ORDER BY code",
         target / f"documents.{k}.parquet") for k in range(shards)], doc_group, ["code"])
    record = json.loads(Path(meta).read_text(encoding="utf-8"))
    # Each link from both ends, read the way its page lists it: inbound as the
    # declared converse, under that field's label (readings.py, luria ADR-174).
    create_links(con, record)
    family(con, "links", [
        (f"SELECT l.* FROM links l JOIN shard_map m ON m.code = l.doc WHERE shard = {k} "
         f"ORDER BY doc, dir DESC, reading, relation, other", target / f"links.{k}.parquet") for k in range(shards)],
        link_group, ["doc"])

    present = {}
    for scheme, fld in con.execute("SELECT DISTINCT d.scheme, f.field FROM s.fields f JOIN s.documents d USING (code)").fetchall():
        present.setdefault(scheme, set()).add(fld)
    many = {(sc, f) for sc, f in con.execute(
        "SELECT DISTINCT d.scheme, f.field FROM s.fields f JOIN s.documents d USING (code) WHERE f.position > 0").fetchall()}
    for sc, spec in record["schemes"].items():
        many |= {(sc, f) for f, x in {**spec["fields"], **spec["plain"]}.items() if x["many"]}
    spec = OmegaConf.to_container(OmegaConf.load(views))
    display = resolve_display(spec, record)  # refused by name before any view is written
    publication = resolve_publication(spec, record)
    templates = resolve_templates(spec)  # the site's own, for pages mantle ships (site_templates.py)
    hovers = resolve_hover(spec, record, present)
    notes = resolve_notes(spec)  # which names and values offer what they mean (notes.py)
    relations = {r for (r,) in con.execute("SELECT DISTINCT relation FROM edges").fetchall()}
    drawn = resolve_neighbourhood(spec, record, present, display, relations)
    cited = resolve_cited(spec, record, present, display, relations)  # those of the chapters and pages that ask
    # Every graph of the site, by where it is, for what they read of a document and call it.
    graphs = {**drawn, **{f"pages.{n}": g for n, g in cited["pages"].items()},
              **({"manuscripts": cited["manuscripts"]} if cited["manuscripts"] else {})}
    scheme = str((spec.get("docs") or {}).get("scheme") or "")
    docs = resolve_docs(spec, record, dict(con.execute(
        "SELECT code, path FROM docs WHERE scheme = ?", [scheme]).fetchall()))  # the site's documentation
    paths = dict(con.execute("SELECT code, path FROM docs").fetchall())
    page_sources(publication, paths)
    repository = resolve_repository(spec, root)
    if docs and repository and not docs["sourceUrl"]:
        docs["sourceUrl"] = repository["source"]
    home = resolve_home(spec, root, docs, publication.get("pages", []), set(paths))
    bodies = con.execute("SELECT path, body FROM docs WHERE contains(body, '![') OR contains(lower(body), '<img')").fetchall()
    # The repository's images that the front page, the documents and the manuscripts show (images.py).
    images = write_images([*write_home(home, root, target), *bodies, *(chapter_texts(spec, Path(root)) if root else [])], root, target)
    entries = [write_view(con, v, target, many, page_size, shard_rows, display.get(v.scheme))
               for v in resolve(spec, record, present, logger.warning)]
    terms = [write_terms(con, t, list(record["schemes"]), target, page_size, shard_rows)
             for t in resolve_terms(spec, record)]
    schemes = [s for (s,) in con.execute("SELECT DISTINCT scheme FROM docs ORDER BY 1").fetchall()]
    hover = write_hovers(con, hovers, target)  # the text a code's link shows on hover (hover.py)
    marks = write_marks(con, graphs, target)  # what the graphs bind (neighbourhood.py)
    write_journals(con, publication, target)  # the entries a journal-book binding lays out
    write_citations(con, publication, target)  # the citation sites a publication's SQL may count
    write_values(con, publication, target)  # and every field's values, which it may join
    attach_descriptions(con, publication)  # the facts a record-description binding lays out
    manifest = {"build": build_stamp(con, root), "site": site_of(record, spec), "pageSize": page_size, "shardRows": shard_rows, "documentShards": shards, "schemes": schemes,
                "views": entries, "terms": terms, "graphs": graph_data.write(con, record, target),
                "publication": publication, "templates": templates, "hover": hover, "notes": notes,
                # Only what a note may show: a site that turns them off doesn't ship their text.
                "descriptions": field_descriptions(record) if any({"fields", "relations"} & set(k) for k in notes.values()) else {},
                "labels": field_labels(record),
                # Every field and relation, by name, which the build checks a site's templates against (check-templates.mjs).
                "names": sorted({"code", "title", "scheme", "number"}.union(*field_labels(record).values(), *present.values())),
                "meanings": value_meanings(record) if any("values" in k for k in notes.values()) else {},
                "home": home, "images": images, **({"repository": repository} if repository else {}),
                "docGraph": {"schemes": drawn, **cited, "marks": marks, "names": field_names(record, graphs)}, **({"docs": docs} if docs else {})}
    (target / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    files = list(target.glob("*.parquet"))
    logger.info(f"{target}: {len(files)} files, {sum(p.stat().st_size for p in files):,} bytes of Parquet")


if __name__ == "__main__":
    fire.Fire(main)
