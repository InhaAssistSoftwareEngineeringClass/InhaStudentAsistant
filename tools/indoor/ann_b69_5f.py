from ann_b69_3f import row
F = {}
F["B6-B9-5F"] = dict(
  crop=(512, 212, 1308, 668),
  nodes=dict(w0=[621,293], w1=[621,423], w2=[621,625], n1=[910,298], n2=[1190,300], e1=[1193,428], e2=[1200,614]),
  edges="w0-w1 w1-w2 w0-n1 n1-n2 n2-e1 e1-e2",
  exits=[
    dict(id="sNW", kind="stairs", at=[619,240], node="w0", label="Stairs at the 6-529 corner"),
    dict(id="sW",  kind="stairs", at=[553,423], node="w1", label="Stairs beside 6-527 (west exit)"),
    dict(id="sSW", kind="stairs", at=[621,647], node="w2", label="Stairs at the 6-525 end"),
    dict(id="sN",  kind="stairs", at=[910,252], node="n1", label="Main stairs between 6-507 and 6-506"),
    dict(id="sNE", kind="stairs", at=[1196,252], node="n2", label="Stairs at the 9-516 corner"),
    dict(id="sE",  kind="stairs", at=[1143,428], node="e1", label="Stairs beside 9-501 (east exit)"),
    dict(id="sSE", kind="stairs", at=[1208,637], node="e2", label="Stairs at the 9-507 end"),
    dict(id="here", kind="sign", at=[605,421], node="w1", label="The sign you photographed (현위치)"),
  ],
  rooms={
    "B6": {**row(["512","511","510","509","508","507"], [737,257], [869,257]),
           **row(["506","505","504","503","502","501"], [950,261], [1078,261]),
           "529":[569,281], "528":[575,320], "527":[575,372], "526":[577,497], "525":[573,583],
           "520":[669,336], "521":[671,406], "522":[673,479], "523A":[675,526], "523B":[675,548], "523C":[675,573], "524":[673,602]},
    "B9": {"519":[1148,309], "520":[1149,332], "521":[1149,358], "501":[1152,456], "502":[1154,480], "503":[1154,499],
           "504":[1155,526], "505":[1156,546], "506":[1156,570], "507":[1158,598],
           "516":[1240,312], "514":[1240,380], "512":[1246,446], "511":[1246,495], "510":[1247,529], "508":[1254,587]},
  },
)
