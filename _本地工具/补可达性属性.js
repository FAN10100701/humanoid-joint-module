/* 可达性加固:给「非语义元素 + onclick」补 role/tabindex/aria + 全局键盘委托。
   为什么不改 <button>:这些元素有各自的渐变背景/内边距/字号样式,换标签会引入视觉回归。
   做法:
     1. HTML 侧只补静态属性(role="button" tabindex="0" aria-expanded),零脚本、零样式影响
     2. 键盘行为走 site.js 的**一处**委托(Enter/Space 触发 click),避免 22 处重复内联
   幂等:已带 role="button" 的跳过。
   用法: node _本地工具/补可达性属性.js [--write]
*/
var fs = require('fs'), path = require('path');
var ROOT = process.cwd();
var WRITE = process.argv.indexOf('--write') >= 0;

/* 只处理已确认的 3 个文件(其余页面零命中)。
   注意:00_3D解剖/电机编码器与灵巧手3D拆解.html 的那 1 处 onclick 在 **JS 字符串**里
   (buildTree 动态拼的零件条目),正则会把字符串内容当 HTML 标签改写 —— 必须手改,
   故不列入本脚本。 */
var TARGETS = [
  '01_理论入门/01_整体知识框架_思维导图.html',
  '04_软件与算法/19_FOC算法完全图解_流程与运行图.html',
  '04_软件与算法/16_现代控制理论_状态空间到MPC.html'
];

var total = 0, changed = 0;
TARGETS.forEach(function(rel){
  var f = path.join(ROOT, rel);
  if(!fs.existsSync(f)){ console.log('跳过(不存在):', rel); return; }
  var t = fs.readFileSync(f, 'utf8');
  var n = 0;
  /* 匹配 <div|span|li ... onclick="..."> 且尚无 role= */
  var out = t.replace(/<(div|span|li|p|td|section)\b((?:[^>]*?\s)?onclick\s*=\s*"[^"]*")(\s*[^>]*?)>/gi,
    function(m, tag, onclickAttr, rest){
      if(/\brole\s*=/.test(rest) || /\brole\s*=/.test(onclickAttr)) return m;
      if(/\btabindex\s*=/.test(rest) || /\btabindex\s*=/.test(onclickAttr)) return m;
      n++;
      /* aria-expanded 初始值:折叠面板由 JS 维护,先给 true,后续由 toggleMyBranch 同步 */
      var aria = /toggleMyBranch/.test(onclickAttr) ? ' aria-expanded="true"' : '';
      return '<' + tag + onclickAttr + ' role="button" tabindex="0"' + aria + rest + '>';
    });
  total += n;
  if(n > 0){
    changed++;
    if(WRITE) fs.writeFileSync(f, out, 'utf8');
  }
  console.log((WRITE ? '已改 ' : '将改 ') + n + ' 处  ' + rel);
});
console.log('\n合计', total, '处,涉及', changed, '个文件');
if(!WRITE) console.log('(干跑,加 --write 实际写入)');
