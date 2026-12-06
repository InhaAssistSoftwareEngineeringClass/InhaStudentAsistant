"""Zoomed view of part of a floor photo with a coordinate grid, for placing rooms by eye.

  python3 tools/indoor/grid.py B6-B9-3F 530 255 960 720 2.6 /tmp/grid.jpg

Coordinates are those of docs/floorplans/<photo>.jpg; grid lines every 10 px, labels every 50 px.
"""
import sys, cv2
from common import load, scale

k = sys.argv[1]; x0, y0, x1, y1 = map(int, sys.argv[2:6])
z = float(sys.argv[6]) if len(sys.argv) > 6 else 2
img = load(k); s = scale(k)
crop = img[int(y0*s):int(y1*s), int(x0*s):int(x1*s)]
out = cv2.resize(crop, (int((x1-x0)*z), int((y1-y0)*z)), interpolation=cv2.INTER_CUBIC)
step = 10 if (x1 - x0) <= 300 else 20
for gx in range((x0 // step + 1) * step, x1, step):
    X = int((gx - x0) * z); major = gx % 50 == 0
    cv2.line(out, (X, 0), (X, out.shape[0]), (255, 140, 0) if major else (255, 210, 150), 1)
    if major: cv2.putText(out, str(gx), (X + 2, 12), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (200, 0, 0), 1)
for gy in range((y0 // step + 1) * step, y1, step):
    Y = int((gy - y0) * z); major = gy % 50 == 0
    cv2.line(out, (0, Y), (out.shape[1], Y), (255, 140, 0) if major else (255, 210, 150), 1)
    if major: cv2.putText(out, str(gy), (2, Y - 2), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (200, 0, 0), 1)
cv2.imwrite(sys.argv[7] if len(sys.argv) > 7 else "grid.jpg", out, [cv2.IMWRITE_JPEG_QUALITY, 88])
