/* 版本日志外移:把 index.html 里 93 个 <details class="faq"> 抽到独立片段文件,
   首页只留占位 + 滚动按需 fetch 注入(V2.2.37,第二轮性能)。
   - 不改任何文案,只搬位置
   - #version 锚点与「当前版本」块留在首页,4 处入口链接不失效
   - 片段文件放在 _assets/ 下(站点既有静态目录,同源可 fetch)
   用法: node _本地工具/外移首页版本日志.js [--write]
*/
var fs = require('fs'), path = require('path');
var ROOT = process.cwd();
var IDX = path.join(ROOT, 'index.html');
var OUTFILE = path.join(ROOT, '_assets', 'changelog-fragment.html');
var WRITE = process.argv.indexOf('--write') >= 0;

var t = fs.readFileSync(IDX, 'utf8');
var lines = t.split('\n');

/* 定位:第一个 <details 到最后一个 </details> 所在行 */
var first = -1, last = -1;
for (var i = 0; i < lines.length; i++) {
  if (/<details/.test(lines[i])) { if (first < 0) first = i; }
  if (/<\/details>/.test(lines[i])) { last = i; }
}
if (first < 0 || last < 0) { console.log('未找到 details 块'); process.exit(1); }

var block = lines.slice(first, last + 1).join('\n');
var rest = lines.slice(0, first).concat([
  '      <!-- 版本日志按需加载(V2.2.37):93 条 details 共 70KB,占首页 42.8%。',
  '           首屏只留骨架,滚动到附近时由 site.js fetch 注入 _assets/changelog-fragment.html。',
  '           #version 锚点与「当前版本」块仍在首页,顶栏/抽屉/页脚 4 处入口不失效。 -->',
  '      <div id="verHistLazy" data-src="_assets/changelog-fragment.html">',
  '        <div class="ver-lazy-hint" style="font-size:12.5px;color:#6b7280;padding:10px 0">版本历史加载中…</div>',
  '      </div>'
], lines.slice(last + 1)).join('\n');

console.log('原 index.html 字符:', t.length);
console.log('details 块行:', (first + 1) + '-' + (last + 1), ' 字符:', block.length);
console.log('外移后 index.html 字符:', rest.length, ' 减少:', t.length - rest.length,
            ' (' + ((t.length - rest.length) / t.length * 100).toFixed(1) + '%)');
console.log('片段文件:', path.relative(ROOT, OUTFILE), ' 字符:', block.length);

if (WRITE) {
  fs.writeFileSync(OUTFILE, block, 'utf8');
  fs.writeFileSync(IDX, rest, 'utf8');
  console.log('\n已写入。');
} else {
  console.log('\n(干跑,加 --write 实际写入)');
}
