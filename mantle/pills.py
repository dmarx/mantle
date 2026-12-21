# mantle/pills.py
"""views.yaml's `pills`: which fields' values render as pills, and each pill's
word and colour (ADR-016).

    pills:
      status:                         # a field with values (a vocabulary field)
        - group: citable              # match the values in a group the record
          color: "#3b7d3a"            #   declares on that field (luria.yaml)...
        - values: [Superseded, Rejected]   # ...or name the values outright
          color: "#8a8478"
          label: Retired              # optional: the word shown instead of the value

A field listed here renders its values as pills. The first rule a value
matches gives its colour, and its word when the rule has a `label`. A value
no rule matches is a plain pill. A field not listed renders as text. mantle
gives no value, group or colour a meaning of its own: every match, word and
colour is the site's. Anything the record doesn't have, or a rule of the
wrong shape, is refused by name (DP-007), never ignored.
"""

from __future__ import annotations

RULE_KEYS = {"group", "values", "color", "label"}


def _check_rule(field: str, i: int, rule, groups: set[str], values: set[str]) -> None:
    where = f"views.yaml: pills.{field}[{i}]"
    if not isinstance(rule, dict):
        raise ValueError(f"{where} is not a rule (a mapping with `group` or `values`, and `color`)")
    if stray := sorted(set(rule) - RULE_KEYS):
        raise ValueError(f"{where}: `{stray[0]}` is not a rule key ({', '.join(sorted(RULE_KEYS))})")
    if ("group" in rule) == ("values" in rule):
        raise ValueError(f"{where} needs exactly one of `group` or `values`")
    if not isinstance(rule.get("color"), str) or not rule["color"].strip():
        raise ValueError(f"{where} needs a `color` (any CSS colour)")
    if "label" in rule and not isinstance(rule["label"], str):
        raise ValueError(f"{where}: `label` must be text")
    if "group" in rule and rule["group"] not in groups:
        raise ValueError(f"{where} names group `{rule['group']}`, but the record declares no such group on "
                         f"`{field}` ({', '.join(sorted(groups)) or 'none'})")
    for v in rule.get("values", ()):
        if v not in values:
            raise ValueError(f"{where} names value `{v}`, which no scheme's `{field}` declares "
                             f"({', '.join(sorted(values))})")


def _style(rule: dict) -> dict:
    return {"color": rule["color"], **({"label": rule["label"]} if "label" in rule else {})}


def resolve_pills(config: dict, record: dict) -> dict[str, dict[str, dict[str, dict]]]:
    """scheme -> field -> value -> {color, label?}, for each configured field the
    scheme has. A configured field maps to {} when no rule matches its values."""
    spec = config.get("pills") or {}
    if not isinstance(spec, dict):
        raise ValueError("views.yaml: `pills` maps each field to a list of rules")
    schemes = record["schemes"]
    for field, rules in spec.items():
        declared = [v for s in schemes.values() for v in (s["fields"].get(field) or {}).get("values", ())]
        if not declared:
            raise ValueError(f"views.yaml: pills names `{field}`, but `{field}` is not a field with values in any scheme "
                             f"({', '.join(sorted({f for s in schemes.values() for f in s['fields']}))})")
        if not isinstance(rules, list):
            raise ValueError(f"views.yaml: pills.{field} must be a list of rules")
        groups = {g for v in declared for g in v.get("groups", ())}
        for i, rule in enumerate(rules):
            _check_rule(field, i, rule, groups, {v["value"] for v in declared})
    out: dict[str, dict[str, dict[str, dict]]] = {}
    for prefix, scheme in schemes.items():
        out[prefix] = {}
        for field, rules in spec.items():
            if field not in scheme["fields"]:
                continue
            styles = {}
            for v in scheme["fields"][field]["values"]:
                rule = next((r for r in rules if r.get("group") in v.get("groups", ())
                             or v["value"] in r.get("values", ())), None)
                if rule:
                    styles[v["value"]] = _style(rule)
            out[prefix][field] = styles
    return out
