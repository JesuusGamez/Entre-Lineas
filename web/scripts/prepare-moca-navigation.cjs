const sharp = require("sharp");
const path = require("node:path");

async function prepareNavigation() {
  const source = path.join(process.cwd(), "assets/moca/navigation-frames.png");
  const output = path.join(process.cwd(), "public/images/moca/moca-navigation.webp");
  const { data, info } = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  if (width !== 1600 || height !== 533) throw new Error("Unexpected frame dimensions");

  // Remove the connected black background while keeping the supplied drawings intact.
  const background = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0, tail = 0;
  function visit(index) {
    if (index < 0 || index >= background.length || background[index]) return;
    const offset = index * 3;
    if (Math.max(data[offset], data[offset+1], data[offset+2]) > 32) return;
    background[index] = 1;
    queue[tail++] = index;
  }
  for (let x = 0; x < width; x++) { visit(x); visit((height-1)*width+x); }
  for (let y = 0; y < height; y++) { visit(y*width); visit(y*width+width-1); }
  while (head < tail) {
    const index = queue[head++], x = index % width;
    if (x > 0) visit(index-1);
    if (x < width-1) visit(index+1);
    visit(index-width); visit(index+width);
  }
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < background.length; i++) {
    rgba[i*4] = data[i*3]; rgba[i*4+1] = data[i*3+1]; rgba[i*4+2] = data[i*3+2];
    rgba[i*4+3] = background[i] ? 0 : 255;
  }
  const ranges = [[12,245],[254,482],[485,711],[725,937],[938,1108],[1085,1220],[1225,1400],[1402,1598]];
  const layers = [];
  for (let frame = 0; frame < ranges.length; frame++) {
    const [start,end] = ranges[frame];
    const framePixels = Buffer.from(rgba);
    if (frame === 4 || frame === 5) {
      const seamPoints = [[100,1088],[190,1088],[250,1088],[285,1094],[315,1100],[340,1095],[390,1090],[420,1090]];
      for (let y = 100; y < 420; y++) {
        let segment = 0;
        while (segment < seamPoints.length-2 && y > seamPoints[segment+1][0]) segment++;
        const [y0,x0] = seamPoints[segment], [y1,x1] = seamPoints[segment+1];
        const seam = x0 + (x1-x0)*(y-y0)/(y1-y0);
        for (let x = start; x < end; x++) {
          if ((frame === 4 && x >= seam) || (frame === 5 && x < seam)) framePixels[(y*width+x)*4+3] = 0;
        }
      }
    }
    const crop = await sharp(framePixels,{raw:{width,height,channels:4}})
      .extract({left:start,top:100,width:end-start,height:320}).png().toBuffer();
    layers.push({input:crop,left:frame*280+Math.floor((280-(end-start))/2),top:0});
  }
  await sharp({create:{width:2240,height:320,channels:4,background:"#00000000"}})
    .composite(layers).webp({lossless:true,effort:6}).toFile(output);
}
prepareNavigation().catch(error => { console.error(error); process.exitCode = 1; });
