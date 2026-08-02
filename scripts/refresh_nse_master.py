"""Refresh the bundled official NSE equity master used for fail-closed validation."""

from __future__ import annotations

import csv
import io
import pathlib
import tempfile
import urllib.request


SOURCE = "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv"
DESTINATION = pathlib.Path(__file__).resolve().parents[1] / "app" / "data" / "nse-equities.csv"


def download() -> bytes:
    request = urllib.request.Request(
        SOURCE,
        headers={
            "Accept": "text/csv,*/*",
            "Referer": "https://www.nseindia.com/",
            "User-Agent": "Mozilla/5.0 SignalDesk/1.0",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        if response.status != 200:
            raise RuntimeError(f"NSE returned HTTP {response.status}")
        return response.read()


def validate(payload: bytes) -> None:
    text = payload.decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(text)))
    if not rows or rows[0][0].strip().upper() != "SYMBOL":
        raise RuntimeError("Downloaded file does not have the expected NSE header")
    if len(rows) < 1_000:
        raise RuntimeError(f"Downloaded file has only {len(rows) - 1} securities")


def main() -> None:
    payload = download()
    validate(payload)
    DESTINATION.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=DESTINATION.parent, delete=False) as handle:
        handle.write(payload)
        staged = pathlib.Path(handle.name)
    staged.replace(DESTINATION)
    print(f"Updated {DESTINATION} ({len(payload):,} bytes)")


if __name__ == "__main__":
    main()
