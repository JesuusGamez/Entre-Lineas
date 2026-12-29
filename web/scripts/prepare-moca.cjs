const sharp = require("sharp");
const path = require("node:path");

async function prepareMoca() {
  const base = path.join(process.cwd(), "assets/moca");
  const output = path.join(process.cwd(), "public/images/moca");
  const portrait = await sharp(path.join(base, "portrait.jpg")).resize({ height: 500 }).png().toBuffer();
  const portraitWidth = (await sharp(portrait).metadata()).width;
  const mask = Buffer.from(`<svg width="${portraitWidth}" height="500"><defs><linearGradient id="g"><stop stop-color="white" stop-opacity="0"/><stop offset="0.18" stop-color="white"/><stop offset="1" stop-color="white"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
  const faded = await sharp(portrait).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  const background = Buffer.from(`<svg width="1600" height="500"><defs><linearGradient id="b"><stop stop-color="#100f0d"/><stop offset=".65" stop-color="#18110d"/><stop offset="1" stop-color="#271a12"/></linearGradient></defs><rect width="1600" height="500" fill="url(#b)"/></svg>`);
  await sharp(background).composite([{ input: faded, left: 1600 - portraitWidth, top: 0 }])
    .webp({ quality: 88 }).toFile(path.join(output, "moca-banner.webp"));
}
prepareMoca().catch(error => { console.error(error); process.exitCode = 1; });
