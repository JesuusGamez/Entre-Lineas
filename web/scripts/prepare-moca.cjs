const sharp = require("sharp");
const path = require("node:path");

async function prepareMoca() {
  const base = path.join(process.cwd(), "assets/moca");
  const output = path.join(process.cwd(), "public/images/moca");
  const { data, info } = await sharp(path.join(base, "movement.jpg")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  if (width !== 1600 || height !== 533) throw new Error("Unexpected sprite dimensions");
  // Remove only the dark background connected to the outer edges.
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0, tail = 0;
  const visit = (i) => {
    if (i < 0 || i >= visited.length || visited[i]) return;
    const offset = i * 3;
    if (Math.max(data[offset], data[offset + 1], data[offset + 2]) > 38) return;
    visited[i] = 1; queue[tail++] = i;
  };
  for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
  while (head < tail) {
    const i = queue[head++], x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    visit(i - width); visit(i + width);
  }
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < visited.length; i++) {
    rgba[i * 4] = data[i * 3]; rgba[i * 4 + 1] = data[i * 3 + 1];
    rgba[i * 4 + 2] = data[i * 3 + 2]; rgba[i * 4 + 3] = visited[i] ? 0 : 255;
  }
  const ranges = [[0,260],[270,505],[510,785],[800,1060],[1070,1325],[1330,1600]];
  const layers = [];
  for (let frame = 0; frame < ranges.length; frame++) {
    const [start, end] = ranges[frame];
    const crop = await sharp(rgba, { raw: { width, height, channels: 4 } })
      .extract({ left: start, top: 95, width: end - start, height: 320 }).png().toBuffer();
    layers.push({ input: crop, left: frame * 280 + Math.floor((280 - (end - start)) / 2), top: 0 });
  }
  await sharp({ create: { width: 1680, height: 320, channels: 4, background: "#00000000" } })
    .composite(layers).webp({ lossless: true, effort: 6 }).toFile(path.join(output, "moca-motion.webp"));

  const portrait = await sharp(path.join(base, "portrait.jpg")).resize({ height: 500 }).png().toBuffer();
  const portraitWidth = (await sharp(portrait).metadata()).width;
  const mask = Buffer.from(`<svg width="${portraitWidth}" height="500"><defs><linearGradient id="g"><stop stop-color="white" stop-opacity="0"/><stop offset="0.18" stop-color="white"/><stop offset="1" stop-color="white"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
  const faded = await sharp(portrait).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  const background = Buffer.from(`<svg width="1600" height="500"><defs><linearGradient id="b"><stop stop-color="#100f0d"/><stop offset=".65" stop-color="#18110d"/><stop offset="1" stop-color="#271a12"/></linearGradient></defs><rect width="1600" height="500" fill="url(#b)"/></svg>`);
  await sharp(background).composite([{ input: faded, left: 1600 - portraitWidth, top: 0 }])
    .webp({ quality: 88 }).toFile(path.join(output, "moca-banner.webp"));
}
prepareMoca().catch(error => { console.error(error); process.exitCode = 1; });
