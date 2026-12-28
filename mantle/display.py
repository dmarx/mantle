# mantle/display.py
"""views.yaml's `fields`: how a field's values look, wherever the page shows
them (ADR-016). Where a field is shown is a separate choice (list `columns`,
the document page); this says only how its values look there.

    fields:
      status:
        display: pill                 # pill or text; a field not listed is text
        colors:                       # optional rules; the first a value matches wins
          - group: citable            # the values in a group the record declares
            color: "#3b7d3a"          #   on this field (luria.yaml)...
          - values: [Superseded, Rejected]   # ...or the values themselves
            color: "#8a8478"
            label: Retired            # optional: the word shown instead of the value
      tags:
        display: pill
        palette: calm                 # values no rule colours take a palette colour
    palettes:                         # the site's own palettes; mantle ships none
      calm: ["#4e79a7", "#f28e2b", "#59a14f"]

A palette colour is picked in the page from the value itself (a hash), so a
value the record adds later is coloured with no change here, and adding one
never moves another's colour. Two values may share one. Every match, word
and colour is the site's: mantle gives none a meaning. Anything the record
doesn't have, or an entry of the wrong shape, is refused by name (DP-007).
No `fields` at all means every value is text, and is never an error.
"""

from __future__ import annotations

DISPLAYS = ("pill", "text")
FIELD_KEYS = {"display", "colors", "palette"}
RULE_KEYS = {"group", "values", "color", "label"}


def _palettes(config: dict) -> dict[str, list[str]]:
    palettes = config.get("palettes") or {}
    if not isinstance(palettes, dict):
        raise ValueError("views.yaml: `palettes` maps a name to a list of colours")
    for name, colours in palettes.items():
        if not _colours(colours):
            raise ValueError(f"views.yaml: palettes.{name} must be a list of colours (any CSS colour)")
    return palettes


def _colours(value) -> bool:
    return isinstance(value, list) and bool(value) and all(isinstance(c, str) and c.strip() for c in value)


def palette_of(where: str, value, palettes: dict[str, list[str]]) -> list[str]:
    if isinstance(value, str):
        if value not in palettes:
            raise ValueError(f"{where} names palette `{value}`, which `palettes:` doesn't define "
                             f"({', '.join(sorted(palettes)) or '(none)'})")
        return palettes[value]
    if not _colours(value):
        raise ValueError(f"{where}: a palette is a name under `palettes` or a list of colours")
    return value


def _check_rule(where: str, field: str, rule, groups: set[str], closed: set[str] | None) -> None:
    if not isinstance(rule, dict):
        raise ValueError(f"{where} is not a rule (a mapping with `group` or `values`, and `color` or `label`)")
    if stray := sorted(set(rule) - RULE_KEYS):
        raise ValueError(f"{where}: `{stray[0]}` is not a rule key ({', '.join(sorted(RULE_KEYS))})")
    if ("group" in rule) == ("values" in rule):
        raise ValueError(f"{where} needs exactly one of `group` or `values`")
    if "color" not in rule and "label" not in rule:
        raise ValueError(f"{where} needs a `color` or a `label`")
    if "color" in rule and (not isinstance(rule["color"], str) or not rule["color"].strip()):
        raise ValueError(f"{where}: `color` must be a CSS colour")
    if "label" in rule and not isinstance(rule["label"], str):
        raise ValueError(f"{where}: `label` must be text")
    if "group" in rule and rule["group"] not in groups:
        raise ValueError(f"{where} names group `{rule['group']}`, but the record declares no such group on "
                         f"`{field}` ({', '.join(sorted(groups)) or 'none'})")
    for v in rule.get("values", ()):
        if closed is not None and v not in closed:
            raise ValueError(f"{where} names value `{v}`, which `{field}` doesn't allow in any scheme "
                             f"({', '.join(sorted(closed))})")


def _style(rule: dict) -> dict:
    return {k: rule[k] for k in ("color", "label") if k in rule}


def _styles(rules: list[dict], vocab: dict | None) -> dict[str, dict]:
    """value -> {color?, label?} for one scheme's field: each declared value by the first
    rule it matches. Where the field is open (or plain), a value named outright that it
    doesn't declare is in no group, so the first rule naming it wins. The page reads this
    map and matches nothing itself."""
    declared = (vocab or {}).get("values", ())
    styles = {}
    for v in declared:
        if rule := next((r for r in rules if r.get("group") in v.get("groups", ())
                         or v["value"] in r.get("values", ())), None):
            styles[v["value"]] = _style(rule)
    if vocab is None or not vocab.get("closed", True):
        for rule in rules:
            for value in rule.get("values", ()):
                styles.setdefault(value, _style(rule))
    return styles


def resolve_display(config: dict, record: dict) -> dict[str, dict[str, dict]]:
    """scheme -> field -> {as, values?, palette?}, for each listed field the scheme has.
    `values` maps a value some rule matched to its {color?, label?}."""
    palettes = _palettes(config)
    spec = config.get("fields") or {}
    if not isinstance(spec, dict):
        raise ValueError("views.yaml: `fields` maps a field to how its values look")
    schemes = record["schemes"]
    resolved: dict[str, dict] = {}
    for field, entry in spec.items():
        where = f"views.yaml: fields.{field}"
        carriers = [s for s in schemes.values() if field in s["fields"] or field in s.get("plain", {})]
        if not carriers:
            names = sorted({f for s in schemes.values() for f in (*s["fields"], *s.get("plain", {}))})
            raise ValueError(f"{where}: `{field}` is not a field of any scheme ({', '.join(names)})")
        if not isinstance(entry, dict):
            raise ValueError(f"{where} must be a mapping (`display`, and for a pill `colors` and `palette`)")
        if stray := sorted(set(entry) - FIELD_KEYS):
            raise ValueError(f"{where}: `{stray[0]}` is not a field display key ({', '.join(sorted(FIELD_KEYS))})")
        if "display" not in entry:
            raise ValueError(f"{where} needs a `display` ({', '.join(DISPLAYS)})")
        if entry["display"] not in DISPLAYS:
            raise ValueError(f"{where}: `{entry['display']}` is not a display ({', '.join(DISPLAYS)})")
        if entry["display"] != "pill":
            if {"colors", "palette"} & set(entry):
                raise ValueError(f"{where}: `palette` and `colors` need `display: pill`")
            resolved[field] = {"as": entry["display"]}
            continue
        rules = [] if entry.get("colors") is None else entry["colors"]
        if not isinstance(rules, list):
            raise ValueError(f"{where}.colors must be a list of rules")
        vocabs = [s["fields"][field] for s in carriers if field in s["fields"]]
        groups = {g for vocab in vocabs for v in vocab["values"] for g in v.get("groups", ())}
        # Undeclared values are refused only where every carrier is a closed vocabulary.
        open_ = len(vocabs) < len(carriers) or any(not vocab.get("closed", True) for vocab in vocabs)
        closed = None if open_ else {v["value"] for vocab in vocabs for v in vocab["values"]}
        for i, rule in enumerate(rules):
            _check_rule(f"{where}.colors[{i}]", field, rule, groups, closed)
        resolved[field] = {"as": "pill", "rules": rules,
                           **({"palette": palette_of(where, entry["palette"], palettes)} if "palette" in entry else {})}
    out: dict[str, dict[str, dict]] = {}
    for prefix, scheme in schemes.items():
        out[prefix] = {}
        for field, how in resolved.items():
            if field not in scheme["fields"] and field not in scheme.get("plain", {}):
                continue
            if how["as"] != "pill":
                out[prefix][field] = dict(how)
                continue
            out[prefix][field] = {"as": "pill", **({"palette": how["palette"]} if "palette" in how else {}),
                                  "values": _styles(how["rules"], scheme["fields"].get(field))}
    return out
