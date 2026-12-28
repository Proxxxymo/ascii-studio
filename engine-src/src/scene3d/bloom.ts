import { Pool } from './resources';
const fullscreen = `#version 300 es
out vec2 uv;
void main(){
 uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const glow = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D frame;
uniform float gain,knee;
out vec4 outColor;
vec3 soft(float level){
 vec3 c=textureLod(frame,uv,level).rgb;
 float peak=max(c.r,max(c.g,c.b));
 return c*smoothstep(knee,knee+max(.075,1.954545*knee),peak);
}
void main(){
 float scale=log2(max(1.,float(textureSize(frame,0).y)/720.));
 vec3 spread=soft(scale+2.)*.26+soft(scale+3.5)*.32+soft(scale+5.)*.42;
 outColor=vec4(spread*gain,0.);
}`;
/** Optional screen glow, resolved entirely on GPU. No readPixels in the frame loop. */
export function createBloom(pool: Pool) {
  const g = pool.gl,
    program = pool.program(glow, fullscreen),
    tex = pool.texture();
  let width = 0,
    height = 0;
  return (gain: number, threshold=0.22) => {
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, tex);
    if (width !== g.drawingBufferWidth || height !== g.drawingBufferHeight) {
      width = g.drawingBufferWidth;
      height = g.drawingBufferHeight;
      g.texImage2D(g.TEXTURE_2D, 0, g.RGB, width, height, 0, g.RGB, g.UNSIGNED_BYTE, null);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    }
    g.copyTexSubImage2D(g.TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
    g.generateMipmap(g.TEXTURE_2D);
    program.use();
    g.uniform1i(program.u('frame'), 0);
    g.uniform1f(program.u('gain'), gain);
    g.uniform1f(program.u('knee'), Math.max(0, Math.min(1, threshold)));
    g.disable(g.DEPTH_TEST);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE_MINUS_DST_COLOR, g.ONE);
    g.drawArrays(g.TRIANGLES, 0, 3);
    g.disable(g.BLEND);
    g.enable(g.DEPTH_TEST);
  };
}
