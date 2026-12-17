// SPDX-License-Identifier: AGPL-3.0-only
// Both snapshots are already lit. Between taps the fragment shader needs
// two colour reads and one timing sample, regardless of the lamp count.
export function artMix(gl:WebGL2RenderingContext,baseUnit:number,scene:WebGLProgram) {
  const program=gl.createProgram()!;
  function attach(type:number,source:string){
    const shader=gl.createShader(type)!;
    gl.shaderSource(shader,'#version 300 es\n'+source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,`
    out vec2 uv;
    void main() {
      uv=vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position=vec4(uv*2.-1.,0.,1.);
    }`);
  attach(gl.FRAGMENT_SHADER,`
    precision highp float;
    in vec2 uv;
    uniform sampler2D previous, target, ink;
    uniform float phase;
    out vec4 result;
    void main() {
      float arrival=texture(ink,vec2(uv.x,1.-uv.y)).r;
      float delta=phase-arrival;
      vec3 a=texture(previous,uv).rgb, b=texture(target,uv).rgb;
      float wet=1.-smoothstep(0.,.022,abs(delta));
      vec3 paint=mix(a,b,smoothstep(-.012,.012,delta));
      result=vec4(paint+wet*.16*(b-a),1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const phase=gl.getUniformLocation(program,'phase');
  const units=['previous','target','ink'].map((name,i)=>{
    const tex=gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0+baseUnit+i);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program,name),baseUnit+i);
    return tex;
  });
  gl.useProgram(scene);
  let frame=0,progress=0;
  function paint() {
    gl.useProgram(program);
    gl.uniform1f(phase,progress);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.useProgram(scene);
  }
  function stop(){
    cancelAnimationFrame(frame);
    frame=0;
  }
  const {drawingBufferWidth:w,drawingBufferHeight:h}=gl;
  function capture(index:number){
    gl.activeTexture(gl.TEXTURE0+baseUnit+index);
    // The panel context has alpha:false. Android rejects an RGBA copy from RGB.
    gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGB,0,0,w,h,0);
  }
  return {
    stop,
    begin(mask:ImageBitmap,duration:number,swap:()=>void,stroke?:(phase:number)=>void) {
      // The WebGL canvas discards its back buffer. Recreate the exact last
      // visible frame, including an unfinished stroke on repeated taps.
      if(frame)paint();else gl.drawArrays(gl.TRIANGLES,0,3);
      stop();
      capture(0);
      swap();
      capture(1);
      gl.activeTexture(gl.TEXTURE0+baseUnit+2);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,mask);
      let start=0;
      function step(now:number){
        if(!start)start=now;
        const t=Math.min(1,(now-start)/duration);
        progress=t*t*(3-2*t);
        paint();
        stroke?.(progress);
        frame=t===1?0:requestAnimationFrame(step);
      }
      progress=0;
      paint();
      frame=requestAnimationFrame(step);
    },
    dispose(){
      stop();
      units.forEach(tex=>gl.deleteTexture(tex));
      gl.deleteProgram(program);
    },
  };
}
