/* ============================================================
   补全SEO元信息.js —— 为内容页批量补 meta description / og / canonical
   ------------------------------------------------------------
   为什么：全站 122 个 HTML 只有 5 个有 meta description、0 个 canonical、
   1 个 og:title。搜索引擎与社交分享拿不到摘要,收录与点击率受损。

   数据源（全部是站内既有单源,不新造数据）：
     - _assets/page-meta.js  → SITE_PAGE_META[pageId].goals（每页学习目标,作摘要）
     - _assets/site-sections.js → 板块名（拼进摘要后缀）
     - sitemap.xml           → 规范 URL（canonical 必须与 sitemap 一致）
     - 各页 <title>          → og:title

   幂等：已存在的同名标签整行替换,不重复插入。
   只动 <head> 里 </title> 之后的一小段,不改 body / 不改脚本。

   用法（从仓库根运行）：
     node _本地工具/补全SEO元信息.js            # 干跑,只报告不写盘
     node _本地工具/补全SEO元信息.js --write    # 实际写入
   ============================================================ */
var fs = require('fs'), path = require('path'), vm = require('vm');

var ROOT = path.resolve(__dirname, '..');
var WRITE = process.argv.indexOf('--write') > -1;
var SITE = 'https://cyco.top/';
var MAX_DESC = 150;                 /* 摘要长度上限(中文字符),留出后缀空间 */

/* ---------- 1. 读单源数据 ---------- */
function loadWindowJson(file, key){
  var ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx);
  return ctx.window[key] || {};
}
var PAGE_META = loadWindowJson('_assets/page-meta.js', 'SITE_PAGE_META');
var SECTIONS  = loadWindowJson('_assets/site-sections.js', 'SITE_SECTIONS');

/* pageId -> 板块名 */
var SEC_OF = {};
SECTIONS.forEach(function(s){ (s.ids || []).forEach(function(id){ SEC_OF[id] = s.name; }); });

/* 相对路径 -> 规范 URL（来自 sitemap,避免手写 URL 漂移） */
var SITEMAP = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
var CANON = {};
SITEMAP.replace(/<loc>([^<]+)<\/loc>/g, function(_, loc){
  var rel = decodeURIComponent(loc.replace(SITE, ''));
  if(rel){ CANON[rel] = loc; }
  return '';
});

/* ---------- 2. 扫页面 ---------- */
/* 不改的目录/文件:本地工具(不部署)、页面模板(改了会污染新建页)、404(不该有 canonical) */
var SKIP_DIRS  = ['.git', 'node_modules', '_本地工具', 'out', 'docs'];
var SKIP_FILES = ['_assets/页面模板.html', '404.html'];

function walk(dir, out){
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function(e){
    if(e.name.charAt(0) === '.' && e.name !== '.') return;
    var p = path.join(dir, e.name);
    var rel = path.relative(ROOT, p).split(path.sep).join('/');
    if(e.isDirectory()){
      if(SKIP_DIRS.indexOf(e.name) > -1) return;
      walk(p, out);
    }
    else if(/\.html?$/i.test(e.name)){
      if(SKIP_FILES.indexOf(rel) > -1) return;
      out.push(p);
    }
  });
  return out;
}
var files = walk(ROOT, []).sort();

/* ---------- 3. 工具 ---------- */
function esc(s){
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function clip(s, n){
  s = String(s).replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
/* 把一行里的整段标签去掉（用于重写,避免重复堆叠） */
function stripTag(html, re){ return html.replace(re, ''); }

var BLOCK = {
  desc:   /[ \t]*<meta\s+name="description"[^>]*>\r?\n?/gi,
  ogt:    /[ \t]*<meta\s+property="og:title"[^>]*>\r?\n?/gi,
  ogd:    /[ \t]*<meta\s+property="og:description"[^>]*>\r?\n?/gi,
  ogtp:   /[ \t]*<meta\s+property="og:type"[^>]*>\r?\n?/gi,
  canon:  /[ \t]*<link\s+rel="canonical"[^>]*>\r?\n?/gi
};

/* ---------- 4. 逐页处理 ---------- */
var stat = { total: 0, written: 0, skipped: 0, noMeta: 0, noCanon: 0, changed: [] };
var report = [];

files.forEach(function(fp){
  var rel = path.relative(ROOT, fp).split(path.sep).join('/');
  var html = fs.readFileSync(fp, 'utf8');
  stat.total++;

  /* 首页与已带完整 og 的页面跳过（首页由人工维护,勿覆盖） */
  if(rel === 'index.html'){ stat.skipped++; return; }
  if(!/<title>[^<]+<\/title>/i.test(html)){ stat.skipped++; return; }

  var title = (html.match(/<title>([^<]+)<\/title>/i) || [])[1] || '';
  var pageId = (html.match(/pageId\s*:\s*["']([^"']+)["']/) || [])[1] || '';
  var meta = PAGE_META[pageId];
  if(!meta){ stat.noMeta++; report.push('  [无 page-meta] ' + rel + ' (pageId=' + (pageId || '未声明') + ')'); }

  /* 摘要:学习目标串 + 板块后缀;无 page-meta 时退回标题 */
  var sec = SEC_OF[pageId] || '';
  var desc;
  if(meta && meta.goals && meta.goals.length){
    desc = clip(meta.goals.join('；'), MAX_DESC) + (sec ? '。人形机器人学习站·' + sec + '。' : '。人形机器人学习站。');
  } else if(/\/index\.html$/.test(rel) && rel !== 'index.html'){
    /* 板块落地页:没有 page-meta,用板块名 + 目录内页数拼一句实的 */
    var dirName = rel.replace(/\/index\.html$/, '');
    var cnt = files.filter(function(f){
      return f.indexOf(path.join(ROOT, dirName) + path.sep) === 0 && !/index\.html$/i.test(f);
    }).length;
    desc = clip(title.replace(/^人形机器人学习站\s*[·・]\s*/, '') +
                 (cnt ? '板块,共 ' + cnt + ' 个学习页面' : ''), MAX_DESC) + '。人形机器人学习站。';
  } else {
    desc = clip(title.replace(/^人形机器人学习站\s*[·・]\s*/, ''), MAX_DESC) + '。人形机器人学习站。';
  }
  if(desc.length > 200){ desc = desc.slice(0, 199) + '…'; }

  /* 规范 URL:优先取 sitemap 里的写法 */
  var canon = CANON[rel];
  if(!canon){ stat.noCanon++; report.push('  [无 sitemap 条目] ' + rel); }

  /* 幂等:先清掉旧的同名标签,再在 </title> 后统一插入 */
  var out = html;
  Object.keys(BLOCK).forEach(function(k){ out = stripTag(out, BLOCK[k]); });

  var lines = ['<meta name="description" content="' + esc(desc) + '">'];
  lines.push('<meta property="og:title" content="' + esc(title) + '">');
  lines.push('<meta property="og:description" content="' + esc(desc) + '">');
  lines.push('<meta property="og:type" content="article">');
  if(canon){ lines.push('<link rel="canonical" href="' + esc(canon) + '">'); }
  var ins = lines.join('\n');

  out = out.replace(/(<title>[^<]*<\/title>)/i, function(m){ return m + '\n' + ins; });

  if(out === html){ stat.skipped++; return; }
  stat.written++;
  stat.changed.push(rel);
  if(WRITE){ fs.writeFileSync(fp, out, 'utf8'); }
});

/* ---------- 5. 报告 ---------- */
console.log('=== 补全SEO元信息 ' + (WRITE ? '[写入]' : '[干跑,加 --write 才写盘]') + ' ===');
console.log('扫描 HTML: ' + stat.total);
console.log('需改写:    ' + stat.written);
console.log('跳过:      ' + stat.skipped + '（首页/无 title/已最新）');
console.log('无 page-meta 数据: ' + stat.noMeta);
console.log('无 sitemap 条目:   ' + stat.noCanon);
if(report.length){ console.log('--- 明细 ---'); report.slice(0, 40).forEach(function(l){ console.log(l); }); }
if(!WRITE && stat.changed.length){
  console.log('--- 将改写的文件（前 12 个）---');
  stat.changed.slice(0, 12).forEach(function(f){ console.log('  ' + f); });
}
