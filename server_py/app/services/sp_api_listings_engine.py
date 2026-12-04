"""
Deterministic SP-API Listing Engine (Zero AI).

Handles:
1. Parsing Amazon Product Type Definitions JSON Schemas (en_IN, ENFORCED) into simple Indian-seller fields.
2. Deterministic Search Keyword optimization (UTF-8 byte budget, title/brand dedupe, promo word filter).
3. Converting clean form inputs into Amazon India SP-API attributes & JSON_LISTINGS_FEED messages.
4. Translating Amazon SP-API issue codes & attribute names into plain Indian-seller English (no raw errors).
5. Summarizing Product Fees v0 & Product Pricing v0 responses cleanly.
"""

import json
import re
from typing import Any, Dict, List, Optional, Tuple

MARKETPLACE_ID_IN = "A21TJRUUN4KGV"
LANGUAGE_TAG_IN = "en_IN"

# Promotional or prohibited terms Amazon India flags in backend search terms / titles
_PROHIBITED_KEYWORD_TERMS = {
    "best",
    "cheapest",
    "cheap",
    "free",
    "shipping",
    "discount",
    "offer",
    "sale",
    "deal",
    "guarantee",
    "guaranteed",
    "authentic",
    "original",
    "amazon",
    "flipkart",
    "bestseller",
    "top",
    "rated",
    "new",
    "amazing",
    "awesome",
}

# Friendly Indian-seller labels for common Amazon India attributes (zero developer jargon)
_FRIENDLY_FIELD_LABELS: Dict[str, str] = {
    "item_name": "Product Name / Title",
    "brand": "Brand Name (type 'Generic' if unbranded)",
    "manufacturer": "Manufacturer / Factory Name",
    "manufacturer_contact_information": "Manufacturer Address & Contact",
    "packer_contact_information": "Packer Name & Full Address (as on box)",
    "importer_contact_information": "Importer Name & Address (only if imported)",
    "country_of_origin": "Country Where Product Is Made",
    "maximum_retail_price": "MRP (Printed on Box in ₹)",
    "list_price": "MRP (₹)",
    "purchasable_offer": "Your Selling Price (₹)",
    "fulfillment_availability": "Delivery Method & Stock Quantity",
    "bullet_point": "Key Product Highlights (Bullet Points)",
    "product_description": "Product Description",
    "generic_keyword": "Hidden Search Words (words buyers type)",
    "externally_assigned_product_identifier": "Product Barcode (printed on box)",
    "supplier_declared_dg_hz_regulation": "Battery / Safety Declaration",
    "batteries_required": "Are Batteries Needed?",
    "batteries_included": "Are Batteries Inside the Box?",
    "color": "Color",
    "size": "Size",
    "material": "Material",
    "item_type_name": "Product Type / Style",
    "part_number": "Part / Model Number",
    "model_number": "Model Number",
    "model_name": "Model Name",
    "product_tax_code": "GST Tax Rate / Category",
    "main_product_image_locator": "Main Product Photo",
    "number_of_items": "How Many Pieces in 1 Pack",
    "unit_count": "Net Weight / Quantity on Pack",
    "variation_theme": "Option Type (Size / Color / Flavor / Pack)",
    "parent_child": "Main Product or Option",
    "child_parent_sku_relationship": "Link Between Options",
    "condition_type": "Product Condition",
    "hsn_code": "HSN Code (GST Code)",
}

# Core groups we extract deterministically from Amazon's schema for clean 4-step UI
_PRIORITY_IDENTITY_FIELDS = [
    "brand",
    "externally_assigned_product_identifier",
    "manufacturer",
    "manufacturer_contact_information",
    "packer_contact_information",
    "importer_contact_information",
    "country_of_origin",
    "model_number",
    "part_number",
    "supplier_declared_dg_hz_regulation",
    "batteries_required",
    "batteries_included",
    "number_of_items",
    "unit_count",
]

_PRIORITY_CATALOG_FIELDS = [
    "item_name",
    "bullet_point",
    "product_description",
    "generic_keyword",
    "color",
    "size",
    "material",
    "item_type_name",
    "variation_theme",
]

_PRIORITY_OFFER_FIELDS = [
    "condition_type",
    "purchasable_offer",
    "maximum_retail_price",
    "list_price",
    "fulfillment_availability",
    "product_tax_code",
]


def _friendly_label(attr_name: str, schema_prop: Dict[str, Any]) -> str:
    if attr_name in _FRIENDLY_FIELD_LABELS:
        return _FRIENDLY_FIELD_LABELS[attr_name]
    title = schema_prop.get("title")
    if isinstance(title, str) and title.strip():
        return title.strip()
    return attr_name.replace("_", " ").strip().title()


def _extract_enum_options(prop: Dict[str, Any]) -> List[Dict[str, str]]:
    """Extract allowed dropdown choices from Amazon's Draft 2019-09 JSON Schema."""
    candidates: List[Dict[str, Any]] = [prop]
    items = prop.get("items")
    if isinstance(items, dict):
        candidates.append(items)
        value_prop = (items.get("properties") or {}).get("value")
        if isinstance(value_prop, dict):
            candidates.append(value_prop)

    for c in candidates:
        enums = c.get("enum")
        if isinstance(enums, list) and enums:
            enum_names = c.get("enumNames") or []
            out: List[Dict[str, str]] = []
            for idx, val in enumerate(enums[:200]):
                label = str(enum_names[idx]) if idx < len(enum_names) else str(val)
                out.append({"value": str(val), "label": label})
            return out
    return []


_VARIATION_AXIS_ALIASES: Dict[str, Tuple[str, str, str]] = {
    "COLOR": ("color", "Color", "text"),
    "COLOR_NAME": ("color", "Color", "text"),
    "COLOUR": ("color", "Color", "text"),
    "SIZE": ("size", "Size", "text"),
    "SIZE_NAME": ("size", "Size", "text"),
    "FLAVOR": ("flavor", "Flavor", "text"),
    "FLAVOR_NAME": ("flavor", "Flavor", "text"),
    "FLAVOUR": ("flavor", "Flavor", "text"),
    "SCENT": ("scent", "Scent / Fragrance", "text"),
    "SCENT_NAME": ("scent", "Scent / Fragrance", "text"),
    "STYLE": ("style", "Style", "text"),
    "STYLE_NAME": ("style", "Style", "text"),
    "PATTERN": ("pattern", "Pattern", "text"),
    "PATTERN_NAME": ("pattern", "Pattern", "text"),
    "MATERIAL": ("material", "Material", "text"),
    "MATERIAL_NAME": ("material", "Material", "text"),
    "MATERIAL_TYPE": ("material", "Material", "text"),
    "ITEM_PACKAGE_QUANTITY": ("number_of_items", "Pack Size (Items)", "int"),
    "NUMBER_OF_ITEMS": ("number_of_items", "Pack Size (Items)", "int"),
    "PACKAGE_QUANTITY": ("number_of_items", "Pack Size (Items)", "int"),
    "DESIGN": ("design", "Design", "text"),
    "DESIGN_NAME": ("design", "Design", "text"),
    "EDITION": ("edition", "Edition", "text"),
    "ITEM_FORM": ("item_form", "Item Form", "text"),
    "CONFIGURATION": ("configuration", "Configuration", "text"),
    "FINISH": ("finish_type", "Finish", "text"),
    "FINISH_TYPE": ("finish_type", "Finish", "text"),
    "MODEL": ("model_name", "Model", "text"),
    "MODEL_NAME": ("model_name", "Model", "text"),
    "CAPACITY": ("capacity", "Capacity", "text"),
    "WATTAGE": ("wattage", "Wattage", "text"),
    "VOLTAGE": ("voltage", "Voltage", "text"),
    "CUSTOMER_PACKAGE_TYPE": ("customer_package_type", "Package Type", "text"),
}


def parse_variation_theme_axes(theme_value: str, props: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    """Convert any Amazon SP-API variation_theme token (e.g. FLAVOR/SIZE, SCENT, COLOR/PATTERN) into UI axes."""
    normalized = re.sub(r"_AND_", "/", (theme_value or "").strip().upper())
    parts = [p.strip() for p in normalized.split("/") if p.strip()]
    axes: List[Dict[str, Any]] = []
    seen_attrs = set()

    for raw_part in parts:
        if raw_part in _VARIATION_AXIS_ALIASES:
            attr, label, val_type = _VARIATION_AXIS_ALIASES[raw_part]
        else:
            cand = raw_part.lower()
            if props and cand not in props and cand.endswith("_name"):
                cand_short = cand[:-5]
                if cand_short in props:
                    cand = cand_short
            attr = cand
            label = raw_part.replace("_NAME", "").replace("_", " ").title()
            val_type = "text"

        if attr in seen_attrs:
            continue
        seen_attrs.add(attr)

        axis_obj: Dict[str, Any] = {"attr": attr, "label": label, "value_type": val_type}
        if props and attr in props:
            opts = _extract_enum_options(props[attr])
            if opts:
                axis_obj["options"] = opts
        axes.append(axis_obj)

    return axes


def parse_ptd_schema_to_wizard_fields(
    schema_meta: Dict[str, Any],
    requirements: str = "LISTING",
) -> Dict[str, Any]:
    """
    Convert Amazon Product Type Definitions JSON Schema into clean grouped wizard fields
    with required flags, max lengths, and dropdown options.
    """
    resolved = schema_meta.get("_resolved_schema") or {}
    props = resolved.get("properties") or {}
    required_set = set(resolved.get("required") or [])
    prop_groups = schema_meta.get("propertyGroups") or {}

    def _build_field(attr_name: str, group_hint: str) -> Optional[Dict[str, Any]]:
        if attr_name not in props and attr_name not in required_set:
            return None
        prop = props.get(attr_name) or {}
        options = _extract_enum_options(prop)

        items = prop.get("items") or {}
        item_props = (items.get("properties") or {}) if isinstance(items, dict) else {}
        val_prop = item_props.get("value") or (prop if "type" in prop else {})
        unit_prop = item_props.get("unit") or {}
        unit_options = _extract_enum_options(unit_prop) if isinstance(unit_prop, dict) else []
        has_language_tag = "language_tag" in item_props

        max_len = prop.get("maxLength")
        if not max_len and isinstance(val_prop, dict):
            max_len = val_prop.get("maxLength") or (items.get("maxLength") if isinstance(items, dict) else None)

        val_type = str(val_prop.get("type") or "").lower() if isinstance(val_prop, dict) else ""
        if options:
            input_type = "select"
        elif unit_options or ("unit" in item_props):
            input_type = "unit_number"
        elif val_type == "boolean":
            input_type = "boolean"
        elif val_type == "integer":
            input_type = "integer"
        elif val_type == "number":
            input_type = "number"
        else:
            input_type = "text"

        return {
            "name": attr_name,
            "label": _friendly_label(attr_name, prop),
            "description": prop.get("description") or "",
            "required": attr_name in required_set,
            "group": group_hint,
            "input_type": input_type,
            "options": options,
            "unit_options": unit_options,
            "has_language_tag": has_language_tag,
            "max_length": max_len,
            "min_items": prop.get("minItems"),
            "max_items": prop.get("maxItems"),
        }

    identity_fields: List[Dict[str, Any]] = []
    catalog_fields: List[Dict[str, Any]] = []
    offer_fields: List[Dict[str, Any]] = []
    seen = set()

    for attr in _PRIORITY_IDENTITY_FIELDS:
        f = _build_field(attr, "identity")
        if f:
            identity_fields.append(f)
            seen.add(attr)

    for attr in _PRIORITY_CATALOG_FIELDS:
        f = _build_field(attr, "catalog")
        if f:
            catalog_fields.append(f)
            seen.add(attr)

    for attr in _PRIORITY_OFFER_FIELDS:
        f = _build_field(attr, "offer")
        if f:
            offer_fields.append(f)
            seen.add(attr)

    # Also include any other category-specific REQUIRED attributes from Amazon's schema
    # so the seller never misses an enforced attribute (e.g. BIS / FSSAI / fabric / shoe size).
    skip_internal = {
        "merchant_suggested_asin",
        "child_parent_sku_relationship",
        "parent_child",
        "other_product_image_locator_1",
        "other_product_image_locator_2",
        "other_product_image_locator_3",
        "other_product_image_locator_4",
        "other_product_image_locator_5",
        "other_product_image_locator_6",
        "other_product_image_locator_7",
        "other_product_image_locator_8",
        "main_product_image_locator",
    }
    for req_attr in sorted(required_set):
        if req_attr in seen or req_attr in skip_internal:
            continue
        f = _build_field(req_attr, "identity")
        if f:
            identity_fields.append(f)
            seen.add(req_attr)

    variation_themes = []
    vt_prop = props.get("variation_theme") or {}
    for opt in _extract_enum_options(vt_prop):
        variation_themes.append({
            "value": opt["value"],
            "label": opt["label"],
            "axes": parse_variation_theme_axes(opt["value"], props=props),
        })

    return {
        "product_type": schema_meta.get("productType"),
        "display_name": schema_meta.get("displayName") or schema_meta.get("productType"),
        "requirements": requirements,
        "schema_version": ((schema_meta.get("schema") or {}).get("checksum")) or "live",
        "variation_themes": variation_themes,
        "groups": {
            "identity": identity_fields,
            "catalog": catalog_fields,
            "offer": offer_fields,
        },
        "property_group_names": list(prop_groups.keys()) if isinstance(prop_groups, dict) else [],
    }


def optimize_search_keywords(
    *,
    title: str = "",
    brand: str = "",
    bullets: Optional[List[str]] = None,
    raw_keywords: str = "",
    max_bytes: int = 250,
) -> Dict[str, Any]:
    """
    Pure deterministic UTF-8 byte-limit optimizer for Amazon backend search terms (generic_keyword).
    Strips punctuation, words already in Title/Brand, and prohibited promo terms.
    """
    existing_words = set(re.findall(r"[a-z0-9]+", f"{title} {brand}".lower()))
    raw_tokens = re.findall(r"[a-zA-Z0-9\u0900-\u097F]+", raw_keywords or "")

    kept: List[str] = []
    removed_duplicates: List[str] = []
    removed_prohibited: List[str] = []
    seen_tokens = set()

    for tok in raw_tokens:
        low = tok.lower()
        if low in _PROHIBITED_KEYWORD_TERMS:
            removed_prohibited.append(tok)
            continue
        if low in existing_words or low in seen_tokens:
            removed_duplicates.append(tok)
            continue
        candidate = (" ".join(kept + [tok])).encode("utf-8")
        if len(candidate) > max_bytes:
            break
        kept.append(tok)
        seen_tokens.add(low)

    final_text = " ".join(kept)
    used_bytes = len(final_text.encode("utf-8"))
    return {
        "optimized_keywords": final_text,
        "used_bytes": used_bytes,
        "max_bytes": max_bytes,
        "remaining_bytes": max(0, max_bytes - used_bytes),
        "removed_duplicates": removed_duplicates,
        "removed_prohibited": removed_prohibited,
    }


def _lang_entry(value: str) -> List[Dict[str, str]]:
    return [{"value": value, "language_tag": LANGUAGE_TAG_IN, "marketplace_id": MARKETPLACE_ID_IN}]


def _money_entry(amount: float) -> List[Dict[str, Any]]:
    return [{"currency": "INR", "value": round(float(amount), 2), "marketplace_id": MARKETPLACE_ID_IN}]


def _format_extra_attribute_entry(v: Any) -> Optional[List[Dict[str, Any]]]:
    """Format extra category attributes (text, boolean, int, float, or value+unit) for Amazon SP-API."""
    if isinstance(v, list):
        return v
    if isinstance(v, bool):
        return [{"value": v, "marketplace_id": MARKETPLACE_ID_IN}]
    if isinstance(v, (int, float)):
        return [{"value": v, "marketplace_id": MARKETPLACE_ID_IN}]
    if isinstance(v, dict):
        raw_val = v.get("value")
        if raw_val in (None, ""):
            return None
        unit_val = v.get("unit")
        if unit_val:
            try:
                num_val: Any = int(raw_val) if str(raw_val).strip().isdigit() else float(raw_val)
            except (TypeError, ValueError):
                num_val = str(raw_val).strip()
            return [{"value": num_val, "unit": str(unit_val).strip(), "marketplace_id": MARKETPLACE_ID_IN}]

        val_type = str(v.get("value_type") or "").lower()
        if val_type == "boolean" or isinstance(raw_val, bool):
            b_val = raw_val if isinstance(raw_val, bool) else str(raw_val).strip().lower() in ("true", "1", "yes")
            return [{"value": b_val, "marketplace_id": MARKETPLACE_ID_IN}]
        if val_type == "integer":
            try:
                return [{"value": int(float(raw_val)), "marketplace_id": MARKETPLACE_ID_IN}]
            except (TypeError, ValueError):
                return None
        if val_type == "number":
            try:
                return [{"value": float(raw_val), "marketplace_id": MARKETPLACE_ID_IN}]
            except (TypeError, ValueError):
                return None
        if v.get("has_language_tag"):
            return _lang_entry(str(raw_val).strip())
        return [{"value": str(raw_val).strip(), "marketplace_id": MARKETPLACE_ID_IN}]

    text_val = str(v).strip()
    if not text_val:
        return None
    if text_val.lower() in ("__bool_true__", "__bool_false__"):
        return [{"value": text_val.lower() == "__bool_true__", "marketplace_id": MARKETPLACE_ID_IN}]
    return _lang_entry(text_val)


def build_amazon_attributes_payload(
    *,
    form_data: Dict[str, Any],
    media_urls: Optional[List[str]] = None,
    listing_mode: str = "NEW_PRODUCT",
    asin: Optional[str] = None,
    parent_sku: Optional[str] = None,
) -> Tuple[Dict[str, Any], str]:
    """
    Convert simplified UI form fields into official Amazon India SP-API attributes + requirements string.
    """
    attrs: Dict[str, Any] = {}
    requirements = "LISTING_OFFER_ONLY" if listing_mode == "OFFER_ONLY" else "LISTING"

    if listing_mode == "OFFER_ONLY" and asin:
        attrs["merchant_suggested_asin"] = [{"value": asin.strip().upper(), "marketplace_id": MARKETPLACE_ID_IN}]

    condition = form_data.get("condition_type") or "new_new"
    attrs["condition_type"] = [{"value": condition, "marketplace_id": MARKETPLACE_ID_IN}]

    # Pricing & Offer
    price = form_data.get("price")
    if price is not None and float(price) > 0:
        offer_obj: Dict[str, Any] = {
            "marketplace_id": MARKETPLACE_ID_IN,
            "currency": "INR",
            "our_price": [{"schedule": [{"value_with_tax": round(float(price), 2)}]}],
        }
        sale_price = form_data.get("sale_price")
        sale_start = form_data.get("sale_start_at")
        sale_end = form_data.get("sale_end_at")
        if sale_price and float(sale_price) > 0 and sale_start and sale_end:
            offer_obj["discounted_price"] = [{
                "schedule": [{
                    "value_with_tax": round(float(sale_price), 2),
                    "start_at": sale_start,
                    "end_at": sale_end,
                }]
            }]
        attrs["purchasable_offer"] = [offer_obj]

    mrp = form_data.get("mrp")
    if mrp is not None and float(mrp) > 0:
        attrs["maximum_retail_price"] = _money_entry(float(mrp))
        attrs["list_price"] = _money_entry(float(mrp))

    # Fulfillment (FBA vs Self-Ship MFN)
    fulfillment = str(form_data.get("fulfillment_channel") or "MFN").upper()
    if fulfillment == "FBA":
        attrs["fulfillment_availability"] = [{"fulfillment_channel_code": "AMAZON_IN"}]
    else:
        qty = int(form_data.get("quantity") or 0)
        fa: Dict[str, Any] = {
            "fulfillment_channel_code": "DEFAULT",
            "quantity": qty,
        }
        if form_data.get("handling_time"):
            fa["lead_time_to_ship_max_days"] = int(form_data["handling_time"])
        attrs["fulfillment_availability"] = [fa]

    if form_data.get("product_tax_code"):
        attrs["product_tax_code"] = [{"value": str(form_data["product_tax_code"]).strip(), "marketplace_id": MARKETPLACE_ID_IN}]
    if form_data.get("hsn_code") and str(form_data["hsn_code"]).strip():
        attrs["hsn_code"] = [{"value": str(form_data["hsn_code"]).strip(), "marketplace_id": MARKETPLACE_ID_IN}]

    if listing_mode == "OFFER_ONLY":
        return attrs, requirements

    # Full Catalog Attributes (New Product / Variation)
    simple_lang_fields = [
        "item_name",
        "brand",
        "manufacturer",
        "manufacturer_contact_information",
        "packer_contact_information",
        "importer_contact_information",
        "product_description",
        "generic_keyword",
        "color",
        "size",
        "material",
        "item_type_name",
        "model_number",
        "model_name",
        "part_number",
    ]
    for key in simple_lang_fields:
        val = form_data.get(key)
        if isinstance(val, str) and val.strip():
            attrs[key] = _lang_entry(val.strip())

    bullets = form_data.get("bullet_point")
    if isinstance(bullets, list):
        clean_bullets = [b.strip() for b in bullets if isinstance(b, str) and b.strip()]
        if clean_bullets:
            attrs["bullet_point"] = [
                {"value": b, "language_tag": LANGUAGE_TAG_IN, "marketplace_id": MARKETPLACE_ID_IN}
                for b in clean_bullets[:5]
            ]

    if form_data.get("country_of_origin"):
        attrs["country_of_origin"] = [{"value": str(form_data["country_of_origin"]).strip(), "marketplace_id": MARKETPLACE_ID_IN}]

    ext_id = form_data.get("external_id")
    ext_type = (form_data.get("external_id_type") or "ean").lower()
    if isinstance(ext_id, str) and ext_id.strip():
        attrs["externally_assigned_product_identifier"] = [{
            "type": ext_type,
            "value": ext_id.strip(),
            "marketplace_id": MARKETPLACE_ID_IN,
        }]

    if form_data.get("supplier_declared_dg_hz_regulation"):
        attrs["supplier_declared_dg_hz_regulation"] = [{
            "value": str(form_data["supplier_declared_dg_hz_regulation"]),
            "marketplace_id": MARKETPLACE_ID_IN,
        }]
    if form_data.get("batteries_required") is not None:
        attrs["batteries_required"] = [{"value": bool(form_data["batteries_required"]), "marketplace_id": MARKETPLACE_ID_IN}]
    if form_data.get("batteries_included") is not None:
        attrs["batteries_included"] = [{"value": bool(form_data["batteries_included"]), "marketplace_id": MARKETPLACE_ID_IN}]

    if form_data.get("number_of_items"):
        attrs["number_of_items"] = [{"value": int(form_data["number_of_items"]), "marketplace_id": MARKETPLACE_ID_IN}]
    if form_data.get("unit_count"):
        attrs["unit_count"] = [{"value": float(form_data["unit_count"]), "marketplace_id": MARKETPLACE_ID_IN}]

    # Images
    urls = [u.strip() for u in (media_urls or []) if isinstance(u, str) and u.strip().startswith("https://")]
    if urls:
        attrs["main_product_image_locator"] = [{"media_location": urls[0], "marketplace_id": MARKETPLACE_ID_IN}]
        for idx, extra_url in enumerate(urls[1:9], start=1):
            attrs[f"other_product_image_locator_{idx}"] = [{"media_location": extra_url, "marketplace_id": MARKETPLACE_ID_IN}]

    # Variation Relationships
    if form_data.get("variation_theme"):
        attrs["variation_theme"] = [{"name": str(form_data["variation_theme"]), "marketplace_id": MARKETPLACE_ID_IN}]

    if listing_mode == "VARIATION_PARENT":
        attrs["parent_child"] = [{"value": "parent", "marketplace_id": MARKETPLACE_ID_IN}]
        attrs.pop("purchasable_offer", None)
        attrs.pop("fulfillment_availability", None)
    elif listing_mode == "VARIATION_CHILD" and parent_sku:
        attrs["parent_child"] = [{"value": "child", "marketplace_id": MARKETPLACE_ID_IN}]
        attrs["child_parent_sku_relationship"] = [{
            "child_relationship_type": "variation",
            "parent_sku": parent_sku.strip(),
            "marketplace_id": MARKETPLACE_ID_IN,
        }]

    # Pass through any additional dynamic category-required fields entered by the user
    extra = form_data.get("extra_attributes")
    if isinstance(extra, dict):
        for k, v in extra.items():
            if k not in attrs and v not in (None, ""):
                formatted = _format_extra_attribute_entry(v)
                if formatted is not None:
                    attrs[k] = formatted

    return attrs, requirements


def build_json_patch_operations(
    *,
    price: Optional[float] = None,
    mrp: Optional[float] = None,
    quantity: Optional[int] = None,
    fulfillment_channel: Optional[str] = None,
    handling_time: Optional[int] = None,
    title: Optional[str] = None,
    description: Optional[str] = None,
    bullets: Optional[List[str]] = None,
    generic_keyword: Optional[str] = None,
    main_image_url: Optional[str] = None,
    extra_attributes: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """Build surgical SP-API JSON Patch operations so untouched fields stay safe."""
    patches: List[Dict[str, Any]] = []

    if price is not None:
        patches.append({
            "op": "replace",
            "path": "/attributes/purchasable_offer",
            "value": [{
                "marketplace_id": MARKETPLACE_ID_IN,
                "currency": "INR",
                "our_price": [{"schedule": [{"value_with_tax": round(float(price), 2)}]}],
            }],
        })
    if mrp is not None:
        patches.append({
            "op": "replace",
            "path": "/attributes/maximum_retail_price",
            "value": _money_entry(float(mrp)),
        })
    if quantity is not None or fulfillment_channel is not None:
        ch = (fulfillment_channel or "MFN").upper()
        if ch == "FBA":
            fa_val = [{"fulfillment_channel_code": "AMAZON_IN"}]
        else:
            fa_obj: Dict[str, Any] = {
                "fulfillment_channel_code": "DEFAULT",
                "quantity": int(quantity or 0),
            }
            if handling_time:
                fa_obj["lead_time_to_ship_max_days"] = int(handling_time)
            fa_val = [fa_obj]
        patches.append({"op": "replace", "path": "/attributes/fulfillment_availability", "value": fa_val})

    if title and title.strip():
        patches.append({"op": "replace", "path": "/attributes/item_name", "value": _lang_entry(title.strip())})
    if description and description.strip():
        patches.append({"op": "replace", "path": "/attributes/product_description", "value": _lang_entry(description.strip())})
    if bullets is not None:
        clean_b = [b.strip() for b in bullets if isinstance(b, str) and b.strip()][:5]
        if clean_b:
            patches.append({
                "op": "replace",
                "path": "/attributes/bullet_point",
                "value": [
                    {"value": b, "language_tag": LANGUAGE_TAG_IN, "marketplace_id": MARKETPLACE_ID_IN}
                    for b in clean_b
                ],
            })
    if generic_keyword is not None and generic_keyword.strip():
        patches.append({"op": "replace", "path": "/attributes/generic_keyword", "value": _lang_entry(generic_keyword.strip())})
    if main_image_url and main_image_url.strip().startswith("https://"):
        patches.append({
            "op": "replace",
            "path": "/attributes/main_product_image_locator",
            "value": [{"media_location": main_image_url.strip(), "marketplace_id": MARKETPLACE_ID_IN}],
        })
    if extra_attributes:
        for k, v in extra_attributes.items():
            if v not in (None, ""):
                formatted = _format_extra_attribute_entry(v)
                if formatted is not None:
                    patches.append({
                        "op": "replace",
                        "path": f"/attributes/{k}",
                        "value": formatted,
                    })

    return patches


def build_variation_matrix_payloads(
    *,
    parent_sku: str,
    product_type: str,
    variation_theme: str,
    base_form_data: Dict[str, Any],
    media_urls: List[str],
    children: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Generate Parent + Child SKU messages for JSON_LISTINGS_FEED."""
    parent_form = dict(base_form_data)
    parent_form["variation_theme"] = variation_theme
    parent_attrs, _ = build_amazon_attributes_payload(
        form_data=parent_form,
        media_urls=media_urls,
        listing_mode="VARIATION_PARENT",
    )

    messages: List[Dict[str, Any]] = [{
        "messageId": 1,
        "sku": parent_sku.strip(),
        "operationType": "UPDATE",
        "productType": product_type,
        "requirements": "LISTING",
        "attributes": parent_attrs,
    }]

    for idx, child in enumerate(children, start=2):
        child_form = dict(base_form_data)
        child_extra = dict(child_form.get("extra_attributes") or {})
        child_form["variation_theme"] = variation_theme
        child_form["price"] = child["price"]
        child_form["mrp"] = child["mrp"]
        child_form["quantity"] = child.get("quantity", 0)

        # Apply legacy color/size fields plus any dynamic variant attributes (Flavor, Scent, Pattern, Pack Size, etc.)
        merged_variant_attrs: Dict[str, Any] = {}
        if child.get("color"):
            merged_variant_attrs["color"] = child["color"]
        if child.get("size"):
            merged_variant_attrs["size"] = child["size"]
        if isinstance(child.get("variant_attributes"), dict):
            merged_variant_attrs.update(child["variant_attributes"])

        known_direct_keys = {
            "item_name", "brand", "manufacturer", "manufacturer_contact_information",
            "packer_contact_information", "importer_contact_information", "product_description",
            "generic_keyword", "color", "size", "material", "item_type_name",
            "model_number", "model_name", "part_number", "number_of_items", "unit_count",
        }
        for attr_key, attr_val in merged_variant_attrs.items():
            if attr_val in (None, ""):
                continue
            if attr_key in ("number_of_items",):
                try:
                    child_form[attr_key] = int(str(attr_val).strip())
                except ValueError:
                    child_extra[attr_key] = str(attr_val).strip()
            elif attr_key in ("unit_count",):
                try:
                    child_form[attr_key] = float(str(attr_val).strip())
                except ValueError:
                    child_extra[attr_key] = str(attr_val).strip()
            elif attr_key in known_direct_keys:
                child_form[attr_key] = str(attr_val).strip()
            else:
                child_extra[attr_key] = str(attr_val).strip()

        if child_extra:
            child_form["extra_attributes"] = child_extra
        if child.get("external_id"):
            child_form["external_id"] = child["external_id"]
            child_form["external_id_type"] = child.get("external_id_type") or "ean"

        child_attrs, _ = build_amazon_attributes_payload(
            form_data=child_form,
            media_urls=media_urls,
            listing_mode="VARIATION_CHILD",
            parent_sku=parent_sku,
        )
        messages.append({
            "messageId": idx,
            "sku": child["sku"].strip(),
            "operationType": "UPDATE",
            "productType": product_type,
            "requirements": "LISTING",
            "attributes": child_attrs,
        })

    return messages


def translate_single_issue_plain_english(issue: Dict[str, Any]) -> Dict[str, str]:
    """Translate raw Amazon SP-API issue objects into plain Indian-seller English without leaking codes."""
    attr_names = issue.get("attributeNames") or []
    raw_msg = str(issue.get("message") or "")
    severity = str(issue.get("severity") or "ERROR").upper()
    level = "Needs Fix" if severity == "ERROR" else "Suggestion"

    first_attr = attr_names[0] if attr_names else ""
    friendly_field = _FRIENDLY_FIELD_LABELS.get(first_attr, "")

    low = raw_msg.lower()
    if "maximum_retail_price" in low or first_attr == "maximum_retail_price":
        text = "Please enter the MRP (printed price on the box in ₹) for this product."
    elif "country_of_origin" in low or first_attr == "country_of_origin":
        text = "Please enter the Country where this product is made (for example, India)."
    elif "packer_contact" in low or first_attr == "packer_contact_information":
        text = "Please enter the Packer Name & Full Address printed on the product box."
    elif "main_product_image" in low or "image" in low:
        text = "Please check your main photo — Amazon asks for a clean white background and good photo size (1000+ px)."
    elif "gtin" in low or "barcode" in low or "externally_assigned_product_identifier" in low:
        text = "Please check your Product Barcode number, or make sure Amazon has approved your brand to list without a barcode."
    elif "missing" in low or "required" in low:
        if friendly_field:
            text = f"Please fill in '{friendly_field}' — Amazon needs this detail for this category."
        else:
            text = "A required product detail is missing. Please check the boxes marked with *."
    elif "invalid" in low or "valid" in low:
        if friendly_field:
            text = f"Amazon did not accept what was entered in '{friendly_field}'. Please pick or enter a valid value."
        else:
            text = "One of your entered details does not match what Amazon allows. Please check and try again."
    elif "permission" in low or "restricted" in low or "approval" in low:
        text = "Your Amazon seller account needs permission from Amazon before selling this brand or category."
    else:
        if friendly_field:
            text = f"Please check '{friendly_field}' and make sure it matches the details printed on your product."
        else:
            text = "Amazon asked to review one of your product details. Please check your entries and try again."

    return {
        "field": friendly_field or "Product Detail",
        "severity": level,
        "message": text,
    }


def translate_amazon_issues_list(issues: Optional[List[Dict[str, Any]]]) -> List[Dict[str, str]]:
    if not issues:
        return []
    seen = set()
    out: List[Dict[str, str]] = []
    for item in issues:
        if not isinstance(item, dict):
            continue
        t = translate_single_issue_plain_english(item)
        key = (t["field"], t["message"])
        if key not in seen:
            seen.add(key)
            out.append(t)
    return out


def translate_raw_sp_api_error_text(raw_text: str) -> str:
    """Safely translate raw JSON error string from SPAPIListingsError into plain seller English."""
    try:
        parsed = json.loads(raw_text)
        errors = parsed.get("errors") or []
        if errors and isinstance(errors, list):
            first = errors[0]
            msg = str(first.get("message") or "").lower()
            if "restricted" in msg or "approval" in msg:
                return "Brand or category approval is needed on Amazon before listing this item."
            if "invalid" in msg or "required" in msg or "missing" in msg:
                return translate_single_issue_plain_english({"message": msg}).get(
                    "message",
                    "Please check your product details and try again.",
                )
    except Exception:
        pass
    return "Amazon could not complete this action right now. Please review your product details and try again."


def summarize_fees_response(raw_resp: Dict[str, Any], selling_price: float) -> Dict[str, Any]:
    """Extract clean Referral, Closing, FBA, and Total Estimated Fees from Product Fees v0."""
    payload = raw_resp.get("payload") or {}
    result = payload.get("FeesEstimateResult") or {}
    estimate = result.get("FeesEstimate") or {}
    total_obj = estimate.get("TotalFeesEstimate") or {}
    total_fees = float(total_obj.get("Amount") or 0.0)

    referral_fee = 0.0
    closing_fee = 0.0
    fba_fee = 0.0
    other_fees = 0.0

    for detail in estimate.get("FeeDetailList") or []:
        f_type = str(detail.get("FeeType") or "")
        amt = float(((detail.get("FinalFee") or {}).get("Amount")) or ((detail.get("FeeAmount") or {}).get("Amount")) or 0.0)
        if "Referral" in f_type:
            referral_fee += amt
        elif "Closing" in f_type:
            closing_fee += amt
        elif "FBA" in f_type or "Fulfillment" in f_type:
            fba_fee += amt
        else:
            other_fees += amt

    estimated_payout = round(float(selling_price) - total_fees, 2)
    return {
        "selling_price": round(float(selling_price), 2),
        "referral_fee": round(referral_fee, 2),
        "closing_fee": round(closing_fee, 2),
        "fba_fee": round(fba_fee, 2),
        "other_fees": round(other_fees, 2),
        "total_estimated_fees": round(total_fees, 2),
        "estimated_payout": estimated_payout,
        "currency": "INR",
    }


def summarize_offers_response(raw_resp: Dict[str, Any]) -> Dict[str, Any]:
    """Extract Buy Box, lowest FBA/MFN prices, and seller count from Product Pricing v0."""
    payload = raw_resp.get("payload") or {}
    summary = payload.get("Summary") or {}

    buy_box_price = None
    for bb in summary.get("BuyBoxPrices") or []:
        landed = (bb.get("LandedPrice") or {}).get("Amount")
        if landed is not None:
            buy_box_price = float(landed)
            break

    lowest_fba = None
    lowest_mfn = None
    for lp in summary.get("LowestPrices") or []:
        amt = (lp.get("LandedPrice") or {}).get("Amount")
        if amt is None:
            continue
        channel = str(lp.get("fulfillmentChannel") or "").upper()
        if channel == "AMAZON" and (lowest_fba is None or float(amt) < lowest_fba):
            lowest_fba = float(amt)
        elif channel != "AMAZON" and (lowest_mfn is None or float(amt) < lowest_mfn):
            lowest_mfn = float(amt)

    total_offers = int(summary.get("TotalOfferCount") or 0)
    return {
        "buy_box_price": round(buy_box_price, 2) if buy_box_price is not None else None,
        "lowest_fba_price": round(lowest_fba, 2) if lowest_fba is not None else None,
        "lowest_mfn_price": round(lowest_mfn, 2) if lowest_mfn is not None else None,
        "total_offers": total_offers,
        "currency": "INR",
    }
