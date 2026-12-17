(function(root){
  'use strict';
  const geometry=typeof module==='object'?require('./geometry'):root.SoftneerGeometry;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
  // Orthographic CPU renderer. Reuse typed buffers, including with virtual GPUs.
  function render(frame,scene,camera){
    const {w,h,color,depth}=frame;
    const {yaw,tilt,zoom}=camera;
    const [ox,oy,oz]=scene.center;
    const scale=zoom*Math.min(w*.93,h*1.14)/scene.size;
    const a=Math.sin(yaw),b=Math.cos(yaw),c=Math.sin(tilt),d=Math.cos(tilt);
    color.fill(0);depth.fill(-Infinity);
    for(const shape of scene.parts){
      const {xyz,faces,rotation=shape.angle,morph,blend=0}=shape;
      const pos=shape.screen??=new Float32Array(xyz.length);
      const ca=Math.cos(shape.axis||0),sa=Math.sin(shape.axis||0);
      const u=Math.cos(rotation),v=Math.sin(rotation);
      for(let i=0;i<xyz.length;i+=3){
        const local=xyz[i]*u-xyz[i+1]*v;
        const x=shape.x-ox+ca*local+sa*xyz[i+2];
        const y=shape.y-oy+xyz[i]*v+xyz[i+1]*u;
        const z=shape.z-oz-sa*local+ca*xyz[i+2]+(morph?blend*(morph[i+2]-xyz[i+2]):0);
        const t=z*b-x*a;
        pos[i]=w/2+scale*(b*x+a*z);
        pos[i+1]=h/2-scale*(d*y-c*t);
        pos[i+2]=scale*(c*y+d*t);
      }
      const red=shape.color>>16,green=(shape.color>>8)&255,blue=shape.color&255;
      for(let i=0;i<faces.length;i+=3){
        const A=3*faces[i],B=3*faces[i+1],C=3*faces[i+2];
        const x=pos[A],y=pos[A+1],z=pos[A+2];
        const bx=pos[B]-x,by=pos[B+1]-y,bz=pos[B+2]-z;
        const cx=pos[C]-x,cy=pos[C+1]-y,cz=pos[C+2]-z;
        const det=bx*cy-cx*by;
        if(Math.abs(det)<.001)continue;
        const x0=Math.max(0,Math.ceil(x+Math.min(bx,cx,0))),x1=Math.min(w-1,Math.floor(x+Math.max(bx,cx,0)));
        const y0=Math.max(0,Math.ceil(y+Math.min(by,cy,0))),y1=Math.min(h-1,Math.floor(y+Math.max(by,cy,0)));
        if(x1<x0||y1<y0)continue;
        const du=cy/det,dv=-by/det,dx=bz*du+cz*dv,dy=(cz*bx-bz*cx)/det;
        const norm=1/Math.sqrt(1+dx*dx+dy*dy);
        const spec=Math.pow(Math.max(0,(.94+.16*dx+.3*dy)*norm),28)*70;
        const light=.42+.68*Math.max(0,(.74+.35*dx+.56*dy)*norm)+.15*(1-norm);
        const pixel=0xff000000|(Math.min(255,blue*light+spec)<<16)|(Math.min(255,green*light+spec)<<8)|Math.min(255,red*light+spec);
        // Intersect a scanline with the long edge and the active short
        // edge. Avoid visiting the entire bounding box of thin triangles.
        let l=A,m=B,r=C;
        if(pos[l+1]>pos[m+1])[l,m]=[m,l];
        if(pos[m+1]>pos[r+1])[m,r]=[r,m];
        if(pos[l+1]>pos[m+1])[l,m]=[m,l];
        const yl=pos[l+1],ym=pos[m+1],yr=pos[r+1];
        const long=(pos[r]-pos[l])/(yr-yl);
        const first=ym===yl?0:(pos[m]-pos[l])/(ym-yl);
        const last=yr===ym?0:(pos[r]-pos[m])/(yr-ym);
        for(let py=y0;py<=y1;py++){
          const left=pos[l]+(py-yl)*long;
          const right=py<ym?pos[l]+(py-yl)*first:pos[r]+(py-yr)*last;
          const from=Math.max(x0,Math.ceil(Math.min(left,right)-1e-6));
          const to=Math.min(x1,Math.floor(Math.max(left,right)+1e-6));
          let distance=z+(from-x)*dx+(py-y)*dy;
          for(let j=py*w+from,end=py*w+to;j<=end;j++,distance+=dx){
            if(distance>depth[j]){depth[j]=distance;color[j]=pixel;}
          }
        }
      }
    }
    // Ink edges at true depth discontinuities, independent of triangulation.
    for(let i=w;i<color.length-w;i++){
      const z=depth[i];
      if(z!==-Infinity&&z-Math.min(depth[i-1],depth[i+1],depth[i-w],depth[i+w])>3)
        color[i]=0xff000000|((color[i]&0xfefefe)>>1);
    }
  }
  function markup(){
    return `<div class="scene" hidden>
      <div class="viewport"><canvas tabindex="0" aria-label="Объёмная модель. Стрелки вращают, плюс и минус меняют масштаб."></canvas>
      <span class="scene-note"></span><span class="scene-error" role="status"></span>
      <div class="views"><button data-cam="iso">Изо</button><button data-cam="front">Спереди</button><button data-cam="side">Сбоку</button><button data-cam="in" aria-label="Приблизить">＋</button><button data-cam="out" aria-label="Отдалить">−</button></div></div>
      <div class="playbar"><button class="button primary" data-play>▶ Пуск</button>
      <button class="button" type="button" data-cycle hidden aria-label="В начало цикла"></button>
      <input type="range" min="0" max="360" value="0" step="0.1" aria-label="Фаза движения">
      <select class="button" aria-label="Темп анимации"><option value=".25">¼×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
      <span>Условный темп</span></div></div>`;
  }
  function mount(panel,getState,stop2D,onAngle){
    const host=panel.querySelector('.scene'),toggle=panel.querySelector('[data-dimension]'),plane=panel.querySelector('.plane');
    const canvas=host.querySelector('canvas'),ctx=canvas.getContext('2d');
    const play=host.querySelector('[data-play]'),seek=host.querySelector('input'),tempo=host.querySelector('select');
    const cycle=host.querySelector('[data-cycle]');
    const heading=panel.querySelector('.plot-head h2'),title=heading.innerHTML;
    let quality=1,scene,frame,camera,time=0,request=0,prev=0,drag,dirty=true;
    const tau=Math.PI*2;
    function draw(){
      if(!scene||host.hidden||!canvas.clientWidth)return;
      const ratio=Math.min(window.devicePixelRatio||1,1.65,1050/canvas.clientWidth)*(request?quality:1);
      const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
      if(!frame||w!==frame.w||h!==frame.h){
        canvas.width=w;canvas.height=h;
        const image=ctx.createImageData(w,h);
        frame={image,w,h,color:new Uint32Array(image.data.buffer),depth:new Float32Array(w*h)};
      }
      const {clock}=scene;
      scene.update(clock?clock.angle*(scene.speed<0?-1:1):time);render(frame,scene,camera);
      ctx.putImageData(frame.image,0,0);
      seek.value=clock?clock.degrees:((time/tau%1)+1)%1*360;
      if(clock&&cycle.textContent!==clock.label)cycle.textContent=clock.label;
    }
    function syncAngle(){
      if(scene?.kind==='slider'&&!host.hidden)onAngle(((time/tau%1)+1)%1*360);
    }
    function stop(){
      const playing=request;
      cancelAnimationFrame(request);request=0;prev=0;play.textContent='▶ Пуск';
      if(playing&&!dirty){draw();syncAngle();}
    }
    let samples=0,elapsed=0,lastSync=0;
    function tick(now){
      if(host.hidden||!scene){stop();return;}
      if(document.hidden){prev=0;request=requestAnimationFrame(tick);return;}
      if(prev){
        const step=Math.min(.1,(now-prev)/1000)*scene.speed*Number(tempo.value);
        if(scene.clock)scene.clock.advance(Math.abs(step));else time+=step;
      }
      prev=now;
      const start=performance.now();
      draw();
      if(now-lastSync>=100){syncAngle();lastSync=now;}
      elapsed+=performance.now()-start;
      if(++samples===12){
        if(elapsed>12*16)quality=Math.max(.55,quality*.82);
        else if(elapsed<12*7)quality=Math.min(1,quality*1.1);
        samples=elapsed=0;
      }
      request=requestAnimationFrame(tick);
    }
    function rebuild(){
      const {id,input,result,profiles}=getState();
      stop();scene=null;quality=1;samples=elapsed=0;
      const error=host.querySelector('.scene-error'),info=host.querySelector('.scene-note');
      error.textContent=info.textContent='';
      try{
        if(!result)throw Error('Исправьте исходные данные для построения модели.');
        scene=geometry.build(id,input,result,profiles);
        time=scene.start;camera??={tilt:scene.tilt,yaw:scene.yaw,zoom:1};
        info.textContent=scene.notes.join('  ·  ');
        draw();
      }catch(e){ctx.clearRect(0,0,canvas.width,canvas.height);scene=null;error.textContent=e.message;}
      cycle.hidden=!scene?.clock;
      cycle.title=scene?.clock?.title||'';
      seek.setAttribute('aria-label',scene?.clock?'Фаза текущего оборота ведущего вала, °':'Фаза движения');
      for(const ctrl of host.querySelectorAll('button,input,select'))ctrl.disabled=!scene;
      if(scene&&scene.speed===0){play.disabled=true;play.textContent='Покой';}
      dirty=false;
    }
    function view(enabled){
      stop();if(enabled)stop2D();
      plane.hidden=enabled;host.hidden=!enabled;
      if(enabled)heading.textContent='Объёмная модель';else heading.innerHTML=title;
      toggle.setAttribute('aria-pressed',String(enabled));
      toggle.textContent=enabled?'К схеме 2D':'3D · Модель';
      if(enabled){if(dirty)rebuild();else draw();}
    }
    toggle.onclick=()=>view(host.hidden);
    play.onclick=()=>{if(request)stop();else{play.textContent='Ⅱ Пауза';request=requestAnimationFrame(tick);}};
    cycle.onclick=()=>{stop();scene.clock.reset();draw();};
    seek.oninput=()=>{
      const degrees=Number(seek.value);
      stop();
      if(scene.clock)scene.clock.seek(degrees);else time=degrees/360*tau;
      draw();syncAngle();
    };
    function zoom(k){camera.zoom=clamp(camera.zoom*k,.34,5);draw();}
    for(const btn of host.querySelectorAll('[data-cam]'))btn.onclick=()=>{
      const v=btn.dataset.cam;
      if(v==='in'||v==='out')return zoom(v==='in'?1.2:1/1.2);
      camera={yaw:v==='iso'?scene.yaw:v==='front'?0:-Math.PI/2,tilt:v==='iso'?scene.tilt:0,zoom:1};draw();
    };
    canvas.onpointerdown=e=>{
      if(!scene)return;
      canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,...camera};
    };
    canvas.onpointermove=e=>{
      if(!drag||!scene)return;
      camera.yaw=drag.yaw+(e.clientX-drag.x)*.009;
      camera.tilt=drag.tilt+(e.clientY-drag.y)*.009;draw();
    };
    canvas.onlostpointercapture=()=>{drag=null;};
    canvas.onwheel=e=>{if(scene){e.preventDefault();zoom(Math.exp(-e.deltaY*.001));}};
    canvas.onkeydown=e=>{
      if(!scene)return;
      switch(e.key){
        case 'ArrowLeft':camera.yaw-=.12;break;
        case 'ArrowRight':camera.yaw+=.12;break;
        case 'ArrowUp':camera.tilt-=.12;break;
        case 'ArrowDown':camera.tilt+=.12;break;
        case '+':case '=':zoom(1.2);break;
        case '-':zoom(1/1.2);break;
        case ' ':play.click();break;
        default:return;
      }
      e.preventDefault();draw();
    };
    const observer=new ResizeObserver(draw);observer.observe(canvas);
    return {stop,refresh(){dirty=true;if(!host.hidden)rebuild();},destroy(){dirty=true;stop();observer.disconnect();}};
  }
  const api={markup,mount,render};
  if(typeof module==='object')module.exports=api;else root.SoftneerViewport=api;
})(globalThis);
