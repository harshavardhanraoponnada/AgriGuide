"""Independent 6-module multilingual NLP pipeline for AgriGuide (English & Telugu).

Completely independent of Gemini API:
1. LanguageDetector (Telugu Unicode ratio + romanized Telugu + language hint)
2. TextPreprocessor (Unicode NFC normalization + Telugu concept canonicalization)
3. EntityExtractor (Bilingual dictionary & regex NER across 14 agricultural/scheme/livestock slots)
4. IntentClassifier (Multinomial Naive Bayes with Laplace smoothing + entity priors)
5. DomainClassifier (Weighted multi-label scorer: agriculture, schemes, livestock, mixed, out_of_domain)
6. QueryRouter (Reconciles domain, intent, entities, and target RAG pipelines)
"""

from __future__ import annotations

import math
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Literal

ResolvedLanguage = Literal["en", "te"]
AdvisoryDomain = Literal["agriculture", "schemes", "livestock", "mixed", "out_of_domain"]
RagPipelineDomain = Literal["agriculture", "schemes", "livestock"]

TELUGU_CHAR_RE = re.compile(r"[\u0C00-\u0C7F]")
LATIN_CHAR_RE = re.compile(r"[A-Za-z]")

ROMANIZED_TELUGU_MARKERS = {
    "vari", "panta", "pantalu", "eruvulu", "eruvu", "purugu", "tegulu", "nela",
    "rythu", "raithu", "bhoomi", "ekaram", "ekaralu", "pathakam", "pathakalu",
    "arhatha", "aavu", "gedhe", "pashuvu", "pashuvulu", "paalu", "meta",
    "teeka", "vyadhi", "podugu", "cheppandi", "ela", "emiti", "enti",
    "veskovali", "veyali", "kavali", "gurinchi", "patti", "verusenaga", "mokkajonna",
}

TELUGU_GLOSSARY: list[tuple[str, str]] = [
    ("వరి", "paddy rice"),
    ("వేరుశనగ", "groundnut peanut"),
    ("పత్తి", "cotton"),
    ("మొక్కజొన్న", "maize corn"),
    ("మిరప", "chilli"),
    ("పంట", "crop agriculture"),
    ("ఎరువులు", "fertilizer nutrients"),
    ("ఎరువు", "fertilizer nutrients"),
    ("యూరియా", "urea fertilizer"),
    ("డిఎపి", "dap fertilizer"),
    ("పొటాష్", "potash mop fertilizer"),
    ("జింక్", "zinc sulphate fertilizer"),
    ("జిప్సం", "gypsum fertilizer"),
    ("పురుగు", "pest insect"),
    ("కాండం తొలుచు", "stem borer pest"),
    ("దోమపోటు", "brown planthopper bph pest"),
    ("కత్తెర పురుగు", "fall armyworm pest"),
    ("గులాబీ రంగు పురుగు", "pink bollworm pest"),
    ("అగ్గితెగులు", "blast disease"),
    ("ఎండు తెగులు", "blight wilt disease"),
    ("ఆకుమచ్చ", "leaf spot tikka disease"),
    ("నల్లరేగడి", "black cotton soil"),
    ("ఎర్ర నేల", "red soil"),
    ("నీటిపారుదల", "irrigation water"),
    ("ఖరీఫ్", "kharif season"),
    ("రబీ", "rabi season"),
    ("ప్రభుత్వ పథకాలు", "government schemes"),
    ("పథకం", "scheme subsidy"),
    ("పథకాలు", "schemes subsidies"),
    ("రాయితీ", "subsidy scheme"),
    ("పిఎం-కిసాన్", "pm-kisan scheme"),
    ("పీఎం కిసాన్", "pm-kisan scheme"),
    ("ఫసల్ బీమా", "pmfby crop insurance scheme"),
    ("పంట బీమా", "crop insurance pmfby scheme"),
    ("అన్నదాత సుఖీభవ", "annadata sukhibhava scheme andhra pradesh"),
    ("అర్హత", "eligibility eligible"),
    ("దరఖాస్తు", "application apply scheme"),
    ("పత్రాలు", "documents required scheme"),
    ("పాల ఆవు", "dairy cow milk"),
    ("ఆవు", "cow dairy cattle"),
    ("గేదె", "buffalo dairy"),
    ("దూడ", "calf livestock"),
    ("మేక", "goat livestock"),
    ("పశువులు", "livestock cattle"),
    ("పశుపోషణ", "livestock animal husbandry"),
    ("మేత", "feed fodder ration"),
    ("పొదుగు వాపు", "mastitis udder swollen livestock disease"),
    ("గాలికుంటు", "fmd foot and mouth disease vaccination livestock"),
    ("టీకా", "vaccination vaccine livestock"),
    ("టీకాలు", "vaccinations vaccine livestock"),
    ("నట్టల మందు", "deworming livestock"),
    ("vari", "paddy rice"),
    ("panta", "crop agriculture"),
    ("eruvulu", "fertilizer nutrients"),
    ("pathakam", "government scheme"),
    ("arhatha", "eligibility eligible"),
    ("aavu", "cow dairy"),
    ("gedhe", "buffalo dairy"),
    ("pashuvulu", "livestock cattle"),
]

ENTITY_DICTIONARIES: dict[str, list[tuple[str, list[str]]]] = {
    "crop": [
        ("Paddy", ["paddy", "rice", "vari", "వరి"]),
        ("Groundnut", ["groundnut", "peanut", "verusenaga", "వేరుశనగ"]),
        ("Cotton", ["cotton", "bt cotton", "patti", "పత్తి"]),
        ("Maize", ["maize", "corn", "mokkajonna", "మొక్కజొన్న"]),
        ("Chilli", ["chilli", "chili", "mirapa", "మిరప"]),
        ("Sugarcane", ["sugarcane", "చెరకు"]),
        ("Redgram", ["redgram", "pigeonpea", "కంది"]),
        ("Blackgram", ["blackgram", "మినుము"]),
    ],
    "soil_type": [
        ("Black cotton soil", ["black cotton soil", "black soil", "నల్లరేగడి"]),
        ("Red soil", ["red soil", "ఎర్ర నేల"]),
        ("Sandy loam", ["sandy loam", "sandy soil", "ఇసుక నేల"]),
        ("Alluvial soil", ["alluvial", "ఒండ్రు నేల"]),
    ],
    "location": [
        ("Andhra Pradesh", ["andhra pradesh", "ఆంధ్రప్రదేశ్"]),
        ("Telangana", ["telangana", "తెలంగాణ"]),
        ("Rayalaseema", ["rayalaseema", "రాయలసీమ"]),
    ],
    "district": [
        ("Guntur", ["guntur", "గుంటూరు"]),
        ("Krishna", ["krishna district", "vijayawada", "కృష్ణా"]),
        ("West Godavari", ["west godavari", "పశ్చిమ గోదావరి"]),
        ("East Godavari", ["east godavari", "తూర్పు గోదావరి"]),
        ("Anantapur", ["anantapur", "అనంతపురం"]),
        ("Kurnool", ["kurnool", "కర్నూలు"]),
        ("Nellore", ["nellore", "నెల్లూరు"]),
        ("Prakasam", ["prakasam", "ప్రకాశం"]),
        ("Chittoor", ["chittoor", "చిత్తూరు"]),
    ],
    "season": [
        ("Kharif", ["kharif", "ఖరీఫ్"]),
        ("Rabi", ["rabi", "రబీ"]),
        ("Summer / Zaid", ["zaid", "summer", "వేసవి"]),
    ],
    "fertilizer": [
        ("Urea", ["urea", "యూరియా"]),
        ("DAP", ["dap", "డిఎపి"]),
        ("MOP (Potash)", ["mop", "potash", "పొటాష్"]),
        ("NPK Complex", ["npk"]),
        ("Zinc Sulphate", ["zinc sulphate", "zinc sulfate", "జింక్"]),
        ("Gypsum", ["gypsum", "జిప్సం"]),
    ],
    "pest": [
        ("Yellow Stem Borer", ["stem borer", "కాండం తొలుచు"]),
        ("Brown Planthopper (BPH)", ["brown planthopper", "bph", "దోమపోటు"]),
        ("Pink Bollworm", ["pink bollworm", "bollworm", "గులాబీ రంగు పురుగు"]),
        ("Fall Armyworm", ["fall armyworm", "armyworm", "కత్తెర పురుగు"]),
        ("Whitefly", ["whitefly", "తెల్లదోమ"]),
        ("Aphids", ["aphid", "aphids", "పేనుబంక"]),
    ],
    "disease": [
        ("Rice Blast", ["blast", "అగ్గితెగులు"]),
        ("Bacterial Leaf Blight (BLB)", ["bacterial leaf blight", "blb", "ఎండు తెగులు"]),
        ("Tikka Leaf Spot", ["tikka", "leaf spot", "టిక్కా", "ఆకుమచ్చ"]),
        ("Mastitis", ["mastitis", "పొదుగు వాపు"]),
        ("Foot and Mouth Disease (FMD)", ["fmd", "foot and mouth", "గాలికుంటు"]),
        ("Hemorrhagic Septicemia (HS)", ["hemorrhagic septicemia", "గొంతువాపు"]),
        ("Brucellosis", ["brucellosis"]),
        ("Lumpy Skin Disease (LSD)", ["lumpy skin", "lsd"]),
    ],
    "scheme_name": [
        ("PM-KISAN", ["pm-kisan", "pm kisan", "pmkisan", "పిఎం-కిసాన్", "పీఎం కిసాన్"]),
        ("PMFBY", ["pmfby", "fasal bima", "crop insurance", "ఫసల్ బీమా", "పంట బీమా"]),
        ("Agriculture Infrastructure Fund (AIF)", ["agriculture infrastructure fund", "agri infra fund", "aif"]),
        ("Annadata Sukhibhava", ["annadata sukhibhava", "అన్నదాత సుఖీభవ"]),
        ("Kisan Credit Card (KCC)", ["kisan credit card", "kcc", "కిసాన్ క్రెడిట్ కార్డ్"]),
        ("National Livestock Mission (NLM)", ["national livestock mission", "nlm"]),
    ],
    "animal_type": [
        ("Dairy Cow", ["dairy cow", "lactating cow", "cow", "cows", "cattle", "aavu", "పాల ఆవు", "ఆవు"]),
        ("Buffalo", ["buffalo", "buffaloes", "murrah", "gedhe", "గేదె"]),
        ("Calf", ["calf", "calves", "దూడ"]),
        ("Goat", ["goat", "goats", "మేక"]),
        ("Sheep", ["sheep", "గొర్రె"]),
        ("Poultry", ["poultry", "chicken", "కోళ్ళు"]),
    ],
    "symptoms": [
        ("Fever", ["fever", "జ్వరం"]),
        ("Swollen udder", ["swollen udder", "udder swelling", "పొదుగు వాపు"]),
        ("Clots or blood in milk", ["clots in milk", "flakes in milk", "పాలలో గడ్డలు"]),
        ("Loss of appetite", ["not eating", "loss of appetite", "మేత తినకపోవడం"]),
        ("Drop in milk yield", ["drop in milk", "low milk", "పాల దిగుబడి తగ్గడం"]),
        ("Yellowing leaves", ["yellowing", "yellow leaves", "ఆకులు పసుపు"]),
    ],
}

DOMAIN_WEIGHTS: dict[RagPipelineDomain, dict[str, float]] = {
    "agriculture": {
        "crop": 2.2, "crops": 2.2, "paddy": 3.0, "rice": 2.8, "groundnut": 3.0,
        "cotton": 2.8, "maize": 2.8, "fertilizer": 3.0, "urea": 3.0, "dap": 3.0,
        "potash": 2.8, "npk": 2.8, "zinc": 2.4, "gypsum": 2.6, "soil": 2.5,
        "kharif": 2.6, "rabi": 2.6, "sowing": 2.6, "irrigation": 2.8, "pest": 3.0,
        "borer": 3.0, "bph": 3.0, "bollworm": 3.0, "armyworm": 3.0, "blast": 2.8,
        "blight": 2.8, "tikka": 3.0, "ipm": 2.8, "cultivation": 2.4, "agriculture": 2.4,
    },
    "schemes": {
        "scheme": 3.2, "schemes": 3.2, "government": 2.4, "subsidy": 3.0,
        "eligibility": 3.4, "eligible": 3.4, "pm-kisan": 3.8, "pmkisan": 3.8,
        "pmfby": 3.8, "insurance": 2.8, "aif": 3.4, "subvention": 3.0,
        "annadata": 3.6, "sukhibhava": 3.6, "kcc": 3.2, "loan": 2.4,
        "installment": 2.8, "documents": 2.2, "apply": 2.2, "portal": 2.2,
        "tax": 2.2, "excluded": 2.4, "assistance": 2.2, "nlm": 3.2,
    },
    "livestock": {
        "livestock": 3.2, "cow": 3.2, "cows": 3.2, "cattle": 3.2, "dairy": 3.2,
        "buffalo": 3.4, "calf": 3.2, "goat": 3.0, "sheep": 3.0, "poultry": 3.0,
        "milk": 2.8, "lactating": 3.2, "udder": 3.4, "mastitis": 3.6, "fmd": 3.6,
        "vaccination": 3.2, "vaccine": 3.2, "deworming": 3.4, "fodder": 3.2,
        "ration": 3.0, "feed": 2.6, "colostrum": 3.4, "veterinary": 3.2, "nddb": 3.2,
    },
}

LIVESTOCK_DISEASES = {
    "Mastitis", "Foot and Mouth Disease (FMD)", "Hemorrhagic Septicemia (HS)",
    "Brucellosis", "Lumpy Skin Disease (LSD)",
}
CROP_DISEASES = {"Rice Blast", "Bacterial Leaf Blight (BLB)", "Tikka Leaf Spot"}

INTENT_CORPUS: dict[str, list[str]] = {
    "crop_advisory": ["best paddy variety kharif sowing spacing cultivation harvest yield"],
    "fertilizer_soil_management": ["fertilizer urea dap potash npk zinc gypsum soil manure dosage"],
    "pest_disease_management": ["pest control bph stem borer armyworm bollworm blast blight tikka ipm"],
    "irrigation_weather": ["irrigation awd drip water schedule drought monsoon drainage"],
    "scheme_information": ["pm-kisan pmfby aif annadata sukhibhava scheme benefits documents portal apply"],
    "scheme_eligibility": ["eligible eligibility check income tax landholder exclusion qualify"],
    "livestock_nutrition_management": ["dairy cow buffalo feed ration fodder mineral mixture summer calf milk"],
    "livestock_health_vaccination": ["vaccination fmd mastitis swollen udder clots fever deworming veterinary"],
    "out_of_domain": ["cricket movie coding javascript bitcoin stock market pizza election"],
}


@dataclass
class NlpPipelineOutput:
    original_text: str
    normalized_text: str
    detected_language: ResolvedLanguage
    language_confidence: float
    intent: str
    intent_confidence: float
    domain: AdvisoryDomain
    domain_confidence: float
    target_pipelines: list[RagPipelineDomain] = field(default_factory=list)
    entities: dict[str, list[str]] = field(default_factory=dict)
    domain_scores: dict[str, float] = field(default_factory=dict)


def detect_language(raw_text: str, language_hint: str | None = None) -> tuple[ResolvedLanguage, float]:
    if language_hint in ("en", "te"):
        return language_hint, 0.99  # type: ignore[return-value]
    te_count = len(TELUGU_CHAR_RE.findall(raw_text))
    lat_count = len(LATIN_CHAR_RE.findall(raw_text))
    total = te_count + lat_count
    te_ratio = te_count / total if total else 0.0
    if te_count >= 2 and te_ratio >= 0.18:
        return "te", round(min(0.99, 0.72 + te_ratio * 0.27), 3)
    tokens = [t for t in re.split(r"[^a-z]+", raw_text.lower()) if t]
    hits = sum(1 for t in tokens if t in ROMANIZED_TELUGU_MARKERS)
    if hits >= 2 and tokens and hits / len(tokens) >= 0.25:
        return "te", round(min(0.92, 0.65 + (hits / len(tokens)) * 0.35), 3)
    return "en", round(min(0.98, 0.78 + ((lat_count / total) if total else 0.0) * 0.2), 3)


def preprocess_query(raw_text: str) -> tuple[str, str, list[str]]:
    normalized = unicodedata.normalize("NFC", raw_text)
    normalized = re.sub(r"[\u200B-\u200D\uFEFF]", "", normalized)
    normalized = re.sub(r"\s+", " ", normalized).strip()
    lower = normalized.lower()
    concepts: list[str] = []
    for src, canonical in TELUGU_GLOSSARY:
        if re.fullmatch(r"[a-z]+", src):
            if re.search(rf"\b{re.escape(src)}\b", lower):
                concepts.append(canonical)
        elif src in normalized:
            concepts.append(canonical)
    canonical_text = f"{lower} {' '.join(concepts)}".strip()
    tokens = [t.strip("-") for t in re.findall(r"[a-z0-9-]+", canonical_text) if len(t.strip("-")) > 1]
    return normalized, canonical_text, tokens


def extract_entities(normalized_text: str) -> dict[str, list[str]]:
    lower = normalized_text.lower()
    found: dict[str, list[str]] = {}
    for slot, entries in ENTITY_DICTIONARIES.items():
        matches: list[str] = []
        for canonical, patterns in entries:
            for pat in patterns:
                if re.fullmatch(r"[a-z0-9\s\-/]+", pat, flags=re.IGNORECASE):
                    if re.search(rf"(?<![a-z0-9]){re.escape(pat.lower())}(?![a-z0-9])", lower):
                        matches.append(canonical)
                        break
                elif pat in normalized_text:
                    matches.append(canonical)
                    break
        if matches:
            found[slot] = matches

    land_areas = re.findall(
        r"\d+(?:\.\d+)?\s*(?:acres?|acre|hectares?|hectare|ha|cents?|ఎకరాలు|ఎకరం|హెక్టార్లు)",
        normalized_text,
        flags=re.IGNORECASE,
    )
    if land_areas:
        found["land_area"] = list(dict.fromkeys(m.strip() for m in land_areas))

    return found


def classify_intent(tokens: list[str], canonical_text: str, entities: dict[str, list[str]]) -> tuple[str, float]:
    if not tokens:
        return "out_of_domain", 0.55
    vocab = set()
    counts: dict[str, dict[str, int]] = {}
    totals: dict[str, int] = {}
    for cls, docs in INTENT_CORPUS.items():
        c_map: dict[str, int] = {}
        tot = 0
        for doc in docs:
            for w in doc.split():
                vocab.add(w)
                c_map[w] = c_map.get(w, 0) + 1
                tot += 1
        counts[cls] = c_map
        totals[cls] = tot

    log_scores: dict[str, float] = {}
    for cls in INTENT_CORPUS:
        score = 0.0
        denom = totals[cls] + len(vocab)
        for tok in tokens:
            score += math.log((counts[cls].get(tok, 0) + 1.0) / denom)
        if cls == "scheme_eligibility" and re.search(r"\b(eligib|qualif|income tax|excluded)\b", canonical_text):
            score += 2.2
        if cls == "scheme_information" and entities.get("scheme_name"):
            score += 1.4
        if cls == "fertilizer_soil_management" and entities.get("fertilizer"):
            score += 1.8
        if cls == "pest_disease_management" and entities.get("pest"):
            score += 1.8
        log_scores[cls] = score

    max_s = max(log_scores.values())
    exps = {k: math.exp(v - max_s) for k, v in log_scores.items()}
    total_exp = sum(exps.values())
    best_cls = max(exps, key=exps.get)  # type: ignore[arg-type]
    return best_cls, round(exps[best_cls] / total_exp, 3)


def analyze_query(raw_text: str, language_hint: str | None = None) -> NlpPipelineOutput:
    lang, lang_conf = detect_language(raw_text, language_hint)
    normalized, canonical_text, tokens = preprocess_query(raw_text)
    entities = extract_entities(normalized)
    intent, intent_conf = classify_intent(tokens, canonical_text, entities)

    scores: dict[RagPipelineDomain, float] = {"agriculture": 0.0, "schemes": 0.0, "livestock": 0.0}
    seen: dict[RagPipelineDomain, set[str]] = {"agriculture": set(), "schemes": set(), "livestock": set()}
    for tok in tokens:
        for dom in ("agriculture", "schemes", "livestock"):
            w = DOMAIN_WEIGHTS[dom].get(tok)  # type: ignore[index]
            if w:
                mult = 0.35 if tok in seen[dom] else 1.0  # type: ignore[index]
                scores[dom] += w * mult  # type: ignore[index]
                seen[dom].add(tok)  # type: ignore[index]

    if entities.get("crop"):
        scores["agriculture"] += 3.0
    if entities.get("fertilizer"):
        scores["agriculture"] += 3.0
    if entities.get("pest"):
        scores["agriculture"] += 3.2
    if any(d in CROP_DISEASES for d in entities.get("disease", [])):
        scores["agriculture"] += 3.2
    if entities.get("scheme_name"):
        scores["schemes"] += 4.2
    if entities.get("animal_type"):
        scores["livestock"] += 3.6
    if any(d in LIVESTOCK_DISEASES for d in entities.get("disease", [])):
        scores["livestock"] += 3.6

    ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    top_dom, top_score = ranked[0]
    if top_score < 2.6:
        domain: AdvisoryDomain = "out_of_domain"
        target_pipelines: list[RagPipelineDomain] = []
        dom_conf = round(max(0.65, 1.0 - top_score / 5.0), 3)
        intent = "out_of_domain"
    else:
        active = [top_dom]
        for dom, sc in ranked[1:]:
            if sc >= 3.2 and sc >= top_score * 0.32:
                active.append(dom)
        target_pipelines = [d for d in ("agriculture", "schemes", "livestock") if d in active]  # type: ignore[misc]
        if len(target_pipelines) >= 2:
            domain = "mixed"
            dom_conf = 0.85
            if intent != "scheme_eligibility":
                intent = "mixed_advisory"
        else:
            domain = top_dom
            dom_conf = round(min(0.98, 0.72 + (top_score / 14.0) * 0.2), 3)

    return NlpPipelineOutput(
        original_text=raw_text,
        normalized_text=normalized,
        detected_language=lang,
        language_confidence=lang_conf,
        intent=intent,
        intent_confidence=intent_conf,
        domain=domain,
        domain_confidence=dom_conf,
        target_pipelines=target_pipelines,
        entities=entities,
        domain_scores={k: round(v, 2) for k, v in scores.items()},
    )
