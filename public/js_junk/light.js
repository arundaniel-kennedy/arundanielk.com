
function windo() {
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(60, 60, 61, 0.4)';
  for(j=0;j<1000;j+=120){
    for(i=30;i<c.height-build_height;i+=130){
      ctx.fillRect(build_width-spacing-100-j , build_height+i ,100,100 );
    }
  }
}

function day_build() {
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(122, 158, 159, 1)';
  ctx.fillRect(0 , build_height ,build_width,c.height );
}

function set_sun() {
  ctx.shadowBlur = 130;
  ctx.shadowColor = "yellow";
  ctx.drawImage(sun, c.width-110,-100,200,180);
}

function day_sky() {
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(135, 206, 235, 0.7)';
  ctx.fillRect(0 ,0 ,c.width ,c.height );
}

function street_light_day() {
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(70, 70, 71, 1)';
  ctx.fillRect(build_width+30  ,pole_height ,10 ,c.height );
  ctx.fillRect(build_width+30  ,pole_height ,120 ,10 );
  ctx.beginPath();
  ctx.arc(build_width+105,pole_height+10 , 40, 0, Math.PI);
  ctx.closePath();
  ctx.shadowBlur = 0;
  ctx.shadowColor = "rgba(180, 180, 179, 1)";
  ctx.fillStyle = 'rgba(180, 180, 179, 1)';
  ctx.fill();
}

function beacon_build() {
  ctx.fillStyle = 'rgba(70, 70, 71, 1)';
  ctx.fillRect(build_width-30  ,build_height-10 ,30 ,10 );
  ctx.beginPath();
  ctx.arc(build_width-15,build_height-10 , 14, Math.PI , 2*Math.PI);
  ctx.closePath();
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'rgba(180, 180, 179, 1)';//"rgba(178, 56, 73, 1)";
  ctx.fillStyle = 'rgba(180, 180, 179, 1)';//'rgba(178, 56, 73, 1)';
  ctx.fill();
}

function branch1() {
  ctx.beginPath();
  ctx.arc(build_width+70,pole_height+150, 90, 0 , 2*Math.PI);
  ctx.closePath();
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'rgba(96, 148, 51, 0.6)';//"rgba(178, 56, 73, 1)";
  ctx.fillStyle = 'rgba(96, 148, 51, 0.9)';//'rgba(178, 56, 73, 1)';
  ctx.fill();
}

function trunk_day() {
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
  ctx.fillStyle = 'rgba(105, 86, 78, 1)';//'rgba(178, 56, 73, 1)';
  ctx.fill();
}

function branch2() {
  ctx.beginPath();
  ctx.arc(build_width+20,pole_height-140, 130, 0 , 2*Math.PI);
  ctx.closePath();
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'rgba(96, 148, 51, 0.6)';//"rgba(178, 56, 73, 1)";
  ctx.fillStyle = 'rgba(96, 148, 51, 0.9)';//'rgba(178, 56, 73, 1)';
  ctx.fill();
}

function tree_day() {
  trunk_day();
  branch2();
  branch1();
}

function icon_changes_day(){
  document.getElementById('github').src = "assets/g2.svg";
  document.getElementById('html').src = "skills/html.svg";
  document.getElementById('css').src = "skills/css.svg";
  document.getElementById('js').src = "skills/js.svg";
  document.getElementById('node').src = "skills/node.svg";
  document.getElementById('flask').src = "skills/flask.svg";
  document.getElementById('jsp').src = "skills/jsp.svg";
}

function day() {
  icon_changes_day();
  day_sky();
  set_sun();
  tree_day();
  day_build();
  windo();
  street_light_day();
  beacon_build();
  window.requestAnimationFrame(draw);
}
