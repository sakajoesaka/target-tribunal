"""ChEMBL: medicinal chemistry. How many potent compounds exist, how potent the
best one is, and which mechanisms of action are known.

API: https://www.ebi.ac.uk/chembl/api/data/
"""

from __future__ import annotations

from collections import Counter
from typing import Any

from ..models import Evidence
from .http import Http

API = "https://www.ebi.ac.uk/chembl/api/data"


class ChEMBL:
    def __init__(self, http: Http):
        self.http = http

    def target_for_accession(self, accession: str) -> dict[str, Any] | None:
        data = self.http.get_json(f"{API}/target.json", {"target_components__accession": accession, "limit": 20})
        singles = [t for t in data["targets"] if t["target_type"] == "SINGLE PROTEIN" and t["organism"] == "Homo sapiens"]
        return singles[0] if singles else None

    def summary(self, target_chembl_id: str) -> dict[str, Any]:
        def count(**filters) -> int:
            d = self.http.get_json(f"{API}/activity.json", {"target_chembl_id": target_chembl_id, "limit": 1, **filters})
            return d["page_meta"]["total_count"]

        best = self.http.get_json(f"{API}/activity.json", {
            "target_chembl_id": target_chembl_id, "pchembl_value__isnull": "false",
            "order_by": "-pchembl_value", "limit": 5,
            "only": "molecule_chembl_id,molecule_pref_name,pchembl_value,standard_type",
        })["activities"]
        mechs = self.http.get_json(f"{API}/mechanism.json", {"target_chembl_id": target_chembl_id, "limit": 100})["mechanisms"]
        return {
            "target_chembl_id": target_chembl_id,
            "n_measured": count(pchembl_value__isnull="false"),
            "n_potent": count(pchembl_value__gte=7),  # <= 100 nM
            "best": best,
            "mechanisms": mechs,
        }


def to_evidence(symbol: str, target: dict[str, Any] | None, s: dict[str, Any] | None) -> list[Evidence]:
    if not target or not s:
        return [Evidence(id="CHEM-1", category="chemistry", source="ChEMBL",
                         statement=f"ChEMBL has no single-protein human target record for {symbol}; "
                                   "no medicinal chemistry data available.")]
    tid = s["target_chembl_id"]
    url = f"https://www.ebi.ac.uk/chembl/target_report_card/{tid}/"
    ev = [Evidence(
        id="CHEM-1", category="chemistry", source="ChEMBL", url=url,
        statement=f"ChEMBL target {tid} ({target['pref_name']}): {s['n_measured']} quantitative activity "
                  f"measurements; {s['n_potent']} show potency of 100 nM or better (pChEMBL >= 7).",
        data={k: s[k] for k in ("n_measured", "n_potent")},
    )]
    if s["best"]:
        top = ", ".join(
            f"{a.get('molecule_pref_name') or a['molecule_chembl_id']} ({a['standard_type']}, pChEMBL {a['pchembl_value']})"
            for a in s["best"][:3]
        )
        ev.append(Evidence(id="CHEM-2", category="chemistry", source="ChEMBL", url=url,
                           statement=f"Most potent measured compounds: {top}. (pChEMBL 9 = 1 nM.)",
                           data={"best": s["best"]}))
    if s["mechanisms"]:
        actions = Counter(m["action_type"] for m in s["mechanisms"])
        max_phase = max((m.get("max_phase") or 0) for m in s["mechanisms"])
        ev.append(Evidence(
            id="CHEM-3", category="chemistry", source="ChEMBL", url=url,
            statement=f"{len(s['mechanisms'])} curated drug mechanisms act on {symbol} "
                      f"({', '.join(f'{n} {a.lower()}' for a, n in actions.most_common())}); "
                      f"highest development phase reached: {max_phase} (4 = approved).",
            data={"actions": dict(actions), "max_phase": max_phase},
        ))
    return ev
