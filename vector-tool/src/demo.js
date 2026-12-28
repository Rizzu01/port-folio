// Original five-ink landscape used as the editable first-run sample.
export function demo() {
  const canvas = document.createElement("canvas");
  canvas.width = 540;
  canvas.height = 380;
  const c = canvas.getContext("2d");
  function polygon(color, points) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(...points[0]);
    for (const point of points.slice(1)) c.lineTo(...point);
    c.closePath();
    c.fill();
  }
  c.fillStyle = "#f7e4b6";
  c.fillRect(0, 0, 540, 380);
  c.fillStyle = "#e77943";
  c.beginPath();
  c.arc(340, 113, 53, 0, Math.PI * 2);
  c.fill();
  polygon("#b6bf92", [
    [0, 218],
    [80, 162],
    [128, 181],
    [243, 79],
    [339, 174],
    [378, 154],
    [540, 222],
    [540, 380],
    [0, 380],
  ]);
  polygon("#5a836b", [
    [0, 253],
    [58, 225],
    [127, 242],
    [257, 132],
    [291, 173],
    [328, 194],
    [366, 170],
    [439, 220],
    [540, 201],
    [540, 380],
    [0, 380],
  ]);
  polygon("#254d40", [
    [0, 283],
    [80, 268],
    [123, 283],
    [212, 236],
    [262, 215],
    [335, 227],
    [395, 200],
    [440, 207],
    [540, 179],
    [540, 380],
    [0, 380],
  ]);
  polygon("#b6bf92", [
    [273, 220],
    [248, 238],
    [249, 245],
    [291, 252],
    [303, 263],
    [272, 278],
    [219, 291],
    [227, 302],
    [346, 324],
    [381, 342],
    [374, 380],
    [270, 380],
    [312, 349],
    [301, 341],
    [203, 319],
    [182, 305],
    [188, 290],
    [220, 276],
    [264, 261],
    [237, 253],
    [229, 244],
    [241, 233],
  ]);
  for (const [x, y, s] of [
    [18, 329, 1.25],
    [55, 301, 0.83],
    [105, 343, 1.17],
    [473, 299, 0.76],
    [501, 321, 1.04],
    [530, 290, 0.92],
  ]) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    polygon("#153a31", [
      [-4, 8],
      [-4, -8],
      [-25, -8],
      [-13, -27],
      [-22, -27],
      [-10, -47],
      [-17, -47],
      [0, -79],
      [17, -47],
      [10, -47],
      [22, -27],
      [13, -27],
      [25, -8],
      [4, -8],
      [4, 8],
    ]);
    c.restore();
  }
  return canvas;
}
