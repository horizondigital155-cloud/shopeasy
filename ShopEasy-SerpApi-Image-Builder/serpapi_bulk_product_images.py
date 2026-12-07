#!/usr/bin/env python3
"""
ShopEasy bulk product-image finder using SerpApi Google Images.
- Reads ShopEasy_1000_Products_INPUT.xlsx
- Searches by product name/category
- Downloads and validates image bytes (not just URL strings)
- Embeds previews in the Excel "Image Preview" column
- Saves checkpoint output and CSV report after every product
- Does NOT upload anything to Supabase or modify the live ShopEasy database.
"""
import argparse
import csv
import io
import os
import re
import sys
import time
from pathlib import Path
from urllib.parse import urlparse

import requests
from openpyxl import load_workbook
from openpyxl.drawing.image import Image as XLImage
from PIL import Image

ROOT = Path(__file__).resolve().parent
INPUT = ROOT / "ShopEasy_1000_Products_INPUT.xlsx"
OUTPUT = ROOT / "ShopEasy_1000_Products_WITH_IMAGES.xlsx"
REPORT = ROOT / "image_search_report.csv"
IMAGE_DIR = ROOT / "images"
SERPAPI_URL = "https://serpapi.com/search.json"
MAX_IMAGE_BYTES = 8 * 1024 * 1024
REQUEST_TIMEOUT = 25

def clean_filename(value):
    value = re.sub(r"[^a-zA-Z0-9_-]+", "_", str(value)).strip("_")
    return (value[:80] or "product")

def image_extension(content_type, image_format):
    fmt = (image_format or "").upper()
    if fmt == "JPEG":
        return ".jpg"
    if fmt == "PNG":
        return ".png"
    if fmt == "WEBP":
        return ".webp"
    if "jpeg" in (content_type or "").lower():
        return ".jpg"
    if "png" in (content_type or "").lower():
        return ".png"
    if "webp" in (content_type or "").lower():
        return ".webp"
    return ".img"

def token_set(text):
    return set(re.findall(r"[a-z0-9]+", str(text).lower()))

def title_match_score(product_name, candidate_title, category):
    wanted = token_set(product_name) - {"and", "with", "for", "the", "pack", "of"}
    found = token_set((candidate_title or "") + " " + (category or ""))
    if not wanted:
        return 0.0
    return len(wanted & found) / len(wanted)

def fetch_candidate(session, url):
    if not url or not url.startswith(("http://", "https://")):
        return None
    try:
        response = session.get(url, timeout=REQUEST_TIMEOUT, stream=True,
                               headers={"User-Agent": "Mozilla/5.0 ShopEasyProductImageBot/1.0"})
        if response.status_code != 200:
            response.close()
            return None
        content_type = response.headers.get("Content-Type", "")
        if not content_type.lower().startswith("image/"):
            response.close()
            return None
        data = bytearray()
        for chunk in response.iter_content(64 * 1024):
            if chunk:
                data.extend(chunk)
                if len(data) > MAX_IMAGE_BYTES:
                    response.close()
                    return None
        response.close()
        if len(data) < 2048:
            return None
        image = Image.open(io.BytesIO(data))
        image.verify()
        image = Image.open(io.BytesIO(data))
        width, height = image.size
        if width < 180 or height < 180:
            return None
        return bytes(data), image.format, width, height, content_type
    except Exception:
        return None

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=10,
                        help="Number of products to process. Default 10 for a safe test.")
    parser.add_argument("--start-row", type=int, default=2,
                        help="Excel row to start from (header is row 1).")
    parser.add_argument("--delay", type=float, default=1.0,
                        help="Seconds between SerpApi searches.")
    parser.add_argument("--resume", action="store_true",
                        help="Skip rows that already have an Image URL.")
    args = parser.parse_args()

    api_key = os.getenv("SERPAPI_KEY", "").strip()
    if not api_key:
        print("ERROR: SERPAPI_KEY environment variable is missing.")
        print("Add SERPAPI_KEY=your_key to server/.env, then run from server folder.")
        sys.exit(2)
    if not INPUT.exists():
        print(f"ERROR: Input workbook not found: {INPUT}")
        sys.exit(2)

    IMAGE_DIR.mkdir(exist_ok=True)
    source_workbook = OUTPUT if args.resume and OUTPUT.exists() else INPUT
    wb = load_workbook(source_workbook)
    ws = wb["Products"] if "Products" in wb.sheetnames else wb.active

    headers = {str(ws.cell(1, c).value or "").strip(): c for c in range(1, ws.max_column + 1)}
    required = ["Product Name", "Category"]
    for col in required:
        if col not in headers:
            raise RuntimeError(f"Missing required Excel column: {col}")

    name_col = headers["Product Name"]
    category_col = headers["Category"]
    image_url_col = headers.get("Image URL (Unsplash search)", 7)
    preview_col = headers.get("Image Preview", 8)
    product_url_col = headers.get("Product URL (Unsplash search)", 9)
    status_col = headers.get("Image Match Status")
    if not status_col:
        status_col = ws.max_column + 1
        ws.cell(1, status_col).value = "Image Match Status"

    ws.column_dimensions["G"].width = 48
    ws.column_dimensions["H"].width = 22
    ws.column_dimensions["I"].width = 48
    ws.column_dimensions["K"].width = 30

    session = requests.Session()
    rows = []
    processed = 0
    last_row = min(ws.max_row, args.start_row + max(0, args.limit) - 1)

    for row in range(args.start_row, last_row + 1):
        product_name = str(ws.cell(row, name_col).value or "").strip()
        category = str(ws.cell(row, category_col).value or "").strip()
        if not product_name:
            continue
        existing_url = str(ws.cell(row, image_url_col).value or "").strip()
        if args.resume and existing_url.startswith("http"):
            continue

        query = f"{product_name} {category} product packaging India"
        print(f"[{row-1}/{ws.max_row-1}] Searching: {product_name}", flush=True)
        result_status = "No valid image found"
        chosen_url = ""
        source_url = ""
        saved_path = ""
        chosen_title = ""

        try:
            params = {
                "engine": "google_images",
                "q": query,
                "api_key": api_key,
                "gl": "in",
                "hl": "en",
                "safe": "active",
            }
            resp = session.get(SERPAPI_URL, params=params, timeout=REQUEST_TIMEOUT)
            payload = resp.json()
            if resp.status_code != 200 or payload.get("error"):
                raise RuntimeError(payload.get("error") or f"HTTP {resp.status_code}")

            candidates = payload.get("images_results") or []
            ranked = sorted(
                candidates,
                key=lambda x: title_match_score(product_name, x.get("title", ""), category),
                reverse=True
            )
            for candidate in ranked[:12]:
                candidate_url = candidate.get("original") or candidate.get("thumbnail")
                checked = fetch_candidate(session, candidate_url)
                if not checked:
                    continue
                data, fmt, width, height, content_type = checked
                ext = image_extension(content_type, fmt)
                if ext == ".webp":
                    # Keep the original bytes on disk; create PNG for Excel preview.
                    im = Image.open(io.BytesIO(data)).convert("RGB")
                    preview_file = IMAGE_DIR / f"{row-1:04d}_{clean_filename(product_name)}_preview.jpg"
                    im.thumbnail((160, 120))
                    im.save(preview_file, format="JPEG", quality=82)
                else:
                    preview_file = IMAGE_DIR / f"{row-1:04d}_{clean_filename(product_name)}{ext}"
                    preview_file.write_bytes(data)
                chosen_url = candidate_url
                source_url = candidate.get("link") or ""
                chosen_title = candidate.get("title") or ""
                saved_path = str(preview_file.relative_to(ROOT))
                result_status = f"Image downloaded ({width}x{height}) — review product match"
                # Embed a small preview; use a separate thumbnail to keep workbook size manageable.
                preview_img = Image.open(preview_file).convert("RGB")
                preview_img.thumbnail((150, 110))
                thumb = IMAGE_DIR / f"thumb_{row-1:04d}.jpg"
                preview_img.save(thumb, format="JPEG", quality=75)
                xl_img = XLImage(str(thumb))
                xl_img.width, xl_img.height = preview_img.size
                ws.add_image(xl_img, f"H{row}")
                ws.row_dimensions[row].height = 88
                break

        except Exception as exc:
            result_status = f"Search/API error: {str(exc)[:180]}"

        if chosen_url:
            ws.cell(row, image_url_col).value = chosen_url
            ws.cell(row, product_url_col).value = source_url
            ws.cell(row, preview_col).value = saved_path
        ws.cell(row, status_col).value = result_status

        rows.append({
            "SKU": ws.cell(row, headers.get("SKU", 1)).value,
            "Product Name": product_name,
            "Category": category,
            "Image URL": chosen_url,
            "Source Page": source_url,
            "Image Title": chosen_title,
            "Downloaded Preview": saved_path,
            "Status": result_status,
        })
        processed += 1

        # Save checkpoint and report after each processed product.
        wb.save(OUTPUT)
        with REPORT.open("w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)
        time.sleep(max(0, args.delay))

    print("")
    print(f"Finished this batch: {processed} products")
    print(f"Workbook: {OUTPUT}")
    print(f"Report:   {REPORT}")
    print(f"Images:   {IMAGE_DIR}")
    print("NOTE: downloaded images still need a human match/license review before live-store use.")

if __name__ == "__main__":
    main()
