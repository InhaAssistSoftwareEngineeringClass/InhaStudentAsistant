# Jungseok Memorial Library (정석학술정보관): escape-plan signs photographed by the team on 2026-12-12.
# The floors are open reading areas without room numbers on the signs, so each floor has areas:
# "2W" = 2nd floor, west reading area; N = by the atrium; E = east; 1L = main lobby.
F = {}
F["LIB-1F"] = dict(
  crop=(25, 280, 1130, 805),
  nodes=dict(ent=[690,670], lob=[667,600], core=[640,420], wJ=[500,640], w=[350,640], e1=[800,600], e2=[990,620]),
  edges="ent-lob lob-core lob-wJ wJ-w lob-e1 e1-e2",
  exits=[
    dict(id="ent", kind="entrance", at=[690,692], node="ent", label="Main entrance"),
    dict(id="lift", kind="lift", at=[632,376], node="core", label="Lifts"),
    dict(id="sW", kind="stairs", at=[320,611], node="w", label="Stairs (west)"),
    dict(id="sE", kind="stairs", at=[996,670], node="e2", label="Stairs (east)"),
  ],
  rooms={"LIB": {"1L":[667,560], "1W":[300,520], "1E":[880,500]}},
)

F["LIB-2F"] = dict(
  crop=(258, 335, 942, 762),
  nodes=dict(h=[529,480], c2=[692,470], d=[588,530], wN=[420,530], eN=[760,530], wS=[350,640], eS=[830,640]),
  edges="h-c2 h-d d-wN d-eN wN-wS eN-eS",
  exits=[
    dict(id="lift", kind="lift", at=[529,430], node="h", label="Lifts"),
    dict(id="here", kind="sign", at=[529,467], node="h", label="The sign you photographed (현위치)"),
    dict(id="sW", kind="stairs", at=[485,397], node="h", label="Main stairs (west of the lifts)"),
    dict(id="sE", kind="stairs", at=[692,393], node="c2", label="Main stairs (east, past the restrooms)"),
    dict(id="sSW", kind="stairs", at=[348,634], node="wS", label="Stairs in the west wing"),
    dict(id="sSE", kind="stairs", at=[829,634], node="eS", label="Stairs in the east wing"),
  ],
  rooms={"LIB": {"2N":[590,550], "2W":[350,600], "2E":[830,600]}},
)

F["LIB-3F"] = dict(
  crop=(178, 475, 940, 878),
  nodes=dict(h=[517,600], c2=[675,600], d=[573,647], wN=[400,650], eN=[750,650], wS=[330,760], eS=[812,760]),
  edges="h-c2 h-d d-wN d-eN wN-wS eN-eS",
  exits=[
    dict(id="lift", kind="lift", at=[517,553], node="h", label="Lifts"),
    dict(id="here", kind="sign", at=[517,587], node="h", label="The sign you photographed (현위치)"),
    dict(id="sW", kind="stairs", at=[479,512], node="h", label="Main stairs (west of the lifts)"),
    dict(id="sE", kind="stairs", at=[675,512], node="c2", label="Main stairs (east, past the restrooms)"),
    dict(id="sSW", kind="stairs", at=[325,753], node="wS", label="Stairs in the west wing"),
    dict(id="sSE", kind="stairs", at=[812,757], node="eS", label="Stairs in the east wing"),
  ],
  rooms={"LIB": {"3N":[575,660], "3W":[330,700], "3E":[800,700]}},
)

F["LIB-4F"] = dict(
  crop=(262, 305, 925, 702),
  nodes=dict(h=[522,435], c2=[679,435], d=[579,476], wN=[420,480], eN=[740,480], wS=[345,590], eS=[807,590]),
  edges="h-c2 h-d d-wN d-eN wN-wS eN-eS",
  exits=[
    dict(id="lift", kind="lift", at=[522,390], node="h", label="Lifts"),
    dict(id="here", kind="sign", at=[522,419], node="h", label="The sign you photographed (현위치)"),
    dict(id="sW", kind="stairs", at=[484,338], node="h", label="Main stairs (west of the lifts)"),
    dict(id="sE", kind="stairs", at=[679,338], node="c2", label="Main stairs (east, past the restrooms)"),
    dict(id="sSW", kind="stairs", at=[345,586], node="wS", label="Stairs in the west wing"),
    dict(id="sSE", kind="stairs", at=[807,581], node="eS", label="Stairs in the east wing"),
  ],
  rooms={"LIB": {"4N":[580,490], "4W":[340,540], "4E":[810,540]}},
)

F["LIB-5F"] = dict(
  crop=(288, 400, 955, 805),
  nodes=dict(h=[559,506], c=[650,506], c3=[770,480], eC=[855,480], eS=[855,640], wJ=[490,506], w=[400,560], wS=[380,670]),
  edges="h-c c-c3 c3-eC eC-eS h-wJ wJ-w w-wS",
  exits=[
    dict(id="lift", kind="lift", at=[559,469], node="h", label="Lifts"),
    dict(id="here", kind="sign", at=[559,500], node="h", label="The sign you photographed (현위치)"),
    dict(id="sW", kind="stairs", at=[507,428], node="wJ", label="Main stairs (west of the lifts)"),
    dict(id="sE", kind="stairs", at=[715,439], node="c3", label="Main stairs (east, past the restrooms)"),
    dict(id="sSW", kind="stairs", at=[378,676], node="wS", label="Stairs in the west wing"),
    dict(id="sSE", kind="stairs", at=[859,669], node="eS", label="Stairs in the east wing"),
  ],
  rooms={"LIB": {"5W":[380,570], "5N":[630,560], "5E":[880,560]}},
)
