from ann_b69_3f import row
F = {}
F["B6-B9-6F"] = dict(
  crop=(595, 295, 1392, 768),
  nodes=dict(w0=[694,373], w1=[694,518], w2=[694,714], n1=[988,370], n2=[1309,370], e1=[1315,500], e2=[1327,698]),
  edges="w0-w1 w1-w2 w0-n1 n1-n2 n2-e1 e1-e2",
  exits=[
    dict(id="sNW", kind="stairs", at=[690,322], node="w0", label="Stairs at the 6-630 corner"),
    dict(id="sW",  kind="stairs", at=[624,518], node="w1", label="Stairs beside 6-627 (west exit)"),
    dict(id="sSW", kind="stairs", at=[700,748], node="w2", label="Stairs at the 6-625 end"),
    dict(id="sN",  kind="stairs", at=[988,328], node="n1", label="Main stairs between 6-607 and 6-606"),
    dict(id="sNE", kind="stairs", at=[1295,320], node="n2", label="Stairs at the 9-620 corner"),
    dict(id="sE",  kind="stairs", at=[1240,500], node="e1", label="Stairs on the 9호관 side (east exit)"),
    dict(id="sSE", kind="stairs", at=[1317,731], node="e2", label="Stairs at the 9-606 end"),
    dict(id="here", kind="sign", at=[690,516], node="w1", label="The sign you photographed (현위치)"),
  ],
  rooms={
    "B6": {**row(["612","611","610","609","608","607"], [811,336], [948,336]),
           **row(["606","605","604","603","602","601"], [1030,333], [1167,333]),
           "630":[640,366], "629":[642,403], "628":[644,445], "627":[646,482], "626":[648,593], "625":[648,683],
           "620A":[744,404], "620B":[746,444], "621A":[748,474], "621B":[749,514], "622":[748,572], "624":[749,670]},
    "B9": {**row(["620","619","618","617","616","615","614","613","612","611","610","609","608","607","606"], [1353,355], [1369,688]),
           "621":[1260,396], "623":[1247,436]},
  },
)
