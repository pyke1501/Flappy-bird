const CosmeticArt = (() => {
  const art = {
    vietnam: { colors:["#153c47","#7eb7a9","#255f59","#c6ddaa","#8ed47c","#ffd473","#bd563c"],
      bird:[[-19,0],[-7,-10],[3,-8],[8,-13],[13,-11],[14,-5],[23,-4],[25,-1],[12,2],[2,11],[-6,8],[-15,10],[-9,4]],
      wing:[[-14,-1],[-7,-4],[5,1],[-4,8],[-12,6]], terrain:"karst", trail:"petal", pillar:"bamboo" },
    sakura: { colors:["#462f60","#f2b0b4","#8a587b","#ffe6c3","#db717f","#ffb6cd","#f75e70"],
      bird:[[-20,7],[-13,-2],[-7,-9],[2,-9],[5,-15],[8,-11],[15,-7],[15,-3],[20,1],[12,5],[5,11],[-8,9],[-15,12]],
      wing:[[-13,0],[-8,-5],[-1,-2],[6,3],[-2,9],[-10,7]], terrain:"fuji", trail:"blossom", pillar:"torii" },
    nordic: { colors:["#13294b","#43919e","#285c76","#d3fbf1","#6bd4e5","#a8f4fa","#f6e7ad"],
      bird:[[-21,3],[-13,-5],[-4,-8],[5,-8],[11,-15],[15,-7],[21,-1],[13,3],[8,10],[-4,11],[-13,7],[-18,9]],
      wing:[[-14,1],[-9,-8],[9,0],[-3,10],[-9,5]], terrain:"ice", trail:"snow", pillar:"frost" },
    egypt: { colors:["#3d3048","#dc985e","#a06053","#ffe3a1","#d88849","#ffde7e","#faac5e"],
      bird:[[-20,1],[-12,-8],[-1,-9],[7,-14],[14,-13],[17,-7],[23,-3],[18,3],[12,2],[8,10],[-1,13],[-10,8],[-15,9]],
      wing:[[-14,0],[-4,-6],[9,-1],[4,4],[-6,10],[-13,6]], terrain:"pyramids", trail:"dust", pillar:"glyph" },
    tropical: { colors:["#153954","#65b4ab","#28746f","#e5efac","#449c61","#a1d0eb","#ffab46"],
      bird:[[-22,11],[-15,0],[-10,-9],[-1,-12],[8,-13],[15,-9],[23,-8],[26,-3],[24,3],[13,5],[9,12],[-3,12],[-12,8]],
      wing:[[-14,-1],[-8,-5],[1,-1],[-1,7],[-10,10]], terrain:"islands", trail:"bubble", pillar:"jungle" },
    cyber: { colors:["#171939","#514b82","#33345e","#91f9dc","#5d729e","#84f5df","#ff7bd6"],
      bird:[[-21,-4],[-14,-4],[-11,-10],[-1,-10],[4,-15],[13,-15],[18,-10],[18,-3],[24,-3],[24,4],[16,4],[13,10],[-9,10],[-13,5],[-21,5]],
      wing:[[-15,-2],[-5,-5],[-5,-2],[6,-2],[6,3],[-3,8],[-13,7]], terrain:"city", trail:"digital", pillar:"neon" },
    inferno: { colors:["#352042","#a74755","#633348","#ffd08b","#b86054","#ffbc58","#ff7351"],
      bird:[[-25,-3],[-18,-5],[-22,-13],[-10,-6],[-2,-9],[6,-12],[8,-19],[13,-13],[17,-14],[16,-7],[23,-3],[14,0],[12,7],[3,13],[-8,9],[-22,16],[-14,5]],
      wing:[[-17,4],[-10,-9],[-5,-5],[6,-4],[3,4],[-4,9],[-8,5],[-13,11]], terrain:"volcano", trail:"ember", pillar:"magma" },
    atlantis: { colors:["#13394e","#448e9a","#286573","#a5ead9","#65a6ac","#a2eddc","#ffb08e"],
      bird:[[-24,0],[-19,-10],[-12,-4],[-7,-10],[1,-9],[5,-15],[10,-10],[17,-8],[19,-2],[24,1],[17,5],[11,12],[-3,11],[-12,7],[-19,12]],
      wing:[[-13,0],[-5,-7],[7,-1],[1,9],[-3,7],[-7,13]], terrain:"ruins", trail:"ripple", pillar:"coral" },
    galaxy: { colors:["#202344","#605086","#433664","#f0d2ff","#8072ad","#cdafea","#79ecde"],
      bird:[[-23,1],[-15,-4],[-13,-9],[-5,-9],[-1,-13],[10,-12],[12,-7],[18,-5],[25,0],[17,5],[11,5],[7,12],[-5,12],[-13,8],[-17,5]],
      wing:[[-15,1],[-8,-9],[-2,-5],[6,-5],[9,-1],[-1,8],[-8,11]], terrain:"orbit", trail:"star", pillar:"orbit" },
    celestial: { colors:["#30325c","#a4799a","#645080","#fff1bf","#ad8ebf","#ffe39b","#f89376"],
      bird:[[-25,0],[-19,-7],[-12,-5],[-9,0],[-4,-5],[1,-5],[3,-11],[1,-19],[7,-15],[8,-10],[13,-11],[17,-17],[19,-13],[16,-7],[22,-5],[25,1],[21,6],[13,5],[9,12],[1,13],[-7,9],[-12,5],[-22,8]],
      wing:[[-17,2],[-13,-10],[-5,-7],[4,-12],[8,-4],[3,2],[-3,3],[-6,9],[-12,6]], terrain:"heaven", trail:"divine", pillar:"heaven" },
  };
  const reducedMotion=matchMedia("(prefers-reduced-motion: reduce)");

  const atlas = new Image();
  const bay = new Image();
  const sprites = new Image();
  const scenes = new Image();
  const sheetOrder=["sakura","nordic","egypt","tropical","cyber","inferno","atlantis","galaxy","celestial"];
  const sheetRows=new Map(sheetOrder.flatMap((name,index)=>
    ["bird","pipe","background","trail"].map(slot=>[name+"-"+slot,index])));
  atlas.src = "assets/images/vietnam-heritage.png";
  bay.src = "assets/images/ha-long.png";
  sprites.src = "assets/images/world-sprites.png";
  scenes.src = "assets/images/world-scenes.webp";
  const ready = Promise.allSettled([atlas,bay,sprites,scenes].map(image=>image.decode()));
  const loaded = image => image.complete && image.naturalWidth > 0;

  function lacBird(ctx, x, y, time) {
    const frame = reducedMotion.matches ? 0 : Math.floor(time / 92) % 6;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    // The engraved shoulder stays over the Classic bird centre across all six poses.
    ctx.drawImage(atlas, frame * 96, 0, 96, 96, Math.round(x)-29, Math.round(y)-29, 54, 54);
    ctx.restore();
  }

  function bamboo(ctx, x, y, w, h, top) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(top ? y+h : y));
    if (top) ctx.scale(1,-1);
    // Start the cut culms exactly at the gap. Tile outward so the nodes never swim.
    const tileHeight = Math.max(1, Math.round(124*w/52));
    const length = Math.ceil(h);
    const capHeight = Math.max(1, Math.round(13*w/52));
    for (let offset=capHeight; offset<length; offset+=tileHeight) {
      const part = Math.min(length-offset,tileHeight);
      ctx.drawImage(atlas, 0,96,52,124*part/tileHeight, 0,offset,w,part);
    }
    const cap = Math.min(length,capHeight);
    ctx.drawImage(atlas, 56,96,52,13*cap/capHeight, 0,0,w,cap);
    ctx.restore();
  }

  function haLong(ctx, w, h, time) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const sw = Math.min(288,432*w/h);
    const sh = Math.min(432,288*h/w);
    ctx.drawImage(bay, (288-sw)/2,(432-sh)*.75,sw,sh, 0,0,w,h);
    // Short, low-contrast glints on the foreground water.
    if (!reducedMotion.matches && h>w) {
      for (let i=0; i<6; i++) {
        const phase = (time/2800 + i*.37)%1;
        ctx.globalAlpha = .28*Math.sin(phase*Math.PI);
        ctx.fillStyle = "#f7eea7";
        ctx.fillRect(Math.round((.11+i*.156)*w + phase*5),Math.floor(h*(.925+i%3*.018)),4+i%3,1);
      }
    }
    ctx.restore();
  }

  function lotus(ctx, x, y, time) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (let i=0; i<4; i++) {
      const age = (time/970+i/4)%1;
      const px = x-17-38*age;
      const py = y+4+Math.sin(age*6.28+i*1.4)*5+age*4;
      ctx.save();
      const leading = Math.max(0, 1-age*2);
      ctx.globalAlpha = (.88+.08*leading)*(1-age*age);
      ctx.translate(Math.round(px),Math.round(py));
      ctx.rotate(.45*Math.sin(i+age*4));
      const width = 8+Math.round(2*Math.cos(i+age*5)+leading);
      ctx.drawImage(atlas,112,96,15,16,-width/2,-5,width,10);
      ctx.restore();
      if (i%2===0) {
        ctx.fillStyle = "#d5a665";
        ctx.globalAlpha = (1-age)*.56;
        ctx.fillRect(Math.round(px+4),Math.round(py-5),1,1);
      }
    }
    ctx.restore();
  }

  const polygon = (ctx, points, color, edge) => {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle=color;
    if(edge) {ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.lineJoin="round";ctx.stroke();}
    ctx.fill();
  };
  const rect = (ctx,x,y,w,h,color) => {ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h);};
  const star = (ctx,x,y,size,color) => {
    rect(ctx,x-size,y-1,size*2+1,3,color);
    rect(ctx,x-1,y-size,3,size*2+1,color);
  };
  const octagon = (ctx,x,y,r,color) => {
    const d=Math.floor(r/2);
    polygon(ctx,[[x-d,y-r],[x+d,y-r],[x+r,y-d],[x+r,y+d],
      [x+d,y+r],[x-d,y+r],[x-r,y+d],[x-r,y-d]],color);
  };
  function collection(id) {
    return art[id?.replace(/-(bird|pipe|background|trail)$/,"")];
  }
  function paintedBird(ctx,index,x,y,time) {
    const frame=reducedMotion.matches ? 0 : Math.floor(time/(index===8?145:105))%4;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(sprites,frame*96,index*128,96,96,Math.round(x)-27,Math.round(y)-27,54,54);
    ctx.restore();
  }
  function paintedPillar(ctx,index,x,y,w,h,top) {
    const sy=index*128, length=Math.ceil(h), crownHeight=Math.max(1,Math.round(36*w/52));
    const stride=Math.max(1,Math.round(96*w/52));
    ctx.save();
    ctx.translate(Math.round(x),Math.round(top?y+h:y));
    if(top) ctx.scale(1,-1);
    ctx.imageSmoothingEnabled=false;
    // Tile outwards from the opening so the capital stays attached to its collision edge.
    const crown=Math.min(crownHeight,length);
    ctx.drawImage(sprites,384,sy,52,36*crown/crownHeight,0,0,w,crown);
    for(let offset=crownHeight;offset<length;offset+=stride) {
      const part=Math.min(stride,length-offset);
      ctx.drawImage(sprites,448,sy,52,96*part/stride,0,offset,w,part);
    }
    ctx.restore();
  }
  function paintedSky(ctx,index,w,h,time) {
    const sx=index%3*288,sy=Math.floor(index/3)*432;
    const sw=Math.min(284,428*w/h),sh=sw*h/w;
    const drift=reducedMotion.matches?0:Math.sin(time/7200)*1.8;
    const left=sx+(288-sw)/2+drift, upper=sy+(432-sh)*.55;
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(scenes,left,upper,sw,sh,0,0,w,h);
    if(!reducedMotion.matches && index===1) {
      // Displace bands of the curtain by at most two source pixels, fading into the horizon.
      const strips=8;
      for(let band=0;band<strips;band++) {
        const pos=band*.47/strips, end=(band+1)*.47/strips;
        const y=Math.round(pos*h),height=Math.round(end*h)-y;
        if(height>0) ctx.drawImage(scenes,left+Math.sin(time/2700+pos*8)*(1.8-3*pos),upper+sh*pos,
          sw,sh*(end-pos),0,y,w,height);
      }
    }
    if(!reducedMotion.matches && index===7) {
      ctx.fillStyle="#e7faff";
      for(let i=0;i<5;i++) {
        ctx.globalAlpha=.35+.22*Math.sin(time/800+i);
        ctx.fillRect(Math.round(w*(.12+i*.17)+drift),Math.round(h*(.24+(i%3)*.19)),1,2);
      }
    }
    ctx.restore();
  }
  function paintedTrail(ctx,index,x,y,time) {
    const count=index===2 || index===7?6:4;
    const size=[9,10,7,10,10,11,10,9,13][index];
    ctx.save();ctx.imageSmoothingEnabled=false;
    for(let i=0;i<count;i++) {
      const age=(time/(index===4?680:1050)+i/count)%1;
      const wave=Math.sin(age*5+i*1.7);
      const px=x-16-age*39;
      const lift=index===3 || index===6 ? -age*12 : index===0 ? age*9 : 0;
      ctx.save();ctx.translate(Math.round(px),Math.round(y+wave*4+lift));
      ctx.globalAlpha=.9*(1-age*age);
      const scale=size*(1-age*.36)*(i%2?.72:1);
      const width=index===0?scale*(.74+.24*wave):scale;
      ctx.rotate(index===4?0:wave*(index===0?.6:.24));
      ctx.drawImage(sprites,512+i%2*20,index*128,18,18,-width/2,-scale/2,width,scale);
      ctx.restore();
    }
    ctx.restore();
  }
  function bird(ctx,id,x,y,time) {
    if (id==="vietnam-bird" && loaded(atlas)) return lacBird(ctx,x,y,time);
    if (sheetRows.has(id) && loaded(sprites)) return paintedBird(ctx,sheetRows.get(id),x,y,time);
    const row=collection(id);
    if(!row) return;
    const [dark,,mid,light,material,body,accent]=row.colors;
    const wingFrame=Math.round(Math.sin(time/85)*4);
    ctx.save();
    ctx.translate(Math.round(x),Math.round(y));
    if(row.terrain==="city" || row.terrain==="heaven") {
      rect(ctx,-19,-14+wingFrame,5,2,accent);
      rect(ctx,-24,-9+wingFrame,6,2,light);
    }
    polygon(ctx,row.bird,row.terrain==="islands"?dark:body,"#1e2337");
    polygon(ctx,[[-9,5],[4,2],[15,-1],[11,7],[4,11],[-4,10]],material);
    const px=row.bird.reduce((right,p)=>Math.max(right,p[0]),0);
    polygon(ctx,[[px-9,-3],[px-3,-4],[px,0],[px-3,3],[px-10,2]],accent);
    ctx.save();
    ctx.translate(0,wingFrame);
    polygon(ctx,row.wing,row.terrain==="islands"?mid:material,"#1e2337");
    rect(ctx,-9,-1,6,2,light);
    rect(ctx,-3,1,4,2,body);
    ctx.restore();
    rect(ctx,7,-7,7,6,"#1e2337");
    rect(ctx,7,-8,5,5,light);
    rect(ctx,10,-7,2,3,dark);
    if(row.terrain==="heaven") {
      polygon(ctx,[[16,2],[23,3],[26,1],[23,5],[17,5]],accent);
      rect(ctx,-11,3+wingFrame,4,2,accent);
    }
    ctx.restore();
  }
  function pipe(ctx,id,x,y,w,h,capAtBottom) {
    if (id==="vietnam-pipe" && h>0 && loaded(atlas)) return bamboo(ctx,x,y,w,h,capAtBottom);
    if (h>0 && sheetRows.has(id) && loaded(sprites)) return paintedPillar(ctx,sheetRows.get(id),x,y,w,h,capAtBottom);
    const row=collection(id);
    if(!row || h<=0) return;
    const [dark,,mid,light,material,,accent]=row.colors;
    x=Math.round(x); y=Math.round(y); h=Math.ceil(h);
    const cap=capAtBottom?y+Math.max(0,h-24):y;
    ctx.save();
    ctx.beginPath();ctx.rect(x-3,y,w+6,h);ctx.clip();
    rect(ctx,x,y,w,h,dark);
    rect(ctx,x+2,y,w-5,h,material);
    rect(ctx,x+6,y,5,h,light);
    rect(ctx,x+w-13,y,9,h,mid);
    for(let top=y;top<y+h;top+=28) {
      switch(row.pillar) {
        case "bamboo": rect(ctx,x+2,top+19,w-4,3,dark);rect(ctx,x+12,top+4,2,10,mid);break;
        case "torii": rect(ctx,x+9,top+4,w-18,4,dark);rect(ctx,x+14,top+8,3,8,accent);break;
        case "frost": polygon(ctx,[[x+9,top+24],[x+22,top+3],[x+32,top+11],[x+40,top+4],[x+31,top+21]],light);break;
        case "glyph": rect(ctx,x+22,top+3,3,17,mid);rect(ctx,x+17,top+8,11,3,mid);rect(ctx,x+33,top+11,5,5,accent);break;
        case "jungle": polygon(ctx,[[x+4,top+7],[x+18,top+10],[x+12,top+17],[x+5,top+16]],dark);rect(ctx,x+28,top+4,2,17,mid);break;
        case "neon": rect(ctx,x+17,top+4,19,18,dark);rect(ctx,x+20,top+6,4,13,accent);rect(ctx,x+29,top+7,3,3,light);break;
        case "magma": polygon(ctx,[[x+16,top],[x+23,top+6],[x+30,top+8],[x+26,top+16],[x+36,top+26],[x+23,top+21],[x+21,top+10]],accent);break;
        case "coral": rect(ctx,x+24,top+6,3,17,accent);rect(ctx,x+18,top+12,7,3,accent);rect(ctx,x+27,top+9,7,3,accent);break;
        case "orbit": octagon(ctx,x+25,top+12,8,mid);star(ctx,x+25,top+12,4,accent);break;
        case "heaven": polygon(ctx,[[x+25,top+4],[x+33,top+13],[x+25,top+21],[x+17,top+13]],dark);star(ctx,x+25,top+13,5,light);break;
      }
    }
    rect(ctx,x-3,cap,w+6,24,dark);
    rect(ctx,x-1,cap+2,w+2,19,material);
    rect(ctx,x,cap+3,w,4,light);
    rect(ctx,x+w-12,cap+8,10,11,mid);
    rect(ctx,x+4,cap+17,w-8,3,accent);
    ctx.restore();
  }
  function skyline(ctx,row,x,y,index) {
    const [dark,,mid,light,material]=row.colors;
    const variants={
      karst:[[0,40],[6,14],[18,5],[28,9],[40,38],[60,40]],
      fuji:[[0,40],[24,18],[38,1],[47,1],[70,40]],
      ice:[[0,40],[17,24],[25,2],[34,29],[43,12],[53,40]],
      pyramids:[[0,40],[29,1],[58,40]],
      islands:[[0,40],[9,28],[24,22],[39,25],[48,40]],
      city:[[0,40],[0,23],[10,23],[10,13],[18,13],[18,3],[27,3],[27,40],[42,40],[42,18],[52,18],[52,40]],
      volcano:[[0,40],[10,32],[24,9],[36,8],[48,31],[66,40]],
      ruins:[[0,40],[3,22],[9,22],[9,8],[36,8],[36,17],[43,17],[43,40]],
      orbit:[[0,40],[20,25],[39,20],[65,24],[82,40]],
      heaven:[[0,25],[10,14],[16,14],[22,7],[33,7],[45,16],[58,19],[52,29],[34,39],[19,34]],
    };
    polygon(ctx,variants[row.terrain].map(([a,b])=>[x+a,y+b]),mid);
    if(["fuji","ice","volcano","pyramids"].includes(row.terrain)) {
      polygon(ctx,[[x+23,y+15],[x+29,y+7],[x+36,y+7],[x+40,y+17],[x+32,y+14],[x+27,y+18]],material);
    }
    if(["city","ruins"].includes(row.terrain)) {
      for(let win=16;win<39;win+=7) rect(ctx,x+20,y+win,4,3,index%2?light:material);
    }
    if(row.terrain==="heaven") {rect(ctx,x+22,y+1,12,7,dark);rect(ctx,x+18,y+7,22,3,light);}
    if(row.terrain==="islands") {rect(ctx,x+21,y+11,4,15,dark);rect(ctx,x+16,y+9,14,4,material);}
  }
  function sky(ctx,id,w,h,time) {
    if (id==="vietnam-background" && loaded(bay)) return haLong(ctx,w,h,time);
    if (sheetRows.has(id) && loaded(scenes)) return paintedSky(ctx,sheetRows.get(id),w,h,time);
    const row=collection(id);
    if(!row) return;
    const [dark,horizon,mid,light,material,,accent]=row.colors;
    const gradient=ctx.createLinearGradient(0,0,0,h);
    gradient.addColorStop(0,dark);gradient.addColorStop(1,horizon);
    rect(ctx,0,0,w,h,gradient);
    octagon(ctx,w*.72,h*.33,Math.max(9,Math.floor(w*.13)),material);
    if(row.terrain==="orbit" || row.terrain==="ice") {
      ctx.globalAlpha=.48;
      polygon(ctx,[[0,h*.38],[w*.37,h*.22],[w*.69,h*.29],[w,h*.17],[w,h*.2],[w*.69,h*.33],[w*.37,h*.27]],accent);
      ctx.globalAlpha=1;
    }
    ctx.globalAlpha=.68;
    for(let i=0;i<13;i++) {
      const x=(i*59+19)%w, y=(i*31+13)%(h*.56);
      if(i%3===0) star(ctx,x,y,2,light);
      else rect(ctx,x,y,2,2,light);
    }
    ctx.globalAlpha=.36;
    for(let i=0;i<6;i++) {
      const x=(w+i*67-(time*.012%w))%w-10, y=h*(.42+(i%3)*.10);
      rect(ctx,x,y,34,5,light);rect(ctx,x+7,y-4,19,4,light);
    }
    ctx.globalAlpha=1;
    for(let i=-1;i<Math.ceil(w/52)+1;i++) {
      const x=i*52-(time*.018%52), y=h-38-(i%2===0?15:0);
      skyline(ctx,row,x,y,i);
    }
    for(let i=0;i<8;i++) {
      const x=(i*47+11+Math.floor(time*.009))%w;
      const y=h*(.73+(i%4)*.065);
      switch(row.terrain) {
        case "karst": rect(ctx,x,y+12,14+i%3*5,1,material);break;
        case "fuji": rect(ctx,x,y,2,2,light);rect(ctx,x+5,y-4,4,2,accent);break;
        case "ice": rect(ctx,x,y,2,2,light);break;
        case "pyramids": rect(ctx,x,y,16,1,material);rect(ctx,x+5,y+3,10,1,mid);break;
        case "islands": rect(ctx,x,y+4,16,2,light);rect(ctx,x+21,y+1,8,1,material);break;
        case "city": rect(ctx,x,y,11,1,material);rect(ctx,x+5,y-2,3,1,accent);break;
        case "volcano": rect(ctx,x,y-15-i%3*6,3,2,accent);break;
        case "ruins": rect(ctx,x,y-6,2,2,light);rect(ctx,x+7,y,2,2,material);break;
        case "orbit": rect(ctx,x,y-12,2+(i%3),1,accent);break;
        case "heaven": rect(ctx,x,y+2,17,2,material);rect(ctx,x+5,y,9,1,light);break;
      }
    }
    rect(ctx,0,h-5,w,5,mid);
  }
  function trail(ctx,id,x,y,time) {
    const row=collection(id);
    if(!row || reducedMotion.matches) return;
    if (id==="vietnam-trail" && loaded(atlas)) return lotus(ctx,x,y,time);
    if (sheetRows.has(id) && loaded(sprites)) return paintedTrail(ctx,sheetRows.get(id),x,y,time);
    const [,,mid,light,material,,accent]=row.colors;
    for(let i=0;i<7;i++) {
      const t=(time/105+i*.81)%6;
      const px=x-20-t*6;
      const py=y+Math.sin(i*2+t)*8+t;
      ctx.globalAlpha=.76-t*.095;
      const color=t<3?light:accent;
      switch(row.trail) {
        case "petal": polygon(ctx,[[px-3,py],[px,py-4],[px+6,py-3],[px+4,py],[px,py+3]],accent);break;
        case "blossom": star(ctx,px,py,3,material);rect(ctx,px-1,py-1,2,2,light);break;
        case "snow": star(ctx,px,py,4,light);rect(ctx,px-3,py-3,2,2,accent);rect(ctx,px+2,py+2,2,2,accent);break;
        case "dust": rect(ctx,px,py,i%2?2:4,2,color);rect(ctx,px-3,py+4,1,1,material);break;
        case "bubble": ctx.strokeStyle=light;ctx.lineWidth=1;ctx.strokeRect(Math.round(px),Math.round(py),4+t*.4,4+t*.4);break;
        case "digital": rect(ctx,px-4,py,8,2,accent);rect(ctx,px+3,py-4,4,4,light);rect(ctx,px-6,py+4,3,2,material);break;
        case "ember": polygon(ctx,[[px-4,py+3],[px+2,py+2],[px+6,py-5],[px+1,py-3]],accent);rect(ctx,px,py,3,2,material);break;
        case "ripple": rect(ctx,px-6,py,13,1,light);rect(ctx,px-3,py-3,9,1,material);rect(ctx,px+2,py+3,6,1,accent);break;
        case "star": star(ctx,px,py,i%2?2:5,color);rect(ctx,px-5,py+4,2,2,material);break;
        case "divine": rect(ctx,px-3,py-4,7,2,light);rect(ctx,px-5,py-2,2,5,accent);rect(ctx,px-3,py+3,7,2,color);break;
      }
    }
    ctx.globalAlpha=1;
  }
  function preview(ctx,selection,time=0) {
    const w=ctx.canvas.width,h=ctx.canvas.height,field=h-20;
    if(selection.background) sky(ctx,selection.background,w,field,time);
    else {
      rect(ctx,0,0,w,field,"#4c9b9e");
      rect(ctx,0,field-16,w,16,"#72cba2");
      rect(ctx,21,31,38,6,"#e6f3dc");
      rect(ctx,17,37,52,6,"#c9e8d6");
    }
    const column=selection.pipe;
    if(column) {
      pipe(ctx,column,w-54,0,39,field*.25,true);
      pipe(ctx,column,w-54,field*.72,39,field*.28,false);
    } else {
      rect(ctx,w-51,0,36,field*.23,"#3e7751");rect(ctx,w-53,field*.23,40,7,"#75bd53");
      rect(ctx,w-51,field*.75,36,field*.25,"#3e7751");rect(ctx,w-53,field*.71,40,7,"#75bd53");
    }
    const x=w*.43,y=field*.53+Math.sin(time/460)*4;
    if(selection.trail) trail(ctx,selection.trail,x,y,time);
    if(selection.bird) bird(ctx,selection.bird,x,y,time);
    else {
      octagon(ctx,x,y,11,"#3a3241");octagon(ctx,x,y,9,"#ffdc5e");
      rect(ctx,x+1,y-5,6,6,"#fff5d6");rect(ctx,x+4,y-4,2,4,"#293749");
      rect(ctx,x+6,y,8,4,"#f4854b");
    }
    rect(ctx,0,field,w,20,"#d5bc78");rect(ctx,0,field,w,5,"#344f4d");rect(ctx,0,field+5,w,5,"#8bbb67");
  }
  function thumb(ctx,item,time=0) {
    const w=ctx.canvas.width,h=ctx.canvas.height;
    const row=collection(item.id);
    if(!row) return;
    if(item.slot==="background") sky(ctx,item.id,w,h,time);
    else {
      rect(ctx,0,0,w,h,row.colors[0]);
      if(item.slot==="bird") {
        ctx.save();ctx.translate(w/2,h/2);const scale=Math.min(w/65,h/51);
        ctx.scale(scale,scale);bird(ctx,item.id,0,0,time);ctx.restore();
      }
      if(item.slot==="pipe") pipe(ctx,item.id,w/2-19,3,38,h-3,false);
      if(item.slot==="trail") {
        ctx.save();ctx.translate(w/2,h*.42);const scale=Math.min(w/62,h/37);
        ctx.scale(scale,scale);
        if(item.id==="vietnam-trail" && loaded(atlas)) lotus(ctx,36,0,220);
        else if(sheetRows.has(item.id) && loaded(sprites)) paintedTrail(ctx,sheetRows.get(item.id),36,0,220);
        else trail(ctx,item.id,36,0,220);
        ctx.restore();
      }
    }
  }
  function cover(ctx,selection) {
    const w=ctx.canvas.width,h=ctx.canvas.height;
    sky(ctx,selection.background,w,h,0);
    ctx.save();
    ctx.translate(w*.33,h*.51);
    const zoom=Math.min(w/92,h/62);
    ctx.scale(zoom,zoom);
    bird(ctx,selection.bird,0,0,0);
    ctx.restore();
  }
  return {bird,pipe,sky,trail,preview,thumb,cover,ready,has:id=>Boolean(collection(id))};
})();
