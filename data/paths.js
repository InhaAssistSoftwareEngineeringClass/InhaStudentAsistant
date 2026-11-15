/*
 * InhaAssist campus walkways — drawn by the team with tools/draw-paths.html.
 *
 * nodes: points on walkways { id, lat, lng }
 * edges: walkable straight segments between two nodes [idA, idB]
 *
 * Empty until the team draws the paths. While empty, the app shows a straight
 * dashed line and says that campus paths have not been added yet.
 */
(function (root) {
  var PATHS = { nodes: [], edges: [] };

  if (typeof module !== "undefined" && module.exports) module.exports = PATHS;
  else root.INHA_PATHS = PATHS;
})(this);
