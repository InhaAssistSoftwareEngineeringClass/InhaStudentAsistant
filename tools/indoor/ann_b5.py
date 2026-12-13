# Building #5 (5호관). Rooms of the South wing (5남관) are "S" + number, as on the faculty pages ("5S116").
# B5-1F: the College of Humanities' "5호관 1층 구조도" board (2024), a plan of the South wing's 1st floor.
F = {}
F["B5-1F"] = dict(
  crop=(243, 384, 838, 656),
  nodes=dict(w=[262,519], a=[345,519], c=[632,519], e=[829,519]),
  edges="w-a a-c c-e",
  exits=[
    dict(id="sW", kind="stairs", at=[345,510], node="a", label="Stairs at the west end (near S131)"),
    dict(id="sC", kind="stairs", at=[632,466], node="c", label="Central stairs (중앙계단, between S125 and the restrooms)"),
    dict(id="here", kind="sign", at=[632,507], node="c", label="The board you photographed (현재 위치)"),
    dict(id="west", kind="door", at=[255,519], node="w", label="Corridor to the West wing (5서)"),
    dict(id="east", kind="door", at=[833,519], node="e", label="Corridor to the East wing (5동)"),
  ],
  rooms={"B5": {"S137":[295,440], "S135C":[311,440], "S135B":[326,440], "S135A":[340,440], "S131":[361,437],
                "S172":[411,440], "S171":[431,440], "S170":[450,440], "S169":[466,440], "S168":[483,440],
                "S167":[500,440], "S166":[516,440], "S165":[532,440], "S164":[547,440], "S163":[564,440],
                "S162":[580,440], "S126":[623,425], "S125":[639,425], "S156":[699,440], "S155":[722,440],
                "S154":[745,440], "S153":[767,440], "S152":[790,440], "S151":[812,440],
                "S145":[272,502], "S144":[272,541],
                "S143":[293,600], "S142":[309,600], "S140":[324,600], "S138":[339,600], "S136":[353,600],
                "S132":[368,600], "S124":[412,600], "S123":[432,600], "S122":[453,600], "S121":[475,600],
                "S120":[496,600], "S119":[518,600], "S118":[539,600], "S117":[562,600], "S116":[584,600],
                "S115":[605,600], "S110":[658,600], "S109":[676,600], "S108":[694,600], "S107":[712,600],
                "S106":[729,600], "S105":[747,600], "S104":[765,600], "S103":[783,600], "S102":[801,600],
                "S101":[819,600]}},
  missing={"B5": "S112, S112A, S125B and S130 are in the board's list but not on its plan"},
)

# B5S-3F: escape-plan sign of the South wing's 3rd floor. The plan also shows the first rooms of the
# West wing (upper left) and the East wing (upper right); only South-wing rooms are listed here.
F["B5S-3F"] = dict(
  crop=(298, 468, 1036, 672),
  nodes=dict(wS=[335,651], wJ=[335,615], wN=[335,545], wN2=[362,545], wTop=[362,490],
             m1=[597,615], m2=[790,615], eJ=[975,615], eN=[975,482], eX=[1012,615]),
  edges="wS-wJ wJ-wN wN-wN2 wN2-wTop wJ-m1 m1-m2 m2-eJ eJ-eN eJ-eX",
  exits=[
    dict(id="sW", kind="stairs", at=[357,557], node="wN2", label="Stairs at the west corner (near S347)"),
    dict(id="sM", kind="stairs", at=[597,628], node="m1", label="Stairs next to S324"),
    dict(id="sC", kind="stairs", at=[811,597], node="m2", label="Stairs next to the sign (between S361 and S357)"),
    dict(id="here", kind="sign", at=[790,606], node="m2", label="The sign you photographed (현위치)"),
    dict(id="exitE", kind="door", at=[1017,614], node="eX", label="Exit at the east end"),
    dict(id="west", kind="door", at=[362,482], node="wTop", label="Corridor to the West wing (5서)"),
    dict(id="east", kind="door", at=[975,476], node="eN", label="Corridor to the East wing (5동)"),
  ],
  rooms={"B5": {"S342":[320,661], "S343":[316,647], "S344":[316,634], "S345":[317,619], "S346":[317,601], "S347":[318,583],
                "S332":[371,645], "S331":[435,645], "S330B":[483,645], "S330A":[516,646], "S333":[401,592], "S334":[453,592],
                "S335":[502,592], "S372":[564,586], "S371":[581,586], "S370":[597,586], "S369":[612,586], "S368":[628,586],
                "S367":[644,586], "S366":[660,586], "S365":[676,585], "S364":[693,585], "S363":[708,585], "S362":[725,585],
                "S361":[751,591], "S357":[841,590], "S354":[879,581], "S353":[908,581], "S352":[930,580], "S351":[953,580],
                "S324":[612,651], "S323":[629,651], "S322":[645,651], "S321":[661,651], "S319":[686,650], "S318":[710,650],
                "S317":[726,650], "S315":[750,650], "S309":[849,648], "S308":[873,647], "S307":[890,647], "S305":[915,647],
                "S304":[940,647], "S303":[957,647], "S302":[973,647], "S301":[990,647]}},
)
