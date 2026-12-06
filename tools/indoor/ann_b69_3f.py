def row(nums, p0, p1):
    n = len(nums); out = {}
    for i, k in enumerate(nums):
        t = i / (n - 1) if n > 1 else 0
        out[k] = [round(p0[0] + (p1[0]-p0[0])*t), round(p0[1] + (p1[1]-p0[1])*t)]
    return out
F = {}
F["B6-B9-3F"] = dict(
  crop=(528, 250, 1372, 722),
  nodes=dict(
    w0=[643,336], w1=[643,484], w2=[643,680],            # 6호관 west corridor
    n1=[952,334], n2=[1252,334],                          # north corridor
    e1=[1262,395], e2=[1268,470], e3=[1280,560], e4=[1282,668],  # 9호관 corridor
  ),
  edges="w0-w1 w1-w2 w0-n1 n1-n2 n2-e1 e1-e2 e2-e3 e3-e4",
  exits=[
    dict(id="sNW", kind="stairs", at=[634,284], node="w0", label="Stairs at the 6-329 corner"),
    dict(id="sW",  kind="stairs", at=[570,484], node="w1", label="Stairs beside 6-327 (west exit)"),
    dict(id="sSW", kind="stairs", at=[645,710], node="w2", label="Stairs at the 6-325 end"),
    dict(id="sN",  kind="stairs", at=[952,298], node="n1", label="Main stairs between 6-307 and 6-306"),
    dict(id="sNE", kind="stairs", at=[1254,282], node="n2", label="Stairs at the 9-317 corner"),
    dict(id="sE",  kind="stairs", at=[1208,470], node="e2", label="Stairs beside 9-319 (east exit)"),
    dict(id="sSE", kind="stairs", at=[1279,702], node="e4", label="Stairs at the 9-306 end"),
    dict(id="here", kind="sign", at=[632,476], node="w1", label="The sign you photographed (현위치)"),
  ],
  rooms={
    "B6": {**row(["312","311","310","309","308","307"], [763,297], [905,297]),
           **row(["306","305","304","303","302","301"], [990,295], [1131,295]),
           "329":[588,328], "328":[589,364], "327":[591,426], "326":[594,560], "325":[593,652],
           "320":[691,386], "321A":[698,460], "321B":[668,487], "322B":[699,509], "322A":[697,549],
           "323A":[701,593], "323B":[702,632], "324":[699,670]},
    "B9": {"317":[1317,345], "316":[1323,389], "315":[1325,414], "314":[1325,438], "313":[1325,462],
           "312":[1327,487], "311":[1328,510], "310":[1329,535], "309":[1331,560], "308":[1332,583],
           "306":[1335,630], "319":[1212,382], "301":[1225,526], "303":[1229,613]},
  },
)
