import * as THREE from 'three';

export function createScene(host: HTMLElement) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd58b49);
  const camera = new THREE.OrthographicCamera(-4,4,5,-5,0.1,100);
  camera.position.set(0,12,8);
  camera.lookAt(0,0,0);
  const renderer = new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  host.appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xfff5df,0x856042,2));
  const light = new THREE.DirectionalLight(0xfff1dc,3);
  light.position.set(-4,8,-3);
  light.castShadow = true;
  light.shadow.mapSize.set(1024,1024);
  Object.assign(light.shadow.camera,{left:-8,right:8,top:8,bottom:-8});
  scene.add(light);
  const fill = new THREE.DirectionalLight(0xffffff,1);
  fill.position.set(5,5,4);scene.add(fill);
  function box(w:number,h:number,d:number,x:number,y:number,z:number,color:number){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:.65}));
    m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;scene.add(m);return m;
  }
  box(30,.15,30,0,-.2,0,0xd58b49);
  box(4.5,.32,4.5,0,0,-1.7,0xa85c24);
  box(4.35,.15,4.35,0,.2,-1.7,0xffc478);
  for(let y=0;y<4;y++)for(let x=0;x<4;x++)box(.96,.08,.96,x-1.5,.3,y-3.2,0xc78242);
  function resize(){
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight),a=w/h;
    const half=Math.max(4.7,3.3/a);
    camera.left=-half*a;camera.right=half*a;camera.top=half;camera.bottom=-half;
    camera.updateProjectionMatrix();renderer.setSize(w,h);
  }
  new ResizeObserver(resize).observe(host);resize();
  return {scene,camera,renderer};
}
