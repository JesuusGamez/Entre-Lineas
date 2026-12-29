const sharp = require("sharp");
const path = require("node:path");

async function prepareCelebration() {
  const root = process.cwd();
  const source = path.join(root, "assets/moca/purchase-frames.jpg");
  const output = path.join(root, "public/images/moca");
  const frames = [
    [14,15,508,422], [548,15,509,422], [1080,15,506,422],
    [14,462,489,419], [528,462,470,419], [1021,462,565,419]
  ];
  const layers = [];
  for (let index = 0; index < frames.length; index++) {
    const [left,top,width,height] = frames[index];
    const { data, info } = await sharp(source).extract({ left,top,width,height }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // Replace the frame number with the neighboring dark background.
    for (let y = 0; y < 70; y++) for (let x = 0; x < 72; x++) {
      const blend = Math.min(1, (72-x)/10, (70-y)/10);
      const dest = (y * info.width + x) * 3, sample = (y * info.width + 82) * 3;
      for (let c = 0; c < 3; c++) data[dest+c] = Math.round(data[dest+c]*(1-blend)+data[sample+c]*blend);
    }
    const frame = await sharp(data, { raw: { width:info.width,height:info.height,channels:3 } })
      .resize(520,430,{fit:"fill"}).png().toBuffer();
    layers.push({ input:frame, left:index*520, top:0 });
  }
  await sharp({create:{width:3120,height:430,channels:3,background:"#1b0d11"}})
    .composite(layers).webp({quality:88}).toFile(path.join(output,"moca-purchase.webp"));

  const panel = await sharp(source).extract({left:520,top:455,width:490,height:435}).png().toBuffer();
  const mask = Buffer.from(`<svg width="490" height="435"><path fill="white" d="M307 180 C307 163 320 148 337 143 C351 140 365 149 369 162 C373 176 361 193 349 207 L321 245 Q310 259 291 255 L284 241 Q298 219 302 201 Z"/></svg>`);
  const masked = await sharp(panel).ensureAlpha().composite([{input:mask,blend:"dest-in"}]).png().toBuffer();
  await sharp(masked).extract({left:282,top:138,width:94,height:122})
    .webp({lossless:true}).toFile(path.join(output,"moca-paw.webp"));
}
prepareCelebration().catch(error => { console.error(error); process.exitCode=1; });
