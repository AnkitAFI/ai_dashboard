"""
Daily exporter for Google Ads 'Plan purchase' offline conversions.

Reads rows with upload_status = 'pending' from `google_ads_conversions` and either:
  1. Appends them to a Google Sheet (when GOOGLE_ADS_SHEET_ID and
     GOOGLE_SERVICE_ACCOUNT_FILE / GOOGLE_SERVICE_ACCOUNT_JSON are configured), or
  2. Writes a Google Ads upload-ready CSV file (--csv-out).

Usage (from server_py/):
  python scripts/export_google_ads_conversions.py
  python scripts/export_google_ads_conversions.py --csv-out conversions.csv --mark-uploaded
"""

import argparse
import csv
import json
import logging
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv

# Ensure server_py root is importable
SERVER_PY_DIR = Path(__file__).resolve().parents[1]
if str(SERVER_PY_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_PY_DIR))

load_dotenv(dotenv_path=SERVER_PY_DIR.parent / ".env")
load_dotenv(dotenv_path=SERVER_PY_DIR / ".env")

from app.db.session import SessionLocal
from app.models.schema_v2 import GoogleAdsConversion

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("export_google_ads_conversions")

HEADERS = [
    "Google Click ID",
    "gbraid",
    "wbraid",
    "Conversion Name",
    "Conversion Time",
    "Conversion Value",
    "Conversion Currency",
    "Order ID",
    "Hashed Email",
]


def _row_values(conv: GoogleAdsConversion) -> list[str]:
    return [
        conv.gclid or "",
        conv.gbraid or "",
        conv.wbraid or "",
        conv.conversion_name,
        conv.conversion_time,
        f"{float(conv.conversion_value):.2f}",
        conv.conversion_currency,
        conv.order_id,
        conv.sha256_email or "",
    ]


def _append_to_google_sheet(rows: list[GoogleAdsConversion]) -> None:
    sheet_id = os.getenv("GOOGLE_ADS_SHEET_ID", "").strip()
    sheet_range = os.getenv("GOOGLE_ADS_SHEET_RANGE", "Sheet1!A:I").strip()
    sa_file = os.getenv("GOOGLE_SERVICE_ACCOUNT_FILE", "").strip()
    sa_json = os.getenv("GOOGLE_SERVICE_ACCOUNT_JSON", "").strip()

    if not sheet_id:
        raise RuntimeError("GOOGLE_ADS_SHEET_ID is not configured.")

    try:
        from google.oauth2 import service_account
        from googleapiclient.discovery import build
    except ImportError as exc:
        raise RuntimeError(
            "Install google-api-python-client and google-auth to push directly to Google Sheets, "
            "or use --csv-out for CSV export."
        ) from exc

    scopes = ["https://www.googleapis.com/auth/spreadsheets"]
    if sa_json:
        creds = service_account.Credentials.from_service_account_info(json.loads(sa_json), scopes=scopes)
    elif sa_file:
        creds = service_account.Credentials.from_service_account_file(sa_file, scopes=scopes)
    else:
        raise RuntimeError("Set GOOGLE_SERVICE_ACCOUNT_FILE or GOOGLE_SERVICE_ACCOUNT_JSON.")

    service = build("sheets", "v4", credentials=creds)
    values = [_row_values(r) for r in rows]

    service.spreadsheets().values().append(
        spreadsheetId=sheet_id,
        range=sheet_range,
        valueInputOption="USER_ENTERED",
        insertDataOption="INSERT_ROWS",
        body={"values": values},
    ).execute()


def _write_csv(rows: list[GoogleAdsConversion], csv_path: Path) -> None:
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        f.write("Parameters:TimeZone=+0530\n")
        writer = csv.writer(f)
        writer.writerow(HEADERS)
        for r in rows:
            writer.writerow(_row_values(r))


def main() -> int:
    parser = argparse.ArgumentParser(description="Export pending Google Ads Plan purchase conversions.")
    parser.add_argument("--csv-out", type=str, default="", help="Write pending rows to CSV file path.")
    parser.add_argument(
        "--mark-uploaded",
        action="store_true",
        help="Mark exported rows as 'uploaded' (always enabled on Google Sheet upload).",
    )
    args = parser.parse_args()

    db = SessionLocal()
    try:
        pending = (
            db.query(GoogleAdsConversion)
            .filter(GoogleAdsConversion.upload_status == "pending")
            .order_by(GoogleAdsConversion.created_at.asc())
            .all()
        )
        if not pending:
            logger.info("No pending Google Ads conversions to export.")
            return 0

        if args.csv_out:
            out_path = Path(args.csv_out)
            _write_csv(pending, out_path)
            logger.info("Wrote %d conversions to %s", len(pending), out_path)
            if args.mark_uploaded:
                now_utc = datetime.now(timezone.utc)
                for row in pending:
                    row.upload_status = "uploaded"
                    row.uploaded_at = now_utc
                db.commit()
                logger.info("Marked %d conversions as uploaded.", len(pending))
            return 0

        _append_to_google_sheet(pending)
        now_utc = datetime.now(timezone.utc)
        for row in pending:
            row.upload_status = "uploaded"
            row.uploaded_at = now_utc
        db.commit()
        logger.info("Appended and marked %d conversions as uploaded to Google Sheet.", len(pending))
        return 0
    except Exception as exc:
        db.rollback()
        logger.error("Conversion export failed: %s", exc)
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
