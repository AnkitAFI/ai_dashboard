import csv
import io
import json
from datetime import datetime
from typing import Callable, Iterator, Tuple
import pytz
from sqlalchemy.orm import Session

from app.models.legacy_models import UserBehaviorLog
from app.services.pdf_export_service import parse_user_agent

IST = pytz.timezone("Asia/Kolkata")

CSV_HEADERS = [
    "Log ID",
    "Date (IST)",
    "Time (IST)",
    "User ID",
    "User Email",
    "Session ID",
    "Event Type",
    "Page Path",
    "IP Address",
    "Device / Browser",
    "Raw User Agent",
    "Track ID",
    "Filter Value",
    "Dwell Time (s)",
    "Search Query",
    "Results Count",
    "Search Trigger",
    "Top Results",
    "Click Count",
    "Element Text",
    "Aria Label",
    "Tag Name",
    "Class Name",
    "Extra Properties (JSON)",
]

_KNOWN_PROP_KEYS = {
    "track_id",
    "id",
    "filter_value",
    "duration_seconds",
    "query",
    "results_count",
    "trigger",
    "top_results",
    "click_count",
    "text",
    "aria_label",
    "tagName",
    "className",
}


def _format_ist_datetime(ts) -> Tuple[str, str]:
    """Convert a datetime or ISO timestamp string into IST (date, time) strings."""
    if not ts:
        return "", ""
    try:
        if isinstance(ts, datetime):
            dt = ts
        else:
            dt = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=pytz.utc)
        dt = dt.astimezone(IST)
        return dt.strftime("%Y-%m-%d"), dt.strftime("%I:%M:%S %p")
    except Exception:
        ts_str = str(ts)[:19].replace("T", " ")
        parts = ts_str.split(" ", 1)
        return parts[0], parts[1] if len(parts) > 1 else ""


def _behavior_log_to_csv_row(log: UserBehaviorLog) -> list:
    """Flatten a UserBehaviorLog row and its JSON properties into a CSV row."""
    date_str, time_str = _format_ist_datetime(log.created_at)
    props = log.properties if isinstance(log.properties, dict) else {}

    track_id = props.get("track_id") or props.get("id") or ""
    filter_val = props.get("filter_value")
    duration = props.get("duration_seconds")
    dwell = duration if (log.event_type in ("page_view", "page_exit") or duration is not None) and duration is not None else ""

    top_results = props.get("top_results")
    if isinstance(top_results, (list, tuple)):
        top_results_str = ", ".join(str(x) for x in top_results if x is not None)
    elif top_results is not None:
        top_results_str = str(top_results)
    else:
        top_results_str = ""

    class_name = props.get("className")
    if isinstance(class_name, dict):
        class_name = class_name.get("baseVal") or ""

    extra_props = {k: v for k, v in props.items() if k not in _KNOWN_PROP_KEYS}
    extra_json = json.dumps(extra_props, ensure_ascii=False, default=str) if extra_props else ""

    return [
        log.id,
        date_str,
        time_str,
        log.user_id if log.user_id is not None else "",
        log.user_email or "Anonymous",
        log.session_id or "",
        log.event_type or "",
        log.page_path or "",
        log.ip_address or "",
        parse_user_agent(log.user_agent or ""),
        log.user_agent or "",
        track_id,
        "" if filter_val is None else str(filter_val),
        dwell,
        "" if props.get("query") is None else str(props.get("query")),
        "" if props.get("results_count") is None else props.get("results_count"),
        "" if props.get("trigger") is None else str(props.get("trigger")),
        top_results_str,
        "" if props.get("click_count") is None else props.get("click_count"),
        "" if props.get("text") is None else str(props.get("text")),
        "" if props.get("aria_label") is None else str(props.get("aria_label")),
        "" if props.get("tagName") is None else str(props.get("tagName")),
        "" if class_name is None else str(class_name),
        extra_json,
    ]


def stream_behavior_logs_csv(
    session_factory: Callable[[], Session],
    batch_size: int = 2000,
) -> Iterator[bytes]:
    """Stream all behavior logs as UTF-8 CSV (with BOM for Excel) in chunks."""
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")

    # Write UTF-8 BOM + header immediately so Excel recognizes UTF-8 and proxy starts receiving bytes
    buf.write("\ufeff")
    writer.writerow(CSV_HEADERS)
    yield buf.getvalue().encode("utf-8")
    buf.seek(0)
    buf.truncate(0)

    db = session_factory()
    try:
        query = (
            db.query(UserBehaviorLog)
            .order_by(UserBehaviorLog.created_at.desc())
            .execution_options(stream_results=True)
            .yield_per(batch_size)
        )
        row_count = 0
        for log in query:
            writer.writerow(_behavior_log_to_csv_row(log))
            row_count += 1
            if row_count >= batch_size:
                yield buf.getvalue().encode("utf-8")
                buf.seek(0)
                buf.truncate(0)
                row_count = 0

        if row_count > 0:
            yield buf.getvalue().encode("utf-8")
    finally:
        db.close()
