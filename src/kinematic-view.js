(function(root){
  'use strict';
  const {label}=root.SoftneerMechanism;
  const num=n=>Number(n.toFixed(2));
  function create(svg){
    let cx=0,cy=0,scale=1,w=0,h=0,automatic=true;
    function fit(nodes){
      automatic=true;
      w=svg.clientWidth;h=svg.clientHeight;
      const x=nodes.map(p=>p.x),y=nodes.map(p=>p.y);
      if(!nodes.length){x.push(-100,100);y.push(-60,60);}
      const l=Math.min(...x),r=Math.max(...x),b=Math.min(...y),t=Math.max(...y);
      cx=(l+r)/2;cy=(b+t)/2;
      scale=Math.max(0.0001,Math.min((w-130)/Math.max(r-l,1),(h-130)/Math.max(t-b,1),nodes.length<2?3:10000));
    }
    // Do not reframe a partially built drawing when a scrollbar appears.
    function resize(){
      w=svg.clientWidth;h=svg.clientHeight;
    }
    const project=p=>({x:w/2+(p.x-cx)*scale,y:h/2-(p.y-cy)*scale});
    function world(e,snap){
      const box=svg.getBoundingClientRect();
      const f=v=>snap?Math.round(v/snap)*snap:v;
      return {x:f(cx+(e.clientX-box.left-w/2)/scale),y:f(cy-(e.clientY-box.top-h/2)/scale)};
    }
    // Expand the view only when the moving system approaches an edge.
    // Preserve a manually chosen pan or zoom until the next fit.
    function contain(nodes){
      if(!automatic)return;
      const factor=Math.max(1,...nodes.map(p=>Math.max(
        Math.abs(p.x-cx)*scale/Math.max(1,w/2-48),
        Math.abs(p.y-cy)*scale/Math.max(1,h/2-52))));
      scale/=factor;
    }
    function zoom(f,p={x:cx,y:cy}){
      automatic=false;
      const k=Math.min(1e4,Math.max(0.0001,scale*f))/scale;
      cx=p.x+(cx-p.x)/k;cy=p.y+(cy-p.y)/k;scale*=k;
    }
    function pan(dx,dy){automatic=false;cx-=dx/scale;cy+=dy/scale;}
    function paint({model,sys,state,velocity,selection,start,trace,cursor,driven,dims}){
      const pts=state.p.map(project),o=project({x:0,y:0});
      let grid=10**Math.floor(Math.log10(46/scale));
      if(grid*scale<10)grid*=5;else if(grid*scale<21)grid*=2;
      const d=grid*scale;
      const line=(u,v,color,width,dash='')=>`<line x1="${u.x}" y1="${u.y}" x2="${v.x}" y2="${v.y}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash||'none'}" stroke-linecap="round"/>`;
      let out=`<defs>
        <pattern id="kn-grid" patternUnits="userSpaceOnUse" x="${o.x}" y="${o.y}" width="${d}" height="${d}"><path d="M ${d} 0 H0 V${d}" stroke="#2b455e" fill="none"/></pattern>
        <marker id="kn-v" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#63f2bd"/></marker>
        </defs><rect width="100%" height="100%" fill="url(#kn-grid)"/>
        <path d="M0 ${o.y}h${w}M${o.x} 0v${h}" stroke="#47617a" stroke-dasharray="6 4"/>
        <g transform="translate(22 ${h-22})" stroke="#92b1cd" fill="none"><path d="M0 -34V0H34m-5 -4l5 4 -5 4M-4 -29l4 -5 4 5"/></g>
        <g fill="#acc6dc" font-size="11"><text x="60" y="${h-18}">X</text><text x="18" y="${h-62}">Y</text>
        <text x="${w-14}" y="${h-14}" text-anchor="end">Сетка ${Number(grid.toPrecision(4))} мм</text></g>`;
      if(!pts.length)out+=`<text x="50%" y="50%" fill="#d2e6f4" text-anchor="middle">Выберите опору и поставьте её на поле</text>`;
      pts.forEach(({x,y},i)=>{
        const node=model.nodes[i];
        if(node.type==='fixed')out+=`<g transform="translate(${x} ${y})" stroke="#aec9df" fill="#1e3c57" stroke-width="1.8"><path d="M0 0L-14 19H14Z"/><path d="M-19 20H19m-28 0l-7 7m15 -7l-7 7m15 -7l-7 7m15 -7l-7 7"/></g>`;
        if(node.type==='slider')out+=`<g transform="translate(${x} ${y}) rotate(${-node.angle})" stroke="#adcbe1" stroke-width="2">
          <path d="M-77 -15h154M-77 15h154"/><path d="M-${w+h} 0H${w+h}" stroke-dasharray="6 6" opacity=".4"/>
          <rect x="-24" y="-12" width="48" height="24" rx="2" fill="#39556c"/></g>`;
      });
      if(trace.length)out+='<polyline stroke="#f8be70" stroke-width="2.2" fill="none" points="'+trace.map(({p})=>{const s=project(p);return num(s.x)+','+num(s.y);}).join(' ')+'"/>';
      sys.bars.forEach(({a,b,length},i)=>{
        const u=pts[a],v=pts[b],selected=selection?.bar===i;
        const color=selected?'#ffcd83':driven===i?'#54caff':'#95b8e4';
        const angle=Math.atan2(u.y-v.y,u.x-v.x);
        out+='<g data-bar="'+i+'"><title>'+label(a)+label(b)+' · '+num(length)+' мм</title>'+
          line(u,v,'transparent',22)+line(u,v,'#0a1a2c',15)+line(u,v,color,10)+line(u,v,'#162f46',3)+'</g>';
        if(dims&&length*scale>55){
          const x=(u.x+v.x)/2,y=(u.y+v.y)/2;
          const deg=(angle*180/Math.PI+270)%180-90;
          out+=`<text class="kn-tag" transform="translate(${x} ${y}) rotate(${deg})" text-anchor="middle" y="-12" fill="${color}">${num(length)}</text>`;
        }
      });
      if(start!=null&&cursor)out+=line(pts[start],project(cursor),'#ffcb7a',2,'6 4');
      const peak=velocity?Math.max(...velocity.map(v=>Math.hypot(v.x,v.y))):0;
      pts.forEach(({x,y},i)=>{
        const selected=selection?.node===i||start===i;
        out+=`<g data-node="${i}" transform="translate(${x} ${y})">
          <circle r="15" fill="${selected?'#ffcd8322':'transparent'}" stroke="${selected?'#ffcd83':'none'}" stroke-width="1.5"/>
          <circle r="8" fill="#11253b" stroke="#ffe0a6" stroke-width="2.5"/><circle r="3" fill="#ffc16c"/>
          <text x="12" y="-13" fill="#f3f8ff" class="kn-tag">${label(i)}</text></g>`;
        if(peak>1e-8){
          const v=velocity[i],len=Math.hypot(v.x,v.y),k=65/peak;
          if(len*k>3)out+=`<line pointer-events="none" x1="${x+v.x*10/len}" y1="${y+v.y*10/len}" x2="${x+v.x*(10/len+k)}" y2="${y+v.y*(10/len+k)}" stroke="#63f2bd" stroke-width="2" marker-end="url(#kn-v)"/>`;
        }
      });
      svg.innerHTML=out;
    }
    return {fit,resize,contain,world,zoom,pan,paint};
  }
  root.SoftneerKinematicView={create};
})(globalThis);
