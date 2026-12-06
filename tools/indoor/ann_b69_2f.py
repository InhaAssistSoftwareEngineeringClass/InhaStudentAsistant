from ann_b69_3f import row
F = {}
F["B6-B9-2F"] = dict(
  crop=(105, 345, 1062, 862),
  nodes=dict(
    w0=[253,433], w1=[253,586], w2=[253,621], w3=[253,815], wb=[183,621],
    n1=[592,433], n2=[930,433], e1=[930,578], e2=[930,802],
  ),
  edges="w0-w1 w1-w2 w2-w3 w2-wb w0-n1 n1-n2 n2-e1 e1-e2",
  exits=[
    dict(id="ent", kind="entrance", at=[595,462], node="n1", label="Main entrance (ENT) from the plaza"),
    dict(id="sN",  kind="stairs", at=[592,383], node="n1", label="Main stairs between 6-207 and 6-206"),
    dict(id="sNW", kind="stairs", at=[253,372], node="w0", label="Stairs at the 6-229 corner"),
    dict(id="sW",  kind="stairs", at=[183,586], node="wb", label="Stairs beside 6-227A"),
    dict(id="dW",  kind="entrance", at=[133,619], node="wb", label="West door (6호관 side)"),
    dict(id="dP",  kind="entrance", at=[352,584], node="w1", label="Side door to the plaza (by 6-220)"),
    dict(id="sSW", kind="stairs", at=[246,840], node="w3", label="Stairs at the 6-225B end"),
    dict(id="sNE", kind="stairs", at=[942,376], node="n2", label="Stairs at the 9-216 corner"),
    dict(id="sE",  kind="stairs", at=[873,578], node="e1", label="Stairs beside 9-201A (east exit)"),
    dict(id="sSE", kind="stairs", at=[945,830], node="e2", label="Stairs at the 9-206B end"),
    dict(id="here", kind="sign", at=[274,589], node="w1", label="The sign you photographed (현위치)"),
  ],
  rooms={
    "B6": {**row(["212","211","210","209","208","207"], [390,388], [548,388]),
           **row(["206","205","204","203","202","201"], [638,389], [795,389]),
           "229":[200,421], "228":[200,460], "227B":[215,502], "227A":[195,535], "226":[195,712], "225B":[190,782],
           "220":[307,499], "222":[307,645], "223A":[307,705], "223B":[307,747], "224":[304,787]},
    "B9": {"216":[890,412], "214":[1002,445], "217":[883,483], "213":[1000,500], "212":[990,540], "210":[1004,583],
           "209":[978,621], "201A":[887,621], "201B":[887,658], "208B":[1009,682], "208A":[959,705], "203":[885,735],
           "206A":[1009,765], "206B":[955,776]},
  },
)
