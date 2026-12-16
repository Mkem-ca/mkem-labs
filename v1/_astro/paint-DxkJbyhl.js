(function(){function e({strips:e,cells:t,width:n,height:r,shadowWidth:i,shadowHeight:a,...o}){return o}function t(e,t,n){let r=e.strips?.[t];if(!r)return[n];let i=0;return r.map(e=>{let t=n.slice(i,i+e,n.type);return i+=e,t})}async function n(e){let t=new Uint32Array(e,0,4),n=16,r=r=>{let i=new Uint8Array(e,n,t[r]);return n+=t[r],new Blob([i],{type:`image/webp`})},i=r(0).stream().pipeThrough(new DecompressionStream(`gzip`)),a=await new Response(i).json(),o=r(1),s=t[3]?r(2):void 0;return{sheet:a,color:o,mask:s,shadow:r(s?3:2)}}async function r(e,n){let{sheet:r}=n,i=(t,n)=>{let r=e.createProgram();for(let[i,a]of[[e.VERTEX_SHADER,t],[e.FRAGMENT_SHADER,n]]){let t=e.createShader(i);e.shaderSource(t,a),e.compileShader(t),e.attachShader(r,t),e.deleteShader(t)}if(e.linkProgram(r),!e.getProgramParameter(r,e.LINK_STATUS))throw Error(e.getProgramInfoLog(r));return r},a=i(`#version 300 es
precision highp float;
layout(location=0) in vec4 motion;
layout(location=1) in vec4 pose;
layout(location=2) in vec3 frames;
layout(location=3) in vec3 dyes;
uniform sampler2D crops;
uniform vec2 viewport;
uniform float crowdHeight, leadHeight, boundary, tween;
flat out float star;
uniform highp int shade;
out vec2 local;
out vec2 uv;
out mediump float lighting;
flat out mediump vec3 grade;
uniform vec2 colourTexel,shadowTexel;
flat out vec4 rectA, rectB;
flat out vec4 anchors;
flat out mediump vec3 coat, hair, pants;
flat out mediump vec2 effect;

vec3 unpackRgb(float value) {
  uint n = uint(value);
  return vec3(n >> 16, (n >> 8) & 255u, n & 255u) / 255.;
}
void crop(int id, out vec4 rect, out vec2 anchor) {
  ivec2 at = ivec2((id%256)*4 + shade*2, id/256);
  rect = texelFetch(crops, at, 0);
  anchor = texelFetch(crops, at+ivec2(1,0), 0).xy;
}
void main(){
  star=step(boundary,frames.x);
  float nominal=mix(crowdHeight,leadHeight,star);
  vec2 a,b;
  int base=int(star>.5||frames.z<.5?frames.x:frames.y);
  crop(base,rectA,a);
  if(star>.5)crop(int(frames.y),rectB,b);
  else{rectB=rectA;b=a;}
  anchors=vec4(a,b);
  vec2 lo=min(-a,-b), hi=max(rectA.zw-a,rectB.zw-b);
  vec2 pos=mix(motion.xy,motion.zw,tween);
  if(shade==0) pos.y-=pose.y;
  local=mix(lo,hi,vec2(gl_VertexID & 1,gl_VertexID >> 1));
  vec2 tilted=vec2(local.x-pose.w*local.y,local.y);
  if(pose.z<0.&&shade==0)tilted.y*=1.+.285*pose.z;
  pos+=tilted*(pose.x/nominal)*(shade==1?2.:1.);
  gl_Position=vec4(pos/viewport*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  uv=(rectA.xy+local+a)*(shade==1?shadowTexel:colourTexel);
  effect=vec2(frames.z,pose.z);
  if(shade==1||star>.5)return;
  coat=unpackRgb(dyes.x);
  if(dyes.z<0.){
    coat*=mix(.59,1.,smoothstep(.08,.52,max(coat.r,max(coat.g,coat.b))));
    grade=vec3(-1.,0.,0.);
    return;
  }
  hair=unpackRgb(dyes.y);
  pants=unpackRgb(dyes.z);
  lighting=.42-local.x/nominal*2.23-local.y/nominal*.28;
  grade=vec3(smoothstep(.75,.92,min(coat.r,min(coat.g,coat.b))),smoothstep(.62,.88,coat.b-coat.r)*smoothstep(.45,.7,coat.b-coat.g),smoothstep(.84,.9,min(pants.r,min(pants.g,pants.b))));
  coat=coat*2.-1.;hair=hair*2.-1.;pants=pants*2.-1.;
}`,`#version 300 es
precision highp float;
uniform sampler2D colour, mask, shadows, leadColour, leadShadow;
flat in float star;
uniform highp int shade;
in vec2 local;
in vec2 uv;
in mediump float lighting;
flat in vec4 rectA, rectB;
flat in vec4 anchors;
flat in mediump vec3 coat, hair, pants;
flat in mediump vec2 effect;
flat in mediump vec3 grade;
out vec4 pixel;
vec4 actor(vec4 rect,vec2 anchor){
 vec2 p=local+anchor;
 if(any(lessThan(p,vec2(0.)))||any(greaterThanEqual(p,rect.zw)))return vec4(0.);
 vec2 q=rect.xy+clamp(p,vec2(.5),rect.zw-.5);
 if(shade==1)return vec4(texture(leadShadow,q/vec2(textureSize(leadShadow,0))).r);
 vec4 c=texture(leadColour,q/vec2(textureSize(leadColour,0)));
 return vec4(c.rgb*c.a,c.a);
}
void main(){
 if(star>.5){
   pixel=mix(actor(rectA,anchors.xy),actor(rectB,anchors.zw),effect.x);
   return;
 }
 if(shade==1){
   pixel=vec4(texture(shadows,uv).r);
   return;
 }
 vec2 sampleAt=uv;
 if(effect.y<0.){
   float shin=smoothstep(.56,.86,(local.y+anchors.y)/rectA.w);
   sampleAt.y+=shin*effect.y*.134*rectA.w/float(textureSize(colour,0).y);
 }
 lowp vec4 c=texture(colour,sampleAt);
 if(c.a==0.){pixel=vec4(0.);return;}
 lowp vec3 m=texture(mask,sampleAt).rgb;
 if(grade.x<0.){
   mediump float fold=dot(c.rgb,vec3(.25,.6,.15))-.41;
   mediump vec3 dye=coat*((.99+.55*fold)*(1.-.82*m.g))+.22*fold;
   pixel=vec4(clamp(dye,0.,1.)*c.a,c.a);
   return;
 }
 mediump vec3 rgb=c.rgb*(vec3(1.)+m.r*coat+m.g*hair+m.b*pants);
 mediump float light=clamp(lighting,0.,1.);
 rgb=rgb*(.57+.64*light)+vec3(.79,.85,.91)*max(0.,c.r-.46)*light-.025;
 rgb=mix(rgb,vec3(.96,.966,1.)*(.24+.74*c.r+.2*light),grade.x*min(1.,m.r+.55*m.b));
 if(grade.z>0.)rgb+=grade.x*grade.z*min(1.,m.r+.55*m.b)*(.16-.064*c.r)*vec3(.96,.966,1.);
 rgb+=vec3(.08,.055,.03)*m.g;
 rgb+=grade.y*vec3(.002,.038,.21)*(m.r+.48*m.b+.21);
 pixel=vec4(clamp(rgb*(1.+max(effect.y,0.)),0.,1.)*c.a,c.a);
}`),o=i(`#version 300 es
    out vec2 uv;
    void main(){
      uv=vec2(gl_VertexID & 1,gl_VertexID >> 1);
      gl_Position=vec4(uv*2.-1.,0.,1.);
    }`,`#version 300 es
precision highp float;
uniform sampler2D pool;
in vec2 uv;
out vec4 pixel;
void main(){
  float a=texture(pool,uv).r;
  pixel=vec4(vec3(24.,36.,76.)/255.,1.)*a;
}`),s=[];function c(t,n,r=!0){e.activeTexture(e.TEXTURE0+n);let i=e.createTexture();s.push(i),e.bindTexture(e.TEXTURE_2D,i);let c=r?e.LINEAR:e.NEAREST;e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,c),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,c),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE);let l=t===`pool`?o:a;return e.useProgram(l),e.uniform1i(e.getUniformLocation(l,t),n),i}async function l(n,i,a,o,s,l=r){let u=c(n,i),d=n===`mask`?`mask`:n.toLowerCase().includes(`shadow`)?`shadow`:`color`,f=d===`shadow`,p=f?e.RED:e.RGBA;e.pixelStorei(e.UNPACK_ALIGNMENT,1),e.texStorage2D(e.TEXTURE_2D,1,f?e.R8:e.RGBA8,o,s);let m=0;for(let n of t(l,d,a)){let t=await createImageBitmap(n,{premultiplyAlpha:`none`,colorSpaceConversion:`none`});e.activeTexture(e.TEXTURE0+i),e.bindTexture(e.TEXTURE_2D,u),e.texSubImage2D(e.TEXTURE_2D,0,0,m,p,e.UNSIGNED_BYTE,t),m+=t.height,t.close()}return u}await Promise.all([l(`colour`,1,n.color,r.width,r.height),l(`mask`,2,n.mask,r.width,r.height),l(`shadows`,3,n.shadow,r.shadowWidth,r.shadowHeight)]);let u=c(`pool`,4);function d(t){let n=Math.ceil((r.cells.length+(t?.sheet.cells.length??0))/256),i=new Float32Array(n*1024*4);r.cells.concat(t?.sheet.cells??[]).forEach(({color:e,shadow:t},n)=>{i.set(e,16*n),i.set(t,16*n+8)});let a=c(`crops`,0,!1);return e.texImage2D(e.TEXTURE_2D,0,e.RGBA32F,1024,n,0,e.RGBA,e.FLOAT,i),a}let f=e.createFramebuffer(),p=e.createBuffer(),m=e.createVertexArray();e.bindVertexArray(m),e.bindBuffer(e.ARRAY_BUFFER,p),[4,4,3,3].forEach((t,n)=>{e.enableVertexAttribArray(n),e.vertexAttribPointer(n,t,e.FLOAT,!1,56,[0,4,8,11][n]*4),e.vertexAttribDivisor(n,1)}),e.enable(e.BLEND),e.useProgram(a);let h=t=>e.getUniformLocation(a,t),g=h(`viewport`),_=h(`tween`),v=h(`shade`);e.uniform2f(h(`colourTexel`),1/r.width,1/r.height),e.uniform2f(h(`shadowTexel`),1/r.shadowWidth,1/r.shadowHeight),e.uniform1f(h(`crowdHeight`),r.personHeight);let y=h(`leadHeight`);e.uniform1f(h(`boundary`),r.cells.length);let b=0,x=0,S=0;return{async actor(t){if(!t){let t=d();return()=>{e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,t)}}let{width:n,height:r,shadowWidth:i,shadowHeight:o,personHeight:s}=t.sheet,c=d(t),[u,f]=await Promise.all([l(`leadColour`,5,t.color,n,r,t.sheet),l(`leadShadow`,6,t.shadow,i,o,t.sheet)]);return()=>{e.useProgram(a),e.uniform1f(y,s),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,c),e.activeTexture(e.TEXTURE5),e.bindTexture(e.TEXTURE_2D,u),e.activeTexture(e.TEXTURE6),e.bindTexture(e.TEXTURE_2D,f)}},resize(t,n){b=Math.ceil(e.canvas.width/3),x=Math.ceil(e.canvas.height/3),e.useProgram(a),e.uniform2f(g,t,n),e.bindFramebuffer(e.FRAMEBUFFER,f),e.activeTexture(e.TEXTURE4),e.bindTexture(e.TEXTURE_2D,u),e.texImage2D(e.TEXTURE_2D,0,e.R8,b,x,0,e.RED,e.UNSIGNED_BYTE,null),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,u,0)},draw(t,n,r,i){e.useProgram(a),e.bindVertexArray(m),i&&n&&(S<t.byteLength&&(S=t.byteLength,e.bufferData(e.ARRAY_BUFFER,S,e.DYNAMIC_DRAW)),e.bufferSubData(e.ARRAY_BUFFER,0,t,0,n*14)),e.uniform1f(_,r),e.uniform1i(v,1),e.bindFramebuffer(e.FRAMEBUFFER,f),e.viewport(0,0,b,x),e.clear(e.COLOR_BUFFER_BIT),e.blendEquation(e.MAX),e.drawArraysInstanced(e.TRIANGLE_STRIP,0,4,n),e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,e.canvas.width,e.canvas.height),e.disable(e.BLEND),e.bindVertexArray(null),e.useProgram(o),e.drawArrays(e.TRIANGLE_STRIP,0,4),e.useProgram(a),e.bindVertexArray(m),e.enable(e.BLEND),e.blendEquation(e.FUNC_ADD),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),e.uniform1i(v,0),e.drawArraysInstanced(e.TRIANGLE_STRIP,0,4,n)},destroy(){s.forEach(t=>e.deleteTexture(t)),e.deleteFramebuffer(f),e.deleteBuffer(p),e.deleteVertexArray(m),e.deleteProgram(a),e.deleteProgram(o)}}}let i,a,o,s,c=!1,l=-1,u=0,d=0,f=[],p,m=[],h=new Map,g=new Map,_=new Map,v=({sheet:e,mask:t})=>e.width*e.height*(t?8:4)+e.shadowWidth*e.shadowHeight;async function y(t){c=!t.canvas,i=t.canvas??new OffscreenCanvas(2,2),t.w&&t.h&&(i.width=t.w,i.height=t.h);let o=i.getContext(`webgl2`,{antialias:!1,depth:!1,stencil:!1});if(!o)throw Error(`WebGL2 unavailable`);a=o,i.addEventListener(`webglcontextlost`,()=>self.postMessage({lost:!0})),p=a.getExtension(`EXT_disjoint_timer_query_webgl2`);let l=await n(t.crew);return u=v(l),x=l.sheet.cells.length,self.postMessage({sheet:e(l.sheet)}),s=await r(a,l),s}async function b(t,r){if(!t){let e=await o;return u+=Math.ceil(x/256)*16384,e.actor()}let i=await n(r),a=await(await o).actor(i);return u+=v(i)+Math.ceil((i.sheet.cells.length+x)/256)*16384,self.postMessage({lead:e(i.sheet),url:t}),a}let x=0;function S(){if(!p)return;for(;m.length&&a.getQueryParameter(m[0],a.QUERY_RESULT_AVAILABLE);){let e=m.shift();a.getParameter(p.GPU_DISJOINT_EXT)||f.push(a.getQueryParameter(e,a.QUERY_RESULT)/1e6),a.deleteQuery(e)}if(f.length>600&&f.splice(0,f.length-600),m.length>24)return;let e=a.createQuery();if(e)return a.beginQuery(p.TIME_ELAPSED_EXT,e),m.push(e),e}async function C(e){let{id:t,w:n,h:r,dpr:o,count:m,blend:h,data:v}=e;(l===-1||n!==i.width||r!==i.height)&&(n!==i.width&&(i.width=n),r!==i.height&&(i.height=r),s.resize(n/o,r/o));let y=v?_.get(t):void 0;v&&_.set(t,v),g.get(t)();let b=S();s.draw(_.get(t),m,h,!!v||l!==t),b&&p&&a.endQuery(p.TIME_ELAPSED_EXT),l=t;let x=c?i.transferToImageBitmap():void 0,C=a.fenceSync(a.SYNC_GPU_COMMANDS_COMPLETE,0);if(C){for(a.flush();!a.isContextLost()&&a.clientWaitSync(C,0,0)===a.TIMEOUT_EXPIRED;)await new Promise(e=>setTimeout(e,2));a.deleteSync(C)}let w=d++%15==0,T=w?f.slice().sort((e,t)=>e-t):[],E=w?{mb:(u+Math.ceil(n/3)*Math.ceil(r/3))/1e6,median:T[T.length>>1],p95:T[Math.floor(T.length*.95)]}:void 0,D=[];x&&D.push(x),y&&D.push(y.buffer),self.postMessage({id:t,bitmap:x,stats:E,retired:y},{transfer:D})}self.onmessage=async({data:e})=>{try{e.crew?(o=y(e),await o):e.url===void 0?e.remove?(_.delete(e.id),g.delete(e.id)):await C(e):(h.has(e.url)||h.set(e.url,b(e.url,e.actor)),g.set(e.id,await h.get(e.url)),self.postMessage({ready:e.id}))}catch(e){self.postMessage({error:String(e)})}}})();