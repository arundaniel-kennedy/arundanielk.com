
function windo_glow_dawn() {
  if(glow>0){
    if(Math.random()>0.85){
      ctx.shadowBlur = 8;
      ctx.shadowColor = 'rgba(255, 255, 159, 0.8)';
      ctx.fillStyle = 'rgba(255, 255, 159, 0.8)';
    }
    glow++;
    if(glow>1500){
      glow = 0;
    }
  }else{
    ctx.shadowBlur = 10;
    ctx.shadowColor = 'rgba(255, 255, 159, 0.8)';
    ctx.fillStyle = 'rgba(255, 255, 159, 0.8)';
  }
}

function windo_build_dawn() {
  for(j=0;j<1000;j+=120){
    for(i=30;i<c.height-build_height;i+=130){
      windo_glow();
      ctx.fillRect(build_width-spacing-100-j , build_height+i ,100,100 );
    }
  }
}

function dawn_build() {
  ctx.shadowBlur = 0;
  ctx.shadowColor = "white";
  ctx.fillStyle = 'rgba(48, 66, 67, 1)';
  ctx.fillRect(0 , build_height ,build_width,c.height );
}

function remove_moon() {
  ctx.shadowBlur = 130;
  ctx.shadowColor = "white";
  ctx.drawImage(moon, c.width-110,-100,200,180);
}

function dawn_sky() {
  ctx.fillStyle = 'rgba(0, 0, 0,1)';
  ctx.fillRect(0 ,0 ,c.width ,c.height );
}

function lamp_control_dawn() {
  if(flick>0){
    if(Math.random()>0.5){
      ctx.shadowBlur = 50;
      ctx.shadowColor = "rgba(255, 255, 153, 1)";
      ctx.fillStyle = 'rgba(255, 255, 153, 1)';
      ctx.fill();
    }
    if(flick>50){
      flick = 0;
    }else{
      flick++;
    }
  }else{
    ctx.shadowBlur = 50;
    ctx.shadowColor = "rgba(255, 255, 153, 1)";
    ctx.fillStyle = 'rgba(255, 255, 153, 1)';
    ctx.fill();
  }
}

function street_light_dawn() {
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(70, 70, 71, 1)';
  ctx.fillRect(build_width+30  ,pole_height ,10 ,c.height );
  ctx.fillRect(build_width+30  ,pole_height ,120 ,10 );
  ctx.beginPath();
  ctx.arc(build_width+105,pole_height+10 , 40, 0, Math.PI);
  ctx.closePath();
  lamp_control();
}

function beacon_light_dawn() {
  beacon++;
  if(beacon>15){
    ctx.shadowBlur = 30;
    ctx.shadowColor = "rgba(178, 56, 73, 1)";
    ctx.fillStyle = 'rgba(178, 56, 73, 1)';
    ctx.fill();
    if(beacon>35){
      beacon=0;
    }
  }
}

function beacon_build_dawn() {
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(70, 70, 71, 1)';
  ctx.fillRect(build_width-30  ,build_height-8 ,30 ,8 );
  ctx.beginPath();
  ctx.arc(build_width-14.5,build_height-8 , 14, Math.PI , 2*Math.PI);
  ctx.closePath();
  beacon_light();
}

function trunk_dawn() {
  ctx.beginPath();
  ctx.moveTo(build_width-220,c.height);
  ctx.lineTo(build_width-200,pole_height);
  ctx.lineTo(build_width-260,build_height+100);
  ctx.lineTo(build_width-170,pole_height-20);
  ctx.lineTo(build_width+20,pole_height-140);
  ctx.lineTo(build_width-130,pole_height+10);
  ctx.lineTo(build_width-130,pole_height+200);
  ctx.lineTo(build_width+70,pole_height+150);
  ctx.lineTo(build_width-130,c.height);
  ctx.stroke();
  ctx.closePath();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(105, 86, 78, 0.5)';//'rgba(178, 56, 73, 1)';
  ctx.fill();
}

function branch1_dawn() {
  ctx.beginPath();
  ctx.arc(build_width+70,pole_height+150, 90, 0 , 2*Math.PI);
  ctx.closePath();
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'rgba(78, 110, 49, 0.5)';//"rgba(178, 56, 73, 1)";
  ctx.fillStyle = 'rgba(78, 110, 49, 0.5)';//'rgba(178, 56, 73, 1)';
  ctx.fill();
}

function branch2_dawn() {
  ctx.beginPath();
  ctx.arc(build_width+20,pole_height-140, 130, 0 , 2*Math.PI);
  ctx.closePath();
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'rgba(78, 110, 49, 0.5)';//"rgba(178, 56, 73, 1)";
  ctx.fillStyle = 'rgba(78, 110, 49, 0.5)';//'rgba(178, 56, 73, 1)';
  ctx.fill();
}

function tree_dawn() {
  trunk_night();
  branch1_night();
  branch2_night();
}

function icon_changes_dawn() {
  document.getElementById('github').src = "assets/g.svg";
  document.getElementById('html').src = "skills/html_dark.svg";
  document.getElementById('css').src = "skills/css_dark.svg";
  document.getElementById('js').src = "skills/js_dark.svg";
  document.getElementById('node').src = "skills/node_dark.svg";
  document.getElementById('flask').src = "skills/flask_dark.svg";
  document.getElementById('jsp').src = "skills/jsp_dark.svg";
}

function dawn() {
  icon_changes_night();
  night_sky();
  tree_night();
  night_build();
  windo_build();
  set_moon();
  street_light_night();
  beacon_build_night();
  window.requestAnimationFrame(draw);
}
