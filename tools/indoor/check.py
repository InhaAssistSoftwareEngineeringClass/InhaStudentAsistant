"""Draw every annotation (corridors, stairs, rooms) on a floor photo to check it by eye.

  python3 tools/indoor/check.py B6-B9-3F /tmp/check.jpg
"""
import sys, cv2
from common import load, scale
from build import ALL

k = sys.argv[1]; f = ALL[k]; img = load(k); s = scale(k)
P = lambda p: (int(p[0] * s), int(p[1] * s))
N = f["nodes"]
for a, b in [e.split("-") for e in f["edges"].split()]:
    cv2.line(img, P(N[a]), P(N[b]), (255, 0, 255), 3)
for e in f["exits"]:
    cv2.line(img, P(e["at"]), P(N[e["node"]]), (255, 0, 0), 3)
    cv2.circle(img, P(e["at"]), 9, (255, 0, 0), -1)
    cv2.putText(img, e["id"], P([e["at"][0] + 6, e["at"][1] - 4]), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 0, 0), 2)
for rooms in f["rooms"].values():
    for num, p in rooms.items():
        cv2.circle(img, P(p), 6, (0, 0, 255), -1)
        cv2.putText(img, num, P([p[0] - 8, p[1] + 12]), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 0, 200), 2)
x0, y0, x1, y1 = f["crop"]
cv2.imwrite(sys.argv[2] if len(sys.argv) > 2 else "check.jpg", img[int(y0*s):int(y1*s), int(x0*s):int(x1*s)])
