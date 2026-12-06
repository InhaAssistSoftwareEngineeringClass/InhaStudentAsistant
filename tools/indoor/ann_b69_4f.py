import numpy as np, cv2
from ann_b69_3f import row, F as F3
F = {}
# 9-4xx numbers are unreadable on this photo: place them where the 9-3xx rooms are on the 3rd-floor sign,
# mapped onto this photo through the corridor corners both signs share.
src = np.float32([[643,336],[643,680],[952,334],[1252,334],[1282,668]])
dst = np.float32([[683,334],[683,670],[972,329],[1270,329],[1282,645]])
H, _ = cv2.findHomography(src, dst)
def warp(p):
    v = H @ np.array([p[0], p[1], 1.0]); return [round(v[0]/v[2]), round(v[1]/v[2])]
b9 = {k.replace("3", "4", 1) if k.startswith("3") else k: warp(p) for k, p in F3["B6-B9-3F"]["rooms"]["B9"].items()}
F["B6-B9-4F"] = dict(
  crop=(578, 248, 1402, 705),
  nodes=dict(w0=[683,334], w1=[683,472], w2=[683,670], n1=[972,329], n2=[1270,329], e1=[1273,455], e2=[1282,645]),
  edges="w0-w1 w1-w2 w0-n1 n1-n2 n2-e1 e1-e2",
  exits=[
    dict(id="sNW", kind="stairs", at=[676,284], node="w0", label="Stairs at the 6-429 corner"),
    dict(id="sW",  kind="stairs", at=[614,472], node="w1", label="Stairs beside 6-427 (west exit)"),
    dict(id="sSW", kind="stairs", at=[687,690], node="w2", label="Stairs at the 6-425 end"),
    dict(id="sN",  kind="stairs", at=[972,285], node="n1", label="Main stairs between 6-407 and 6-406"),
    dict(id="sNE", kind="stairs", at=[1278,267], node="n2", label="Stairs at the 9-417 corner"),
    dict(id="sE",  kind="stairs", at=[1213,455], node="e1", label="Stairs on the 9호관 side (east exit)"),
    dict(id="sSE", kind="stairs", at=[1291,677], node="e2", label="Stairs at the 9호관 end"),
    dict(id="here", kind="sign", at=[673,466], node="w1", label="The sign you photographed (현위치)"),
  ],
  rooms={
    "B6": {**row(["412","411","410","409","408","407"], [796,295], [935,295]),
           **row(["406","405","404","403","402","401"], [1006,288], [1150,288]),
           "429":[615,328], "428":[633,367], "427":[633,420], "426":[637,544], "425":[636,630],
           "420":[723,380], "421A":[731,431], "421B":[731,453], "421C":[732,479], "422A":[733,498], "422B":[733,522],
           "422C":[736,546], "423B":[736,575], "423A":[736,612], "424":[735,647]},
    "B9": b9,
  },
  approx={"B9": "The 9-4xx numbers on this sign were too blurry to read, so these rooms are placed where the same numbers are on the 3rd floor."},
)
