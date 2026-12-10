"""The one allowlist of apps a workflow can use, keyed by real Composio slug."""

SUPPORTED_TOOLKITS: dict[str, str] = {
    "gmail": "Gmail",
    "googlesheets": "Google Sheets",
    "googledrive": "Google Drive",
    "googlecalendar": "Google Calendar",
    "googledocs": "Google Docs",
    "slack": "Slack",
    "notion": "Notion",
    "github": "GitHub",
    "outlook": "Outlook",
    "hubspot": "HubSpot",
    "trello": "Trello",
    "airtable": "Airtable",
    "discord": "Discord",
    "linear": "Linear",
    "jira": "Jira",
}

ALIASES: dict[str, str] = {
    "mail": "gmail",
    "email": "gmail",
    "google_mail": "gmail",
    "sheets": "googlesheets",
    "google_sheets": "googlesheets",
    "spreadsheet": "googlesheets",
    "drive": "googledrive",
    "google_drive": "googledrive",
    "calendar": "googlecalendar",
    "google_calendar": "googlecalendar",
    "docs": "googledocs",
    "google_docs": "googledocs",
}


def canonical_toolkit(value) -> str | None:
    if not isinstance(value, str):
        return None
    key = value.strip().lower().replace("-", "_").replace(" ", "_")
    key = ALIASES.get(key, key).replace("_", "")
    return key if key in SUPPORTED_TOOLKITS else None


def logo_url(slug: str) -> str:
    return f"https://logos.composio.dev/api/{slug}"


def toolkit_info(slug: str) -> dict:
    return {"toolkit": slug, "name": SUPPORTED_TOOLKITS.get(slug, slug), "logo_url": logo_url(slug)}


def normalize_required_tools(items) -> list[dict]:
    """Keep only supported toolkits, once each, in the order given."""
    out, seen = [], set()
    for item in items or []:
        if not isinstance(item, dict):
            continue
        slug = canonical_toolkit(item.get("toolkit"))
        if not slug or slug in seen:
            continue
        seen.add(slug)
        out.append({**toolkit_info(slug), "reason": str(item.get("reason") or "")[:300]})
    return out
