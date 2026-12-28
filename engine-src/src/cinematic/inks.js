
// RGB of each tile contains three real ink masks. Alpha keeps the normal
// stroke for legacy shaders. No neighboring glyph can leak across the tile.
function opticalAtlas(glyphs) {
  const dst=new Uint8Array(384*384*4);
  const w=32,h=48,n=w*h;
  const temp=new Uint8Array(n),wide=new Uint8Array(n),extra=new Uint8Array(n);
  function expand(source,out) {
    for(let i=0;i<n;i++){
      const col=i%w;
      temp[i]=Math.max(source[i],col?source[i-1]:0,col<w-1?source[i+1]:0);
    }
    for(let i=0;i<n;i++){
      out[i]=Math.max(temp[i],i>=w?temp[i-w]:0,i<n-w?temp[i+w]:0);
    }
  }
  const base=new Uint8Array(n);
  glyphs.forEach((glyph,id)=>{
    const data=glyph.image.data;
    for(let i=0;i<n;i++)base[i]=data[i*4+3];
    expand(base,wide);expand(wide,extra);
    const ox=id%12*w,oy=Math.floor(id/12)*h;
    let mass=0,dx=0,dy=0,cross=0,axis=0,light=0,heavy=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,j=((oy+y)*384+ox+x)*4;
      const ink=base[i],u=(x+.5)/w*2-1,v=1-(y+.5)/h*2;
      dst[j]=dst[j+3]=ink;
      // Preserve margins even at maximum stroke width.
      const border=Math.min(x,w-1-x,y,h-1-y);
      dst[j+1]=border?wide[i]:ink;
      dst[j+2]=border?extra[i]:ink;
      mass+=ink;light+=dst[j+1];heavy+=dst[j+2];
      dx+=u*ink;dy+=v*ink;cross+=u*v*ink;axis+=(u*u-v*v)*ink;
    }
    glyph.coverage=[mass,light,heavy].map(v=>Math.round(v/n));
    glyph.form=[dx,dy,cross*2,axis].map(v=>Math.round(Math.max(0,Math.min(255,128+v/Math.max(1,mass)*240))));
  });
  return dst;
}

export {opticalAtlas};
