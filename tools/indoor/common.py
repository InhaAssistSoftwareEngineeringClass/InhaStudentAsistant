"""Shared helpers for the indoor-map tools.

Annotations (ann_*.py) are in the pixel coordinates of the photos in docs/floorplans/.
By default the tools read those photos. If you have the full-size originals, put them in a
folder and set INDOOR_ORIGINALS=/that/folder with an originals.json {"B6-B9-3F": "file.jpg", ...}:
the crops are then cut from the sharper originals (coordinates are scaled automatically).
"""
import os, json, cv2

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DOCS = {"B6-B9-2F": "B6-B9-2F", "B6-B9-3F": "B6-B9-3F", "B6-B9-4F": "B6-B9-4F", "B6-B9-5F": "B6-B9-5F",
        "B6-B9-6F": "B6-B9-6F", "B6-7F": "B6-7F", "B7-2F": "B7-student-center-2F", "B7-3F": "B7-student-center-3F",
        "B7-4F": "B7-student-center-4F", "B7-5F": "B7-student-center-5F", "B7-6F": "B7-student-center-6F-zoneC",
        "CCE-2F": "CCE-M-building-2F", "CCE-3F": "CCE-M-building-3F",
        "B60-1F": "B60-60th-anniversary-1F", "B60-3F": "B60-60th-anniversary-3F", "B60-5F": "B60-60th-anniversary-5F", "B60-7F": "B60-60th-anniversary-7F", "B60-8F": "B60-60th-anniversary-8F", "B60-12F": "B60-60th-anniversary-12F", "B5-1F": "B5-1F-south-wing-board", "B5S-3F": "B5-south-wing-3F",
        "B60-2F": "B60-60th-anniversary-2F", "B60-4F": "B60-60th-anniversary-4F", "B60-6F": "B60-60th-anniversary-6F", "B60-9F": "B60-60th-anniversary-9F", "B60-10F": "B60-60th-anniversary-10F", "B60-11F": "B60-60th-anniversary-11F", "B60-13F": "B60-60th-anniversary-13F", "B60-14F": "B60-60th-anniversary-14F", "LIB-1F": "LIB-jungseok-library-1F", "LIB-2F": "LIB-jungseok-library-2F", "LIB-3F": "LIB-jungseok-library-3F", "LIB-4F": "LIB-jungseok-library-4F", "LIB-5F": "LIB-jungseok-library-5F"}

def docs_path(key):
    return os.path.join(ROOT, "docs", "floorplans", DOCS[key] + ".jpg")

def load(key):
    orig = os.environ.get("INDOOR_ORIGINALS")
    if orig and os.path.exists(os.path.join(orig, "originals.json")):
        names = json.load(open(os.path.join(orig, "originals.json")))
        if key in names:
            return cv2.imread(os.path.join(orig, names[key]))
    return cv2.imread(docs_path(key))

def scale(key):
    """Factor from annotation (docs photo) pixels to the pixels of the image load() returns."""
    docs_w = cv2.imread(docs_path(key)).shape[1]
    return load(key).shape[1] / docs_w
