var c = document.getElementById("c");
var ctx = c.getContext("2d");

var type = 0;
var glow = 0;
var flick = 0;
var beacon = 0;

var sun = new Image();
var moon = new Image();

var build_width;
var build_height;
var pole_height;
var spacing;

function init() {
  sun.src = 'js/images/sun.png';
  moon.src = 'js/images/moon.png';
  window.requestAnimationFrame(draw);
}

function getMousePosition(canvas, event) {
       let rect = canvas.getBoundingClientRect();
       let x = event.clientX - rect.left;
       let y = event.clientY - rect.top;

       if(x>c.width-110 && y<100){
          if(type){
            type = 0;
            //dawn();
            document.documentElement.setAttribute('data-theme','light');
          }else{
            type = 1;
            //dusk();
            document.documentElement.setAttribute('data-theme','dark');
          }
       }else if(x<build_width && y>build_height){
          glow++;
       }else if(x>build_width+30 && x< build_width+150 && y>pole_height && y<pole_height+50){
          flick++;
       }
 }

 let canvasElem = document.querySelector("canvas");

 canvasElem.addEventListener("mousedown", function(e)
 {
     getMousePosition(canvasElem, e);
 });

function draw()
{
  c.height = window.innerHeight;//y
  c.width = window.innerWidth;//x
  build_width = c.width*0.2;
  build_height = c.height*0.2
  pole_height = c.height*0.7
  spacing = c.width*0.04;

  if(type){
    night();
  }else{
    day();
  }
}

init();
