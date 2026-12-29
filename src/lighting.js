import * as T from 'three';

// Painted panorama for roughness-filtered reflections on lacquer, brass and glass.
function panorama(indoor) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  const colors = indoor ? ['#504137','#e4aa66','#684a3b','#301d17'] :
    ['#5386ba','#ffdbac','#615663','#27303c'];
  colors.forEach((c,i) => sky.addColorStop([0,.48,.55,1][i],c));
  ctx.fillStyle = sky;
  ctx.fillRect(0,0,512,256);
  ctx.fillStyle = '#fff5d4';
  for (let i=0; i<8; i++) ctx.fillRect(12+i*64, 68+i%3*9, indoor ? 9 : 24, 45);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.mapping = T.EquirectangularReflectionMapping;
  return texture;
}

export function lighting(renderer, scene, camera) {
  const mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 900;
  const hdr = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
  const outside = panorama(false), inside = panorama(true);
  const fill = new T.HemisphereLight(0xfff3ed, 0x806678, 1.35);
  const sun = new T.DirectionalLight(0xffd49e, 2.35);
  scene.add(fill, sun, sun.target);
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  sun.castShadow = !mobile;
  Object.assign(sun.shadow.camera, { left:-19, right:19, top:19, bottom:-19, near:1, far:90 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.normalBias = .032;
  sun.shadow.bias = -.0003;

  const dome = new T.Mesh(new T.SphereGeometry(160,40,24), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        vec3 c=mix(vec3(1.,.55,.35),vec3(.19,.36,.63),smoothstep(.01,.4,d.y));
        c=mix(c,vec3(.028,.09,.24),smoothstep(.35,.95,d.y));
        float r=distance(d,normalize(vec3(-.43,.21,-1.)));
        c+=vec3(1.,.55,.23)*(.45*exp(-7.*r)+3.*(1.-smoothstep(.054,.057,r)));
        gl_FragColor=vec4(c,1.);
      }`
  }));
  dome.renderOrder = -2;
  scene.add(dome);

  // Two separable quarter-resolution passes keep the bright halo inexpensive.
  const frame = new T.WebGLRenderTarget(1,1,{type:hdr ? T.HalfFloatType : T.UnsignedByteType});
  frame.samples = !mobile && hdr ? Math.min(2,renderer.capabilities.maxSamples) : 0;
  const glow = new T.WebGLRenderTarget(1,1,{type:frame.texture.type, depthBuffer:false});
  const blur = glow.clone();
  const quad = new T.Mesh(new T.PlaneGeometry(2,2));
  const ortho = new T.OrthographicCamera(-1,1,1,-1,0,1);
  const post = new T.Scene();
  post.add(quad);
  const screen = fragmentShader => new T.ShaderMaterial({
    depthWrite:false, depthTest:false,
    uniforms:{ image:{value:frame.texture}, bloom:{value:blur.texture}, stepUV:{value:new T.Vector2()},
      cutoff:{value:hdr ? 1.22 : .83}, first:{value:false} },
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'varying vec2 v; uniform sampler2D image,bloom; uniform vec2 stepUV; uniform float cutoff; uniform bool first;\n'+fragmentShader
  });
  const filter = screen(`
    void main(){
      vec3 sum=vec3(0.);
      for(int i=-4;i<=4;i++){
        float x=float(i);
        vec3 c=texture2D(image,v+x*stepUV).rgb;
        if(first) c*=smoothstep(cutoff,cutoff+.16,dot(c,vec3(.3,.6,.1)));
        sum+=c*(5.-abs(x))*.04;
      }
      gl_FragColor=vec4(sum,1.);
    }`);
  const grade = screen(`
    void main(){
      vec3 c=texture2D(image,v).rgb+.38*texture2D(bloom,v).rgb;
      c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
      float l=dot(c,vec3(.21,.72,.07));
      c=mix(vec3(l),c,1.09)+vec3(.0,.012,.024)*(1.-l)+vec3(.024,.004,-.022)*l;
      c*=1.-.32*dot(v-.5,v-.5);
      gl_FragColor=vec4(clamp(c,0.,1.),1.);
      #include <colorspace_fragment>
    }`);
  function resize() {
    const limit = mobile ? 900000 : 2300000;
    const ratio = Math.min(devicePixelRatio,1.5,Math.sqrt(limit/(innerWidth*innerHeight)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth,innerHeight);
    const {width:w,height:h}=renderer.domElement;
    frame.setSize(w,h);
    glow.setSize(Math.ceil(w/4),Math.ceil(h/4));
    blur.setSize(glow.width,glow.height);
  }
  resize();
  function draw(world,time) {
    const indoor = world.interiorGroup.visible;
    scene.environment = indoor ? inside : outside;
    dome.visible = !indoor;
    dome.position.copy(camera.position);
    if (scene.fog) scene.fog.color.setHex(0xffc59e);
    sun.target.position.set(camera.position.x,0,camera.position.z-4);
    sun.position.copy(sun.target.position).add(indoor ? roomKey : daylight);
    sun.intensity = indoor ? 1.15 : 2.35;
    fill.intensity = indoor ? 1.05 : 1.35;
    world.tick(time);
    renderer.setRenderTarget(frame);
    renderer.render(scene,camera);
    quad.material=filter;
    const u=filter.uniforms;
    u.first.value=true;
    u.image.value=frame.texture;
    u.stepUV.value.set(1/glow.width,0);
    renderer.setRenderTarget(glow);
    renderer.render(post,ortho);
    u.first.value=false;
    u.image.value=glow.texture;
    u.stepUV.value.set(0,1/glow.height);
    renderer.setRenderTarget(blur);
    renderer.render(post,ortho);
    renderer.setRenderTarget(null);
    quad.material=grade;
    renderer.render(post,ortho);
  }
  const daylight = new T.Vector3(-21,24,-25), roomKey = new T.Vector3(-6,30,8);
  return { resize, draw };
}
