/* 用法：node _本地工具/校验首屏与实验.js */
"use strict";
var fs = require("fs"), path = require("path");
function read(file){ return fs.readFileSync(path.join(__dirname, "..", file), "utf8"); }
function check(ok, message){
  console.log((ok ? "PASS " : "FAIL ") + message);
  if(!ok) process.exitCode = 1;
}
var index = read("index.html"), sw = read("sw.js");
var dir = "00_3D解剖/", app = read(dir+"js/app.module.js");
var lab = read(dir+"关节执行器内部原理3D实验室.html");
check(!/<(?:link|script)\b[^>]+(?:three\.module|chibi-robot|RoomEnvironment)/i.test(index) &&
  /wake\.onclick[\s\S]*?import\("\.\/00_3D解剖\/lib\/three\.module\.min\.js"\)/.test(index), "首页 3D 只在点击后启动");
var activate = sw.split('self.addEventListener("activate"')[1] || "";
check(!/setTimeout|LAZY_PRECACHE/.test(activate.split('self.addEventListener("message"')[0]) &&
  /warm-offline/.test(activate), "后台补装不阻塞 SW 激活");
check(/preload=all[^{}]*\{\s*preloadReducers\(2500\);\s*preloadRobots/.test(app), "整机页仅主动预载其他机型");
function count(file){
  var xml = read(dir+"models/h1/"+file+".urdf").replace(/<!--[\s\S]*?-->/g,"");
  return (xml.match(/<joint\s[^>]*\btype="revolute"/g)||[]).length;
}
check(count("h1")===19 && count("h1_with_hand")===45, "本体与带手模型关节计数分开");
check(/rotor\.rotation\.z=LAB.angle/.test(lab) && /setAngle\(n\)[\s\S]*?7\*n/.test(lab) &&
  /LAB\.lab!==3 && !LAB\.paused/.test(lab), "角度演示按七对极换算，静态视图不连续渲染");
