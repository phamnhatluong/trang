// 21 landmark giả lập cho từng tư thế (toạ độ ảnh, chưa lật gương)
const MCP = { index: [-0.3, -0.95], middle: [0, -1], ring: [0.25, -0.95], pinky: [0.48, -0.82] };

function finger([x, y], extended) {
  return extended
    ? [[x, y, 0], [x * 1.1, y - 0.42, 0], [x * 1.18, y - 0.7, 0], [x * 1.25, y - 0.96, 0]]
    : [[x, y, 0], [x, y - 0.38, -0.1], [x, y - 0.12, -0.3], [x, y + 0.14, -0.22]];
}

export function hand(pose, { x = 0.5, y = 0.65, size = 0.15, aspect = 4 / 3 } = {}) {
  const up = {
    open: [1, 1, 1, 1], fist: [0, 0, 0, 0], thumbUp: [0, 0, 0, 0], n1: [1, 0, 0, 0], n2: [1, 1, 0, 0], n3: [1, 1, 1, 0], n4: [1, 1, 1, 1], rock: [1, 0, 0, 1], rest: [0, 0, 1, 0],
    pinch: [0, 1, 1, 1]
  }[pose];
  const points = [[0, 0, 0]];
  const thumb = {
    open: [[-0.35, -0.3, 0], [-0.62, -0.55, 0], [-0.82, -0.75, 0], [-1.02, -0.92, 0]],
    fist: [[-0.3, -0.3, 0], [-0.45, -0.6, -0.1], [-0.25, -0.78, -0.25], [0, -0.8, -0.3]],
    thumbUp: [[-0.35, -0.35, 0], [-0.55, -0.75, 0], [-0.6, -1.15, 0], [-0.62, -1.52, 0]],
    pinch: [[-0.35, -0.3, 0], [-0.6, -0.6, -0.1], [-0.65, -0.95, -0.25], [-0.55, -1.25, -0.35]]
  };
  points.push(...(thumb[pose] || thumb.fist));
  Object.values(MCP).forEach((mcp, i) => points.push(...finger(mcp, up[i])));
  if (pose === 'pinch') points.splice(6, 3, [-0.45, -1.3, -0.1], [-0.52, -1.35, -0.25], [-0.55, -1.3, -0.35]);
  return toResult(points.map(([px, py, pz]) => ({ x: x + px * size / aspect, y: y + py * size, z: pz * size / aspect })), size);
}

function toResult(landmarks, size, aspect = 4 / 3) {
  const world = landmarks.map(p => ({ x: (p.x - landmarks[0].x) * aspect * 0.09 / size, y: (p.y - landmarks[0].y) * 0.09 / size, z: p.z * aspect * 0.09 / size }));
  return { landmarks, world };
}

// Hai tay ghép tim: đầu ngón trỏ chạm nhau ở trên, đầu ngón cái chạm nhau ở dưới
export function heartHands() {
  const size = 0.15, aspect = 4 / 3;
  const left = [
    [-1.5, 0.3], [-1.25, 0.35], [-0.9, 0.45], [-0.5, 0.55], [-0.08, 0.6],
    [-1.35, -0.7], [-0.9, -1.0], [-0.45, -0.9], [-0.08, -0.55],
    [-1.4, -0.55], [-0.9, -0.65], [-0.75, -0.35], [-0.8, -0.15],
    [-1.45, -0.35], [-1.0, -0.4], [-0.85, -0.1], [-0.9, 0.05],
    [-1.5, -0.1], [-1.1, -0.15], [-0.95, 0.1], [-1.0, 0.2]
  ];
  return [1, -1].map(side => toResult(left.map(([px, py]) => ({ x: 0.5 + side * px * size / aspect, y: 0.6 + py * size, z: 0 })), size));
}
