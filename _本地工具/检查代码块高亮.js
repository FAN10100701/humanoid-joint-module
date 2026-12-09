/* 代码块高亮防回归(V2.2.37,补第一轮遗留 ③)
   第一轮做完高亮后只做了人工目检,没有自动防线。这里断言三条不变量:
     1. 「不该染色的示意图/公式」必须保持 0 个高亮 span
     2. 「该染色的真代码」必须被识别并着色
     3. 复制按钮必须存在,且复制文本不得混入按钮文字
   做法:静态检查 site.js 的判定逻辑仍在(防止有人误删否决规则),
        真正的端到端判定交给浏览器实测(见 _blender-scripts/verify_code.py)。
   用法: node _本地工具/检查代码块高亮.js
*/
var fs = require('fs'), path = require('path');
var ROOT = process.cwd();
var SITE = path.join(ROOT, '_assets', 'site.js');
var t = fs.readFileSync(SITE, 'utf8');
var bad = [];

/* 不变量 1:否决规则必须在 */
if(!/var\s+SL_VETO\s*=/.test(t)) bad.push('SL_VETO 缺失:示意图/公式会被染色');
/* 不变量 2:希腊字母与上下标必须被否决(公式推导的核心特征) */
if(!/[θψφλτωΔΩπΣ]/.test(t)) bad.push('SL_VETO 缺希腊字母:公式推导会被染色');
if(!/[⁻¹²³ᵀ⁺]/.test(t)) bad.push('SL_VETO 缺上下标:矩阵/伪逆会被染色');
/* 不变量 3:box-drawing 必须按占比判定,不能「出现即否决」
   (实测 Verilog 状态机代码里混有少量 ─ │ 装饰字符,出现即否决会把 16/16 压到 13/16) */
var vetoBlock = t.match(/var\s+SL_VETO\s*=\s*\[([\s\S]*?)\];/);
if(!vetoBlock) bad.push('SL_VETO 结构无法解析');
else {
  var vb = vetoBlock[1];
  if(/[├└│┌┐┘┬┴┼─━]/.test(vb) && !/占比|ratio|density/i.test(t)) {
    bad.push('box-drawing 疑似「出现即否决」:会误伤含装饰字符的真代码');
  }
}
/* 不变量 4:pre.mermaid 必须跳过(会被渲染成图,染色会破坏) */
if(!/mermaid/.test(t)) bad.push('未跳过 pre.mermaid:会被染色破坏');
/* 不变量 5:复制按钮必须存在 */
if(!/slCopyText|navigator\.clipboard/.test(t)) bad.push('复制功能缺失');
/* 不变量 6:复制文本必须摘掉按钮自身(否则剪贴板混入「复制」二字) */
if(!/querySelector\(['"]\.sl-copy-btn['"]\)|removeChild|cloneNode/.test(t)) {
  bad.push('复制文本未摘除按钮自身:剪贴板会混入按钮文字');
}
/* 不变量 7:语言规则必须覆盖主要语言 */
['c', 'verilog', 'py', 'sh', 'js'].forEach(function(lang){
  if(!new RegExp('id\\s*:\\s*["\']' + lang + '["\']').test(t)) {
    bad.push('语言规则缺失: ' + lang);
  }
});

if(bad.length){
  console.log('FAIL  代码块高亮防回归');
  bad.forEach(function(b){ console.log('   HL: ' + b); });
  process.exit(1);
}
console.log('PASS  代码块高亮防回归  (7 项不变量全部在位)');
