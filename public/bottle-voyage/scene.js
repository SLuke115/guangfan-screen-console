(function(){
'use strict';
const $=id=>document.getElementById(id), T=THREE, PI=Math.PI, TAU=PI*2;
const query=new URLSearchParams(location.search), english=query.get('lang')==='en';
const copy=(zh,en)=>english?en:zh;
const labels={
 pause:copy('暂停','Pause'),
 resume:copy('继续','Resume'),
 soundOn:copy('声音：开启','Sound on'),
 soundOff:copy('声音：关闭','Sound off'),
 chapters:copy(
  ['01 / 珊瑚湾启航','02 / 风暴中的微光','03 / 灯塔引航','04 / 雨后归港'],
  ['01 / Departing Coral Bay','02 / A Glimmer in the Storm','03 / Guided by the Lighthouse','04 / Home After the Rain'],
 ),
 explore:copy(
  ['晴天 · 自由探索','海风 · 自由探索','雨中 · 自由探索','雷暴 · 自由探索'],
  ['Clear skies · Free exploration','Sea breeze · Free exploration','Rain · Free exploration','Thunderstorm · Free exploration'],
 ),
};
if(english){
 document.documentElement.lang='en';
 document.title='The Amber Passage';
 $('art').setAttribute('aria-label','Interactive ship-in-a-bottle scene');
 $('controls').setAttribute('aria-label','Scene controls');
 const controls={
  cinema:'Cinema · 26s',
  stopping:'Exit film',
  pause:labels.pause,
  reset:'Reset view',
  fullscreen:'Full screen',
  sound:labels.soundOff,
  'sea-label':'Sea conditions',
  'night-label':'Day and night',
 };
 for(const [id,text] of Object.entries(controls))$(id).textContent=text;
 const weather=$('weather');
 weather.setAttribute('aria-label','Weather');
 ['Clear','Windy','Rain','Thunderstorm'].forEach((name,index)=>{weather.options[index].textContent=name;});
 document.querySelector('.tips').textContent='Drag to orbit · Right-drag to pan · Scroll to zoom · Esc to exit the film';
 document.querySelector('footer .title').textContent=document.title;
 document.querySelector('footer .subtitle').textContent='';
}
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t, smooth=(a,b,x)=>{const p=clamp((x-a)/(b-a));return p*p*(3-2*p)};
const C={cream:0xf5ead8,mint:0x67c9b7,coral:0xe97867,lavender:0xa69acb,plum:0x252542,amber:0xffc975};
let seed=190721;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const art=$('art');
let livePreview=false;
const artSize=()=>({width:Math.max(1,art.clientWidth),height:Math.max(1,art.clientHeight)});
const initialSize=artSize();
const scene=new T.Scene(), camera=new T.PerspectiveCamera(33,initialSize.width/initialSize.height,.1,180);
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(initialSize.width,initialSize.height);renderer.setClearColor(0,0);
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
art.appendChild(renderer.domElement);renderer.domElement.setAttribute('aria-label',copy('可交互的瓶中帆船三维场景','Interactive 3D ship-in-a-bottle scene'));
const hemi=new T.HemisphereLight(0xfff4dc,0x667e87,2.2);scene.add(hemi);
const sun=new T.DirectionalLight(0xffdfb5,3.7);sun.position.set(-7,14,10);sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);Object.assign(sun.shadow.camera,{left:-7,right:7,top:15,bottom:-2,near:.5,far:40});sun.shadow.bias=-.00025;sun.shadow.normalBias=.035;scene.add(sun);
const fill=new T.DirectionalLight(0xb6e9e2,1.6);fill.position.set(6,8,-6);scene.add(fill);
const lightningLight=new T.PointLight(0xdfeaff,0,30,1);lightningLight.position.set(0,8,0);scene.add(lightningLight);
const amberLight=new T.PointLight(C.amber,0,9,1.6);amberLight.position.set(2.7,6.8,-1.3);scene.add(amberLight);
const mat=(color,more={})=>new T.MeshStandardMaterial({color,roughness:.7,metalness:.05,...more});
function mesh(g,m,parent=scene,x=0,y=0,z=0){let o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o}
function boxes(parent,items,options={}){
 const im=new T.InstancedMesh(new T.BoxGeometry(1,1,1),mat(0xffffff,options),items.length),dummy=new T.Object3D(),color=new T.Color();
 items.forEach((b,i)=>{dummy.position.set(b[0],b[1],b[2]);dummy.scale.set(b[3],b[4],b[5]);dummy.rotation.set(0,b[7]||0,0);dummy.updateMatrix();im.setMatrixAt(i,dummy.matrix);im.setColorAt(i,color.set(b[6]));});
 im.castShadow=true;im.receiveShadow=true;im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;parent.add(im);return im;
}
function tube(points,radius,color,parent=scene,opacity=1){const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));return mesh(new T.TubeGeometry(curve,Math.max(10,points.length*6),radius,6,false),mat(color,{transparent:opacity<1,opacity,roughness:.32}),parent)}
function ring(y,r,rz,color,opacity=.35,width=.018){let p=[];for(let i=0;i<=96;i++){const a=i/96*TAU;p.push([Math.cos(a)*r,y,Math.sin(a)*rz])}return tube(p,width,color,scene,opacity)}
const world=new T.Group();scene.add(world);
// A ceramic exhibit plinth, with an inset copper band and soft contact shadow.
const plinth=mesh(new T.CylinderGeometry(5.0,5.2,.36,96),mat(0xaaa2bb,{roughness:.3,metalness:.18}),world,0,.05,0);plinth.scale.z=.81;plinth.receiveShadow=true;
let p2=mesh(new T.CylinderGeometry(4.78,4.9,.17,96),mat(0xe7c7a4,{metalness:.45,roughness:.35}),world,0,.30,0);p2.scale.z=.81;
let p3=mesh(new T.CylinderGeometry(4.65,4.65,.14,96),mat(0xe9dbcd,{roughness:.26}),world,0,.45,0);p3.scale.z=.81;p3.receiveShadow=true;
const contactCanvas=document.createElement('canvas');contactCanvas.width=contactCanvas.height=128;const ctx=contactCanvas.getContext('2d'),grad=ctx.createRadialGradient(64,64,10,64,64,63);grad.addColorStop(0,'rgba(38,47,56,.29)');grad.addColorStop(.72,'rgba(38,47,56,.10)');grad.addColorStop(1,'rgba(38,47,56,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
const contact=mesh(new T.PlaneGeometry(15,12),new T.MeshBasicMaterial({map:new T.CanvasTexture(contactCanvas),transparent:true,depthWrite:false}),scene,0,-.15,0);contact.rotation.x=-PI/2;
// Seabed: a shallow sand dish that stays visible below the translucent sea.
const floor=mesh(new T.CylinderGeometry(3.94,3.83,.20,96),mat(0xdcc9a2,{roughness:.9}),world,0,1.12,0);floor.scale.z=.80;floor.receiveShadow=true;
const seabed=[];for(let i=0;i<330;i++){let a=random()*TAU,r=Math.sqrt(random())*3.8,x=Math.cos(a)*r,z=Math.sin(a)*r*.79;seabed.push([x,1.235+random()*.06,z,.06+random()*.16,.025+random()*.035,.06+random()*.18,[0xe9d8ab,0xf2e4c8,0xa9bdb0,0xc2b5b8][i%4],random()*TAU])}boxes(world,seabed,{roughness:1});
// Surface-only voxel meshing culls every interior face of the rock formations.
function voxelRock(cx,cz,shape,colorA,colorB){
 const s=.15,n=17,ny=31,occupied=new Set(),key=(i,j,k)=>i+','+j+','+k;
 for(let i=-n;i<=n;i++)for(let k=-n;k<=n;k++)for(let j=0;j<ny;j++)if(shape(i*s,j*s,k*s))occupied.add(key(i,j,k));
 const vertices=[],normals=[],colors=[],faces=[[[1,0,0],[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]],[[-1,0,0],[[0,0,1],[0,1,1],[0,1,0],[0,0,0]]],[[0,1,0],[[0,1,1],[1,1,1],[1,1,0],[0,1,0]]],[[0,-1,0],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]],[[0,0,1],[[1,0,1],[1,1,1],[0,1,1],[0,0,1]]],[[0,0,-1],[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]]];
 const ca=new T.Color(colorA),cb=new T.Color(colorB);
 for(const item of occupied){let [i,j,k]=item.split(',').map(Number);for(const [normal,corners] of faces){if(occupied.has(key(i+normal[0],j+normal[1],k+normal[2])))continue;let shade=((i*13+j*7+k*17)%19+19)%19/19,col=ca.clone().lerp(cb,shade*.6);for(const v of [0,1,2,0,2,3]){let c=corners[v];vertices.push(cx+(i+c[0]-.5)*s,1.15+(j+c[1])*s,cz+(k+c[2]-.5)*s);normals.push(...normal);colors.push(col.r,col.g,col.b)}}}
 const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geom.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));const rock=mesh(geom,new T.MeshStandardMaterial({vertexColors:true,roughness:.87}),world);rock.castShadow=true;rock.receiveShadow=true;return rock;
}
// Coral Arch: twin columns joined above the water, open all the way through.
voxelRock(-2.48,-1.26,(x,y,z)=>{let breadth=.75-.025*y+Math.sin(y*3+x)*.07;return Math.abs(z)<breadth*.58&&Math.abs(x)<.95&&y<3.50-.30*x*x&&(Math.abs(x)>.52+.03*Math.sin(y*2)||y>3.16-.35*x*x||y<.65)},0xa19ac0,0xe1b39c);
// Lighthouse island has a low broad silhouette, contrasting with the arch.
voxelRock(2.56,-1.28,(x,y,z)=>{let r=1.04-y*.19;return (x*x+z*z/.72)<r*r&&y<2.7+.16*Math.cos(x*3)*Math.cos(z*4)},0x8ab6ae,0xc3b7ae);
const islandDetails=[];for(let i=0;i<45;i++){let a=i*2.399,r=.3+(i%4)*.15;islandDetails.push([2.55+Math.cos(a)*r,3.88+random()*.14,-1.27+Math.sin(a)*r*.67,.13,.07,.14,[0xe9d8a5,0x88c3a1,0x659b8b][i%3]])}boxes(world,islandDetails);
// Voxel lighthouse with stripework, windows, handrail, copper roof and a lamp.
const tower=new T.Group();tower.position.set(2.60,3.98,-1.30);world.add(tower);const tb=[];
for(let y=0;y<1.87;y+=.09)for(let x=-.45;x<=.45;x+=.09)for(let z=-.45;z<=.45;z+=.09){let r=.40-y*.045;if(x*x+z*z<r*r&&x*x+z*z>(r-.13)**2){let window=(y>.78&&y<1.10&&z>.21&&Math.abs(x)<.11);tb.push([x,y,z,.09,.09,.09,window?0x2f5261:(Math.floor(y/.39)%2?C.coral:C.cream)])}}
for(let x=-.48;x<=.49;x+=.1)for(let z=-.48;z<=.49;z+=.1)if(x*x+z*z<.25)tb.push([x,1.91,z,.1,.12,.1,C.cream]);
for(let a=0;a<TAU;a+=TAU/12){let x=Math.cos(a)*.43,z=Math.sin(a)*.43;tb.push([x,2.16,z,.045,.4,.045,0x3c625f])}
for(let y=0;y<.50;y+=.085){let r=.56-y*.85;for(let x=-r;x<r;x+=.085)for(let z=-r;z<r;z+=.085)if(x*x+z*z<r*r)tb.push([x,2.56+y,z,.085,.085,.085,C.mint]);}boxes(tower,tb,{roughness:.63});
let lens=mesh(new T.CylinderGeometry(.27,.27,.40,12),mat(0xffeac0,{emissive:C.amber,emissiveIntensity:2.5,roughness:.15,metalness:.2}),tower,0,2.24,0);
let roofBall=mesh(new T.SphereGeometry(.09,12,8),mat(C.amber,{metalness:.7,roughness:.2}),tower,0,3.1,0);
// Short dock and mooring bollards mark the destination without entering the lane.
const dock=[];for(let i=0;i<12;i++)dock.push([1.60+i*.10,3.74,-.28,.09,.10,.62,i%2?0xc69e7f:0xd8b894]);for(let x of[1.65,2.55])for(let z of[-.52,-.05])dock.push([x,3.44,z,.09,.72,.09,0x857c70]);boxes(world,dock);
// Underwater coral gardens, sea fans, shells and a tiny long-lost anchor.
const coral=[];for(let i=0;i<42;i++){let a=random()*TAU,r=2.1+random()*1.5,x=Math.cos(a)*r,z=Math.sin(a)*r*.77;let color=[C.coral,0xe9b29e,C.lavender,C.mint,0xb9ce8a][i%5],h=.17+random()*.43;for(let k=0;k<Math.floor(h/.08);k++){coral.push([x,1.27+k*.08,z,.065,.085,.07,color]);if(k>1&&k%2===0)coral.push([x+.07*(k%3-1),1.27+k*.08,z+.07,.18,.06,.07,color]);}}
for(let i=0;i<45;i++){let a=i*2.39,r=2.2+random()*1.4,x=Math.cos(a)*r,z=Math.sin(a)*r*.79;for(let k=0;k<5;k++)coral.push([x+Math.sin(k*.9+i)*.05,1.3+k*.10,z,.035,.10,.025,0x6dafa0]);}boxes(world,coral,{roughness:.8});
tube([[-1.6,1.32,1.9],[-1.6,1.57,1.9]],.025,0x686d83,world);tube([[-1.8,1.36,1.9],[-1.72,1.28,1.9],[-1.6,1.30,1.9],[-1.47,1.28,1.9],[-1.4,1.36,1.9]],.028,0x686d83,world);
const fishCount=32,fish=new T.InstancedMesh(new T.BoxGeometry(.16,.065,.05),mat(0xffffff,{roughness:.45,metalness:.12}),fishCount),tails=new T.InstancedMesh(new T.ConeGeometry(.07,.1,3),mat(0xf2c68c),fishCount);world.add(fish,tails);let temp=new T.Object3D();for(let i=0;i<fishCount;i++)fish.setColorAt(i,new T.Color([C.coral,C.amber,0xd6dce4,C.mint][i%4]));
// Wave tiles: the 0.12 unit voxels are 0.30 of a 0.40 unit layout cell.
const WATER=3.60,waterTiles=[];for(let x=-3.96;x<=3.96;x+=.12)for(let z=-3.12;z<=3.12;z+=.12)if(x*x/15.5+z*z/9.5<1)waterTiles.push([x,z]);
const waveGLSL=`float wave(vec2 p,float t,float a){return a*(.55*sin(p.x*2.0+p.y*.9-t*1.75)+.27*sin(p.x*3.6-p.y*2.0+t*2.1)+.18*sin(p.x*6.1+p.y*4.3-t*2.8));}`;
const waterUniforms={time:{value:0},amplitude:{value:.1},night:{value:0},flash:{value:0},water:{value:WATER},boat:{value:new T.Vector2(0,1)}};
const waterMat=new T.ShaderMaterial({uniforms:waterUniforms,transparent:true,depthWrite:false,side:T.FrontSide,vertexShader:`${waveGLSL}
uniform float time,amplitude,water;varying vec3 vP,vN;varying float crest;void main(){vec3 pos=(instanceMatrix*vec4(position,1.)).xyz;float h=wave(pos.xz,time,amplitude);pos.y+=water+h;crest=h/amplitude;vP=pos;vN=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);}`,fragmentShader:`uniform float night,flash,time;uniform vec2 boat;varying vec3 vP,vN;varying float crest;void main(){vec3 day=mix(vec3(.10,.48,.49),vec3(.43,.81,.73),clamp(.48+crest*.28+vN.y*.18,0.,1.));vec3 dark=mix(vec3(.075,.16,.27),vec3(.22,.46,.49),clamp(.5+crest*.25,0.,1.));vec3 col=mix(day,dark,night);float fleck=pow(max(0.,crest),5.);col+=vec3(.55,.56,.43)*fleck*.45;float glow=exp(-pow((vP.x-2.3)*.8,2.)-pow((vP.z+1.0)*1.6,2.))*.18*night;col+=vec3(1.,.55,.19)*glow;col+=vec3(.60,.65,.7)*flash;float alpha=mix(.54,.65,night);if(vN.y<.2){col*=.76;alpha=.45;}gl_FragColor=vec4(col,alpha);}`});
const surface=new T.InstancedMesh(new T.BoxGeometry(.119,.055,.119),waterMat,waterTiles.length);waterTiles.forEach((p,i)=>{temp.position.set(p[0],0,p[1]);temp.scale.set(1,1,1);temp.rotation.set(0,0,0);temp.updateMatrix();surface.setMatrixAt(i,temp.matrix)});surface.frustumCulled=false;surface.renderOrder=20;world.add(surface);
const seaBody=mesh(new T.CylinderGeometry(3.93,3.82,2.37,96,1,true),new T.MeshBasicMaterial({color:0x65bfb5,transparent:true,opacity:.105,side:T.DoubleSide,depthWrite:false}),world,0,2.39,0);seaBody.scale.z=.79;seaBody.renderOrder=18;
ring(WATER,3.96,3.12,0x9ce5d7,.38,.018);
const foamCount=220,foam=new T.InstancedMesh(new T.BoxGeometry(.06,.024,.045),new T.MeshBasicMaterial({color:0xe4fff3,transparent:true,opacity:.68,depthWrite:false}),foamCount);world.add(foam);foam.renderOrder=22;foam.frustumCulled=false;
const ship=createShip(T);world.add(ship.group);
function wave(x,z,t,a){return a*(.55*Math.sin(x*2+z*.9-t*1.75)+.27*Math.sin(x*3.6-z*2+t*2.1)+.18*Math.sin(x*6.1+z*4.3-t*2.8))}
function route(t,cinema){let p=cinema?clamp(t/26):.5+.35*Math.sin(t*.055);return {x:-1.0+2*p,z:1.06+.28*Math.sin(p*PI),heading:-Math.atan2(.28*PI*Math.cos(p*PI),2)}}
// A pair of compact cottony clouds and additional high wisps all remain inside.
const cloudGroups=[];for(let j=0;j<6;j++){let group=new T.Group(),cb=[];for(let i=0;i<22;i++){let x=(random()-.5)*1.4,z=(random()-.5)*.75,y=random()*.22;if((x*x/.7+z*z/.23)<1)cb.push([x,y,z,.30+random()*.25,.18+random()*.18,.30+random()*.23,0xf8e9da]);}let cm=boxes(group,cb,{roughness:1});group.position.set(Math.cos(j/6*TAU)*2.15,7.95+(j%2)*.45,Math.sin(j/6*TAU)*1.40);world.add(group);cloudGroups.push({group,material:cm.material,base:group.position.clone(),offset:j})}
let orb=mesh(new T.SphereGeometry(.32,24,16),new T.MeshBasicMaterial({color:0xffd99b}),world,-2.5,7.78,-1.1);
const rainCount=650,rainValues=new Float32Array(rainCount*6),rainSeed=[];for(let i=0;i<rainCount;i++){let a=random()*TAU,r=Math.sqrt(random());rainSeed.push([Math.cos(a)*r*3.4,Math.sin(a)*r*2.55,random()])}
const rainGeom=new T.BufferGeometry();rainGeom.setAttribute('position',new T.BufferAttribute(rainValues,3));const rainMat=new T.LineBasicMaterial({color:0xbadbe9,transparent:true,opacity:.45,depthWrite:false});const rain=new T.LineSegments(rainGeom,rainMat);rain.frustumCulled=false;rain.renderOrder=28;world.add(rain);
const rippleCount=85,ripples=new T.InstancedMesh(new T.TorusGeometry(.13,.009,4,18),new T.MeshBasicMaterial({color:0xbdeade,transparent:true,opacity:.25,depthWrite:false}),rippleCount);ripples.frustumCulled=false;ripples.renderOrder=24;world.add(ripples);
const bolts=[];for(let index=0;index<2;index++){let group=new T.Group(),x=index===0?-1.25:1.25,z=index===0?-2.25:-2.1;let points=[];for(let i=0;i<8;i++)points.push(new T.Vector3(x+(random()-.5)*.48,8.7-i*.40,z+(random()-.5)*.15));const branches=[points];for(let i of[2,4]){let p=points[i];branches.push([p,new T.Vector3(p.x+.48,p.y-.22,p.z+.1),new T.Vector3(p.x+.73,p.y-.65,p.z+.15)])}for(let branch of branches){let curve=new T.CatmullRomCurve3(branch),core=new T.Mesh(new T.TubeGeometry(curve,branch.length*2,.023,5,false),new T.MeshBasicMaterial({color:0xfff8e1,transparent:true,depthWrite:false,toneMapped:false}));core.renderOrder=40;group.add(core);let halo=new T.Mesh(new T.TubeGeometry(curve,branch.length*2,.065,5,false),new T.MeshBasicMaterial({color:0xc2d2ff,transparent:true,opacity:.18,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));halo.renderOrder=39;group.add(halo)}world.add(group);bolts.push(group)}
function lightningPulse(t,event){let d=t-event;if(d<0||d>.42)return 0;return Math.max(Math.exp(-d*50),.75*Math.exp(-Math.abs(d-.13)*95),.32*Math.exp(-Math.abs(d-.28)*100))}
// Conical lighthouse light has a true visible volume, clipped to the bottle.
const beamMat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{power:{value:0}},vertexShader:`varying vec3 w;varying vec2 v;void main(){w=(modelMatrix*vec4(position,1.)).xyz;v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec3 w;varying vec2 v;uniform float power;void main(){if(w.x*w.x/16.2+w.z*w.z/10.0>1.||w.y<3.5||w.y>8.4)discard;float a=pow(v.y,.4)*.26*power;gl_FragColor=vec4(1.,.76,.38,a);}`});
const beam=mesh(new T.ConeGeometry(1.35,5.2,48,1,true),beamMat,world);beam.renderOrder=30;const beaconPosition=new T.Vector3(2.60,6.22,-1.30);
const glowCanvas=document.createElement('canvas');glowCanvas.width=glowCanvas.height=64;let gx=glowCanvas.getContext('2d'),gg=gx.createRadialGradient(32,32,0,32,32,32);gg.addColorStop(0,'rgba(255,240,180,1)');gg.addColorStop(.18,'rgba(255,206,107,.8)');gg.addColorStop(.5,'rgba(255,182,80,.15)');gg.addColorStop(1,'rgba(255,170,70,0)');gx.fillStyle=gg;gx.fillRect(0,0,64,64);let beaconGlow=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(glowCanvas),color:0xffd8a0,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));beaconGlow.position.copy(beaconPosition);beaconGlow.scale.set(1.45,1.45,1);beaconGlow.renderOrder=32;world.add(beaconGlow);
// Tall 1.25-scaled bottle. Outer skin, inner rim and closed heavy base are distinct.
const profile=[[0,.58],[3.55,.58],[4.04,.73],[4.21,1.0],[4.24,1.55],[4.24,7.85],[4.16,8.55],[3.95,9.12],[3.52,9.65],[2.80,10.10],[1.72,10.52],[1.31,10.82],[1.26,11.8],[1.40,11.88],[1.4,12.12],[1.24,12.22]];
const glassUniform={night:{value:0},flash:{value:0}};
const glassMat=new T.ShaderMaterial({uniforms:glassUniform,transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:`varying vec3 N,W;void main(){N=normalize(mat3(modelMatrix)*normal);W=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform float night,flash;varying vec3 N,W;void main(){vec3 V=normalize(cameraPosition-W);float f=pow(1.-abs(dot(normalize(N),V)),3.5);vec3 col=mix(vec3(.66,.87,.84),vec3(.56,.62,.88),night);vec3 L=normalize(vec3(-.65,.8,.5));float shine=pow(max(dot(reflect(-L,normalize(N)),V),0.),28.);col=mix(col,vec3(1.,.96,.83),shine*.8);col+=flash*.5;float alpha=.018+f*.38+shine*.13;gl_FragColor=vec4(col,alpha);}`});
const bottle=mesh(new T.LatheGeometry(profile.map(p=>new T.Vector2(p[0],p[1])),128),glassMat,world);bottle.scale.z=.80;bottle.renderOrder=70;
const innerProfile=[[3.62,.83],[3.91,.96],[4.06,1.23],[4.08,7.80],[4.00,8.49],[3.78,9.02],[3.36,9.48],[2.64,9.96],[1.57,10.40],[1.12,10.78],[1.11,12.19]];
const inner=mesh(new T.LatheGeometry(innerProfile.map(p=>new T.Vector2(p[0],p[1])),96),glassMat.clone(),world);inner.material.uniforms=glassUniform;inner.scale.z=.80;inner.renderOrder=69;inner.material.side=T.BackSide;
ring(.72,4.03,3.22,0xc6e7d9,.42,.04);ring(.97,4.18,3.34,0xc4eadf,.3,.026);ring(11.94,1.40,1.12,0xe3f6ed,.55,.035);ring(12.17,1.27,1.02,0xe3f6ed,.55,.032);ring(10.89,1.29,1.03,0xcfe3df,.25,.018);
// Real cork grain and slightly faceted stepped cap.
const cork=mesh(new T.CylinderGeometry(1.17,1.07,.88,48),mat(0xb88d63,{roughness:1}),world,0,12.35,0);cork.scale.z=.80;cork.castShadow=true;
const corkGrain=[];for(let i=0;i<150;i++){let a=random()*TAU,y=11.98+random()*.73,r=1.105+(y-12)*.13;corkGrain.push([Math.cos(a)*r,y,Math.sin(a)*r*.80,.025+random()*.07,.015+random()*.025,.025,[0x8e674b,0xd1a879,0x9b744f][i%3],-a]);}boxes(world,corkGrain,{roughness:1});
const stamp=mesh(new T.CylinderGeometry(.39,.39,.026,32),mat(C.coral,{roughness:.6}),world,0,12.81,0);stamp.scale.z=.8;let cross=boxes(world,[[0,12.833,0,.36,.015,.07,C.cream],[0,12.833,0,.07,.015,.32,C.cream]]);
// Silky reflected strips: thin curves follow the actual outside of the vessel.
for(const a of[.28,PI+.45]){let ps=[];for(let p of profile.slice(3,10))ps.push([Math.cos(a)*p[0]*1.002,p[1],Math.sin(a)*p[0]*.803]);tube(ps,.022,0xfff4dd,world,.35)}
const safetyPoints=[];for(const [r,y] of profile.concat([[1.18,12.85],[5.2,-.15],[5.2,.33]]))for(let i=0;i<48;i++){let a=i/48*TAU;safetyPoints.push(new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r*.81))}
const defaultView={az:1.08,elev:.18,zoom:1.04,panX:0,panY:0},view={...defaultView};let lastBounds=null;
function cameraFit(az,elev,zoom=1,panX=0,panY=0){let target=new T.Vector3(panX,6.25+panY,0),direction=new T.Vector3(Math.cos(az)*Math.cos(elev),Math.sin(elev),Math.sin(az)*Math.cos(elev)),d=14,bounds;
 for(let k=0;k<130;k++){camera.position.copy(target).addScaledVector(direction,d);camera.lookAt(target);camera.updateMatrixWorld();bounds={minX:10,maxX:-10,minY:10,maxY:-10};for(let p of safetyPoints){let q=p.clone().project(camera);bounds.minX=Math.min(bounds.minX,q.x);bounds.maxX=Math.max(bounds.maxX,q.x);bounds.minY=Math.min(bounds.minY,q.y);bounds.maxY=Math.max(bounds.maxY,q.y)}if(bounds.minX>=-.86&&bounds.maxX<=.86&&bounds.minY>=-.81&&bounds.maxY<=.87)break;d*=1.025;}
 camera.position.copy(target).addScaledVector(direction,d*zoom);camera.lookAt(target);camera.updateMatrixWorld();const final={minX:10,maxX:-10,minY:10,maxY:-10};for(let p of safetyPoints){let q=p.clone().project(camera);final.minX=Math.min(final.minX,q.x);final.maxX=Math.max(final.maxX,q.x);final.minY=Math.min(final.minY,q.y);final.maxY=Math.max(final.maxY,q.y)}lastBounds=final;return d*zoom;
}
const settings={weather:0,sea:.3,night:0},manualState={time:0,paused:false},exportMode=query.has('render');if(exportMode)document.body.classList.add('render');
let playing=false,saved=null,filmTime=0,clockLast=0,drag=null,soundOn=false,external=false;
const audio=new Audio();audio.src='soundtrack.m4a';audio.preload='metadata';audio.volume=.75;audio.loop=false;
// Manual weather uses a tiny synthesizer, so its sound follows the controls
// instead of replaying the movie's differently timed storm soundtrack.
let ambience=null,ambienceKey='',lastManualThunder=-1;
function enableAmbience(){
 if(ambience){ambience.ctx.resume().catch(()=>{});return}
 const AudioContext=window.AudioContext||window.webkitAudioContext;if(!AudioContext)return;
 const ctx=new AudioContext(),master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
 const buffer=ctx.createBuffer(2,ctx.sampleRate*3,ctx.sampleRate);let state=24681357;
 for(let channel=0;channel<2;channel++){let data=buffer.getChannelData(channel);for(let i=0;i<data.length;i++){state=(Math.imul(state,1664525)+1013904223)>>>0;data[i]=(state/4294967296*2-1)*.7}}
 function noise(type,frequency){let src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();src.buffer=buffer;src.loop=true;filter.type=type;filter.frequency.value=frequency;src.connect(filter);filter.connect(gain);gain.connect(master);gain.gain.value=0;src.start();return gain}
 ambience={ctx,master,buffer,sea:noise('lowpass',430),rain:noise('highpass',1800),wind:noise('lowpass',180)};
 ctx.resume().catch(()=>{});syncAmbience();
}
function syncAmbience(){
 if(!ambience)return;let key=[playing,soundOn,manualState.paused,settings.weather,settings.sea].join(',');if(key===ambienceKey)return;ambienceKey=key;
 const {ctx,master,sea,rain,wind}=ambience,now=ctx.currentTime;
 master.gain.setTargetAtTime(!playing&&soundOn&&!manualState.paused?.65:0,now,.10);
 sea.gain.setTargetAtTime(.09+settings.sea*.10,now,.25);
 rain.gain.setTargetAtTime(settings.weather>=2?.04+(settings.weather===3?.03:0):0,now,.25);
 wind.gain.setTargetAtTime(settings.weather===0?.01:.07+settings.sea*.10,now,.25);
}
function manualThunder(){
 if(!ambience||!soundOn||manualState.paused)return;const {ctx,master,buffer}=ambience,src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),at=ctx.currentTime+.22;
 src.buffer=buffer;filter.type='lowpass';filter.frequency.setValueAtTime(270,at);filter.frequency.exponentialRampToValueAtTime(55,at+1.7);gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.65,at+.07);gain.gain.exponentialRampToValueAtTime(.001,at+2.2);src.connect(filter);filter.connect(gain);gain.connect(master);src.start(at);src.stop(at+2.3);
}
function filmWeather(t){let storm=smooth(5.5,10,t)*(1-smooth(16,22,t)),rain=smooth(6.8,9,t)*(1-smooth(16,21.5,t));return {night:smooth(6,10,t)*(1-smooth(20.5,25.5,t)),wind:.18+.82*storm,rain,sea:.20+.8*storm,flash:Math.max(lightningPulse(t,10.4),lightningPulse(t,14.0))}}
let metadata={};function renderAt(t,cinema=false){
 const w=cinema?filmWeather(t):{night:settings.night,wind:[.18,.75,.65,1][settings.weather],rain:settings.weather>=2?(settings.weather===3?1:.65):0,sea:settings.sea,flash:settings.weather===3?lightningPulse(t%8,2.5):0};let amp=.045+w.sea*.23;
 syncAmbience();if(!cinema&&w.flash>.45&&Math.floor(t/8)!==lastManualThunder){lastManualThunder=Math.floor(t/8);manualThunder()}
 const day=new T.Color(C.cream),nightBg=new T.Color(0x252a47),bg=day.lerp(nightBg,w.night);document.body.style.backgroundColor=bg.getStyle();document.body.style.color=w.night>.5?'#d9d8e7':'#4c6263';
 hemi.color.set(0xfff3d6).lerp(new T.Color(0x9c90d4),w.night);hemi.groundColor.set(0x657c78).lerp(new T.Color(0x443e6a),w.night);hemi.intensity=mix(2.0,1.22,w.night);
 const side=cinema?mix(-8,8,smooth(19,26,t)):-8;sun.position.set(side,13,mix(10,-7,cinema?smooth(20,26,t):0));sun.color.set(0xffdfb3).lerp(new T.Color(0xa99bd8),w.night);sun.intensity=mix(3.6,.65,w.night)+w.flash*4.5;fill.intensity=mix(1.2,1.8,w.night);fill.color.set(0xaeddd2).lerp(new T.Color(0xaca4e8),w.night);lightningLight.intensity=w.flash*28;amberLight.intensity=w.night*3.4;
 glassUniform.night.value=w.night;glassUniform.flash.value=w.flash;
 waterUniforms.time.value=t;waterUniforms.amplitude.value=amp;waterUniforms.night.value=w.night;waterUniforms.flash.value=w.flash;
 const p=route(t,cinema),forward=new T.Vector2(Math.cos(p.heading),-Math.sin(p.heading)),starboard=new T.Vector2(-forward.y,forward.x);
 let boatH=0,pitch=0,roll=0,total=0;for(let k=0;k<7;k++){let tt=t-k*.042,weight=Math.exp(-k*.58),q=route(tt,cinema);let h=wave(q.x,q.z,tt,amp),f=wave(q.x+forward.x*1.5,q.z+forward.y*1.5,tt,amp),b=wave(q.x-forward.x*1.5,q.z-forward.y*1.5,tt,amp),l=wave(q.x+starboard.x*.5,q.z+starboard.y*.5,tt,amp),r=wave(q.x-starboard.x*.5,q.z-starboard.y*.5,tt,amp);boatH+=h*weight;pitch+=(f-b)/3*weight;roll+=(r-l)*weight;total+=weight;}
 ship.group.position.set(p.x,WATER+boatH/total,p.z);ship.group.rotation.set(roll/total*.7,p.heading,pitch/total*.8,'YXZ');ship.update(t,w.wind,w.night);
 // Each foam voxel sits on the same visible wave equation as the vessel.
 for(let i=0;i<foamCount;i++){let x,z,s=.045;if(i<120){let age=(i/120*3+t*.22)%3;x=p.x-forward.x*(.45+age)+starboard.x*Math.sin(i*3.1)*(.25+age*.12);z=p.z-forward.y*(.45+age)+starboard.y*Math.sin(i*3.1)*(.25+age*.12);s=.035+.025*(1-age/3);}else{let a=i*2.399,r=2.4+Math.sin(i*4)*1.1;x=Math.cos(a)*r;z=Math.sin(a)*r*.78;let h=wave(x,z,t,amp);s=h>amp*.22?.032+.02*w.sea:0;}if(x*x/15.1+z*z/9.3>1)s=0;temp.position.set(x,WATER+wave(x,z,t,amp)+.045,z);temp.rotation.set(0,0,0);temp.scale.set(s/.06,1,s/.045);temp.updateMatrix();foam.setMatrixAt(i,temp.matrix);}foam.instanceMatrix.needsUpdate=true;foam.material.opacity=.35+w.sea*.5;
 for(let i=0;i<fishCount;i++){let a=t*.20+(i%8)*.22+Math.floor(i/8)*1.7,r=1.45+Math.floor(i/8)*.53,x=Math.cos(a)*r,z=Math.sin(a)*r*.76,y=1.65+(i%4)*.16+Math.sin(a*2)*.08;temp.position.set(x,y,z);temp.rotation.set(0,-a-PI/2,Math.sin(t*6+i)*.06);temp.scale.set(1,1,1);temp.updateMatrix();fish.setMatrixAt(i,temp.matrix);temp.translateX(-.11);temp.rotation.z=PI/2;temp.scale.set(.7,.7,.7);temp.updateMatrix();tails.setMatrixAt(i,temp.matrix);}fish.instanceMatrix.needsUpdate=true;tails.instanceMatrix.needsUpdate=true;
 cloudGroups.forEach(({group,material,base,offset})=>{group.position.set(base.x+Math.sin(t*.14+offset)*.12,base.y,base.z+Math.cos(t*.11+offset)*.10);group.scale.set(1+w.rain*.10,1+w.rain*.18,1);material.color.set(0xfff2de).lerp(new T.Color(0x6d739f),w.night*.7+w.rain*.15);material.emissive.set(0xe0e8ff);material.emissiveIntensity=w.flash*.7;});orb.material.color.set(0xffd59a).lerp(new T.Color(0xd4e4d7),w.night);orb.scale.setScalar(mix(1,.72,w.night));
 let rainN=Math.floor(rainCount*w.rain);for(let i=0;i<rainN;i++){let [x,z,phase]=rainSeed[i],f=(phase+t*(.85+w.wind*.55))%1,y=7.8-f*4.2,lean=w.wind*.25,xx=x+(1-f)*lean;let yy=WATER+wave(xx,z,t,amp);if(y<yy)y=yy;let at=i*6;rainValues[at]=xx;rainValues[at+1]=y;rainValues[at+2]=z;rainValues[at+3]=xx-lean*.20;rainValues[at+4]=y+.16;rainValues[at+5]=z;}rainGeom.attributes.position.needsUpdate=true;rainGeom.setDrawRange(0,rainN*2);rainMat.opacity=.36+w.flash*.5;
 for(let i=0;i<rippleCount;i++){let a=i*2.399,r=Math.sqrt((i+.4)/rippleCount)*3.6,x=Math.cos(a)*r,z=Math.sin(a)*r*.76,phase=(t*1.4+i*.618)%1,scale=phase*w.rain;temp.position.set(x,WATER+wave(x,z,t,amp)+.035,z);temp.rotation.set(PI/2,0,0);temp.scale.setScalar(scale);temp.updateMatrix();ripples.setMatrixAt(i,temp.matrix);}ripples.instanceMatrix.needsUpdate=true;ripples.material.opacity=w.rain*.25;
 bolts.forEach((b,i)=>{let pulse=cinema?lightningPulse(t,i===0?10.4:14.0):i===0?w.flash:0;b.visible=pulse>.08;for(let o of b.children)o.material.opacity=pulse*(o.material.blending===T.AdditiveBlending?.20:1);});
 let beamAngle=cinema?mix(3.3,4.8,smooth(15.5,21,t))+Math.sin(t*.7)*.14:t*.25,beamDir=new T.Vector3(Math.cos(beamAngle),-.32,Math.sin(beamAngle)).normalize();
 // Navigation segment points toward the visible lane and then sweeps across it.
 if(cinema&&t>16&&t<21.5)beamDir.set(p.x-beaconPosition.x,WATER+.28-beaconPosition.y,p.z-beaconPosition.z).normalize().applyAxisAngle(new T.Vector3(0,1,0),Math.sin(t*.75)*.20);
 beam.position.copy(beaconPosition).addScaledVector(beamDir,2.6);beam.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),beamDir);beamMat.uniforms.power.value=w.night*(.9+.1*Math.sin(t*3));beaconGlow.material.opacity=.2+w.night*.8;lens.material.emissiveIntensity=.6+w.night*4;
 if(cinema){let pp=clamp(t/26),travel=pp+.024*Math.sin(TAU*pp)-.01*Math.sin(TAU*pp*2);cameraFit(defaultView.az+TAU*travel-.40*Math.sin(PI*smooth(14,23,t)),.17+.055*Math.sin(TAU*pp)+.045*Math.sin(TAU*pp*2),1.015+.018*Math.sin(PI*pp)**2);}
 else cameraFit(view.az,view.elev,view.zoom,view.panX,view.panY);
 $('chapter').textContent=cinema?labels.chapters[t<7?0:t<16?1:t<21?2:3]:labels.explore[settings.weather];
 renderer.render(scene,camera);metadata={t,cinema,...w,boat:p,amplitude:amp,boatBottom:WATER+boatH/total+ship.hullBottom-.22,seabedTop:1.25,bounds:lastBounds,az:cinema?defaultView.az+TAU*(clamp(t/26)+.024*Math.sin(TAU*clamp(t/26))-.01*Math.sin(TAU*clamp(t/26)*2))-.40*Math.sin(PI*smooth(14,23,t)):view.az,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles};return metadata;
}
function snapshot(){return {view:{...view},settings:{...settings},time:manualState.time,paused:manualState.paused,soundOn}}
function restore(state){Object.assign(view,state.view);Object.assign(settings,state.settings);manualState.time=state.time;manualState.paused=state.paused;soundOn=state.soundOn;$('sound').textContent=soundOn?labels.soundOn:labels.soundOff;$('weather').value=settings.weather;$('sea').value=settings.sea;$('night').value=settings.night;$('pause').textContent=manualState.paused?labels.resume:labels.pause;}
function stopCinema(restoreView=true){if(!playing)return;playing=false;document.body.classList.remove('playing');audio.pause();if(saved&&restoreView)restore(saved);saved=null;renderAt(manualState.time,false);}
function startCinema(){if(playing)stopCinema();saved=snapshot();filmTime=0;manualState.paused=false;$('pause').textContent=labels.pause;playing=true;document.body.classList.add('playing');if(soundOn){audio.currentTime=0;audio.play().catch(()=>{})}renderAt(0,true)}
$('cinema').onclick=startCinema;$('stopping').onclick=()=>stopCinema();$('reset').onclick=()=>{stopCinema();Object.assign(view,defaultView);Object.assign(settings,{weather:0,sea:.3,night:0});manualState.time=0;manualState.paused=false;$('weather').value=0;$('sea').value=.3;$('night').value=0;$('pause').textContent=labels.pause;renderAt(0,false)};
$('pause').onclick=()=>{if(playing){manualState.paused=!manualState.paused;if(soundOn)manualState.paused?audio.pause():audio.play().catch(()=>{})}else manualState.paused=!manualState.paused;$('pause').textContent=manualState.paused?labels.resume:labels.pause};
for(let id of['weather','sea','night'])$(id).oninput=()=>{stopCinema();settings[id]=Number($(id).value);renderAt(manualState.time,false)};
$('sound').onclick=()=>{soundOn=!soundOn;$('sound').textContent=soundOn?labels.soundOn:labels.soundOff;if(soundOn)enableAmbience();syncAmbience();if(playing&&soundOn&&!manualState.paused){audio.currentTime=filmTime;audio.play().catch(()=>{})}else audio.pause();};
$('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{});
const canvas=renderer.domElement;canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{if(e.button!==0&&e.button!==2)return;e.preventDefault();if(playing){let p=camera.position.clone(),target=new T.Vector3(0,6.25,0),v=p.sub(target),d=v.length(),takeAz=Math.atan2(v.z,v.x),takeElev=Math.asin(v.y/d);stopCinema(false);Object.assign(view,{az:takeAz,elev:takeElev,zoom:1.03,panX:0,panY:0});}drag={id:e.pointerId,x:e.clientX,y:e.clientY,button:e.button};canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;if(drag.button===2){view.panX=clamp(view.panX-dx*.009,-3,3);view.panY=clamp(view.panY+dy*.009,-3,3)}else{view.az-=dx*.006;view.elev=clamp(view.elev+dy*.004,-.35,1.0)}renderAt(manualState.time,false)});
function release(e){if(drag&&drag.id===e.pointerId){if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);drag=null}}canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',()=>drag=null);
canvas.addEventListener('wheel',e=>{e.preventDefault();stopCinema();view.zoom=clamp(view.zoom*Math.exp(e.deltaY*.001),.42,2.3);renderAt(manualState.time,false)},{passive:false});
addEventListener('keydown',e=>{if(e.key==='Escape')stopCinema()});
function resizeArt(){
 const size=artSize();
 const width=livePreview?800:size.width,height=livePreview?1280:size.height;
 camera.aspect=width/height;
 camera.updateProjectionMatrix();
 renderer.setPixelRatio(livePreview?1:Math.min(devicePixelRatio,1.5));
 renderer.setSize(width,height,false);
 if(livePreview){const scale=Math.min(size.width/800,size.height/1280);canvas.style.width=(800*scale)+'px';canvas.style.height=(1280*scale)+'px';canvas.style.margin='0 auto';}
 else{canvas.style.width='100%';canvas.style.height='100%';canvas.style.margin='';}
 const frozenFrame=external&&Number.isFinite(metadata.t);
 renderAt(frozenFrame?metadata.t:playing?filmTime:manualState.time,frozenFrame?metadata.cinema:playing);
}
addEventListener('resize',resizeArt);
if(typeof ResizeObserver!=='undefined')new ResizeObserver(resizeArt).observe(art);
const timeline=gsap.timeline({paused:true,onUpdate:()=>{external=true;renderAt(timeline.time(),true)}});timeline.fromTo('#timelinefill',{scaleX:0},{scaleX:1,ease:'none',duration:26},0);window.__timelines={'bottle-voyage':timeline};
window.renderFrame=t=>{external=true;document.body.classList.add('render');return renderAt(t,true)};
window.__bottle={startCinema,stopCinema,renderAt,filmWeather,get canvas(){return canvas},setLivePreview(active){livePreview=Boolean(active);resizeArt();},get state(){return {playing,filmTime,livePreview,view:{...view},settings:{...settings},paused:manualState.paused,metadata,dragging:!!drag,audio:{enabled:soundOn,manualGain:ambience?ambience.master.gain.value:0,context:ambience?ambience.ctx.state:'not-created'}}},setManual:values=>{Object.assign(settings,values);renderAt(manualState.time,false)},safetyPoints:safetyPoints.length};
function tick(now){let elapsed=clockLast?Math.max(0,(now-clockLast)/1000):0,dt=Math.min(elapsed,.08);clockLast=now;if(!exportMode&&!external){if(playing){if(!manualState.paused)filmTime+=elapsed;if(filmTime>=26){renderAt(26,true);stopCinema()}else renderAt(filmTime,true)}else{if(!manualState.paused)manualState.time+=dt;renderAt(manualState.time,false)}}requestAnimationFrame(tick)}
renderAt(0,false);window.__ready=true;requestAnimationFrame(tick);
})();
