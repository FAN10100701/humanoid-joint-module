/* ============================================================
   人形机器人学习站 · 全站共享脚本
   功能: 顶部导航注入 / 面包屑 / 上一篇下一篇 / 页脚 /
         自测题判分 / 全站搜索(Ctrl+K) / 学习进度打卡
   用法: 每个页面在 <body> 末尾引入
         <script src="../_assets/site.js"></script>
         并在 head 中定义 window.PAGE 配置(见 _assets/页面模板.html)
   ============================================================ */
(function(){
  "use strict";
  var S = window.Site = window.Site || {};
  var STORE = "humanoid-site-progress-v1";

  /* 全站导航(相对站点根目录) */
  /* V2.1.15:板块条目改为首页对应板块锚点(此前「学习工具」等直达某子页,
     用户预期是回到首页对应板块;锚点在二级目录页拼接为 ../index.html#secN) */
  S.NAV = [
    { t:"首页",     u:"index.html" },
    { t:"3D解剖",   u:"index.html#sec0" },
    { t:"理论入门", u:"index.html#sec1" },
    { t:"硬件基础", u:"index.html#sec2" },
    { t:"项目实操", u:"index.html#sec3" },
    { t:"软件算法", u:"index.html#sec4" },
    { t:"前沿知识", u:"index.html#sec5" },
    { t:"学习工具", u:"index.html#sec6" },
    { t:"大模型",   u:"index.html#sec7" },
    { t:"NPU·IC",   u:"index.html#sec8" }
  ];

  /* 全站统计单源(V2.1.7):pages = site-sections.js 全部 pageId + 首页;
     ibSubjects/ibItems 必须与 ib-data-a/b/c/d 实际计数一致(一键自检.ps1 C3 校验)。
     改题库或增删页面时同步这里;新文案引用这里,别再写死数字 */
  S.STATS = { pages: 104, ibSubjects: 27, ibItems: 254, quizItems: 60 };

  function page(){ return window.PAGE || {}; }

  /* V2.1.12b:工具栏统一单色线性 SVG 图标(currentColor 随主题/状态变色),
     替换 emoji(🔍🖨️☀️🌙🧪 各自带彩色,与中性玻璃风格不统一) */
  var ICONS = {
    search: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20.3 20.3-4.2-4.2"/></svg>',
    print: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 8V3.5h10V8"/><rect x="3.5" y="8" width="17" height="8.5" rx="2"/><path d="M7 13.5h10v7H7z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.2 5.2l1.5 1.5M17.3 17.3l1.5 1.5M18.8 5.2l-1.5 1.5M6.7 17.3l-1.5 1.5"/></svg>',
    moon: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.2 13.6A8.2 8.2 0 1 1 10.4 3.8a6.6 6.6 0 0 0 9.8 9.8z"/></svg>',
    /* V2.2.1:串口调试助手入口——脉冲波形象征「实时波形监视」,
       与旁边三枚图标同为 currentColor 单色线性,尺寸/描边完全一致以保持顶栏对齐 */
    serial: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.6 12.5h3.2l1.8-5.6 3.3 10.6 2.2-7.1 1.5 2.1h6.8"/></svg>'
  };

  /* ---------- 主题(亮/暗风格切换) ---------- */
  var THEME_KEY = "site-theme";
  function applyTheme(){
    var t = "light";   /* 默认日间(浅色)模式 */
    try{ t = localStorage.getItem(THEME_KEY) || "light"; }catch(e){}
    document.body.setAttribute("data-theme", t);
    /* html 级同步(FOUC 消除):head 内联脚本与 CSS 的 html[data-theme-early] 映射共用,
       切换主题时立即更新,保证跨页跳转/刷新首帧就是目标主题 */
    try{ document.documentElement.setAttribute("data-theme-early", t); }catch(e){}
    /* 浏览器地址栏/状态栏颜色跟随主题 */
    var mc = document.querySelector('meta[name="theme-color"]');
    if(mc){ mc.setAttribute("content", t === "light" ? "#f6f8fb" : "#0d1117"); }
    var btns = document.querySelectorAll(".nav-theme");
    for(var i = 0; i < btns.length; i++){
      /* V2.1.12b:单色 SVG 随主题切换(浅色显月亮=点击切深色,深色显太阳) */
      btns[i].innerHTML = (t === "light") ? ICONS.moon : ICONS.sun;
      btns[i].setAttribute("title", (t === "light") ? "切到深色风格" : "切到浅色风格(苹果透亮)");
    }
    var seg = document.querySelectorAll(".theme-seg button");
    for(var j = 0; j < seg.length; j++){
      seg[j].classList.toggle("on", seg[j].getAttribute("data-t") === t);
    }
  }
  /* V2.1.12:主题切换涟漪——自绘纯色圆层从按钮坐标扩散,盖满瞬间切主题再淡出。
     替代此前的 View Transitions 实现:VT 每次切换做两次全屏截图(低配机卡顿),
     且扩散边缘与旧画面有割裂感;自绘方案全浏览器一致、零截图开销。
     降级:prefers-reduced-motion / 无坐标时瞬时切换 */
  /* V2.1.12c:主题切换回归瞬时——涟漪扩散(自绘全屏圆层)在低端机/集成显卡上
     触发整页重绘+大层合成,切换明显卡顿,按用户反馈整个移除。
     保留 e 参数兼容既有 onclick="Site.setTheme('dark', event)" 接线 */
  S.setTheme = function(name){
    var next = (name === "light") ? "light" : "dark";
    document.body.setAttribute("data-theme", next);
    try{ document.documentElement.setAttribute("data-theme-early", next); }catch(e){}
    try{ localStorage.setItem(THEME_KEY, next); }catch(e){}
    applyTheme();
  };
  S.toggleTheme = function(){
    var cur = document.body.getAttribute("data-theme") === "light";
    S.setTheme(cur ? "dark" : "light");
  };
  window.toggleTheme = function(){ if(window.Site) Site.toggleTheme(); };

  /* ---------- 学习进度 ---------- */
  function getProgress(){
    try{ return JSON.parse(localStorage.getItem(STORE) || "{}"); }catch(e){ return {}; }
  }
  function saveProgress(p){
    try{ localStorage.setItem(STORE, JSON.stringify(p)); }catch(e){}
  }
  /* V2.1.21 板块编号连续化(06→04…10→08)一次性进度键迁移:
     老打卡键(06-xx~10-xx)重命名为新键,已存在的键不覆盖;迁移后置守卫,只跑一次 */
  (function(){
    try{
      var KMFLAG = "humanoid-keymap-v21";
      if(localStorage.getItem(KMFLAG)) return;
      var KM = { "06-": "04-", "07-": "05-", "08-": "06-", "09-": "07-", "10-": "08-" };
      var p = getProgress(), moved = 0, k;
      for(k in p){
        if(!Object.prototype.hasOwnProperty.call(p, k)) continue;
        for(var pre in KM){
          if(Object.prototype.hasOwnProperty.call(KM, pre) && k.indexOf(pre) === 0){
            var nk = KM[pre] + k.slice(pre.length);
            if(!p[nk]){ p[nk] = p[k]; moved++; }
            delete p[k];
            break;
          }
        }
      }
      if(moved) saveProgress(p);
      localStorage.setItem(KMFLAG, "1");
    }catch(e){}
  })();
  S.isDone = function(id){ return !!getProgress()[id]; };
  /* 学习活动记录(首页日历热力图数据源):每次新打卡记一次当日活动 */
  var AKEY = "humanoid-site-activity-v1";
  function logActivity(){
    try{
      var d = new Date();
      var key = d.getFullYear() + "-" + (d.getMonth() + 1 < 10 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate();
      var a = JSON.parse(localStorage.getItem(AKEY) || "{}");
      a[key] = (a[key] || 0) + 1;
      localStorage.setItem(AKEY, JSON.stringify(a));
    }catch(e){}
  }
  S.getActivity = function(){
    try{ return JSON.parse(localStorage.getItem(AKEY) || "{}"); }catch(e){ return {}; }
  };
  /* V2.1.7:开放给闯关等页面复用,消除 humanoid-site-activity-v1 字面量副本 */
  S.logActivity = logActivity;
  /* V2.2.1:esc/脚本加载器单源开放(AUDIT A-22)——题库页/闯关页原各持 esc×3、loadScript×2 副本,收敛至此 */
  S.esc = esc;
  S.loadScript = function(src, cb){
    var s = document.createElement("script");
    s.src = src; s.onload = cb; s.onerror = cb;   /* onerror 也回调:与题库/闯关页容错语义一致(数据全失败走各自空态) */
    document.head.appendChild(s);
  };
  /* ---------- 本地存储单源工具(V2.1.29,AUDIT A-24):键版本迁移 + 配额统一提示 ----------
     约定:新增 localStorage 数据一律走 Site.store(注册键定义,带版本号与迁移函数);
     存量键(进度/活动等)读写路径保持不动,迁移机制待其需要换版时逐键接入。
     版本号存于数据对象自身 value.version;读取时版本落后即调 migrate 补齐。 */
  var _storeDefs = {}, _quotaToasted = false;
  S.store = {
    def: function(key, version, migrate){ _storeDefs[key] = { version: version, migrate: migrate }; },
    get: function(key){
      var raw = null;
      try{ raw = localStorage.getItem(key); }catch(e){ return null; }
      if(raw === null || raw === undefined) return null;
      var data;
      try{ data = JSON.parse(raw); }catch(e){ return null; }
      var def = _storeDefs[key];
      if(def && def.version && data && typeof data === "object" && !Array.isArray(data) && data.version !== def.version){
        try{ if(def.migrate) data = def.migrate(data, data.version || 0) || data; }catch(e2){}
        data.version = def.version;
      }
      return data;
    },
    set: function(key, value){
      var def = _storeDefs[key];
      if(def && def.version && value && typeof value === "object" && !Array.isArray(value)) value.version = def.version;
      try{ localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch(e){
        /* QuotaExceeded:本页会话只提示一次,引导导出备份(报告二-9) */
        if(!_quotaToasted){ _quotaToasted = true; S.toast("本地存储空间已满,刚才的内容可能没存上——请导出笔记/进度备份后清理旧数据"); }
        return false;
      }
    }
  };
  /* ---------- HTML 消毒层(V2.1.29 批次四,AUDIT 二-7 前置)----------
     白名单过滤:供一切"教师可编辑/云端内容"进入 innerHTML 前调用。
     DOM 模板解析(<template> 内容不执行脚本),逐节点按许可表过滤:
     - script/style/iframe/object/embed/link/meta/base/form/input 整体剔除
     - 其余未许可标签剥壳保留子文本;on* 事件属性全删;URL 仅许 http(s)/相对/锚点
     - style 属性做黑名单(expression/javascript:/behavior:)兜底
     使用: el.innerHTML = Site.sanitizeHTML(html); 一方数据也建议走(纵深防御) */
  S.sanitizeHTML = (function(){
    var KEEP = { DIV:1,SPAN:1,P:1,B:1,STRONG:1,I:1,EM:1,U:1,S:1,BR:1,HR:1,
      H1:1,H2:1,H3:1,H4:1,H5:1,H6:1,UL:1,OL:1,LI:1,A:1,IMG:1,CODE:1,PRE:1,
      TABLE:1,THEAD:1,TBODY:1,TFOOT:1,TR:1,TH:1,TD:1,DETAILS:1,SUMMARY:1,
      BLOCKQUOTE:1,BUTTON:1,SMALL:1,SUP:1,SUB:1,MARK:1,FIGURE:1,FIGCAPTION:1,
      SVG:1,G:1,PATH:1,CIRCLE:1,RECT:1,LINE:1,TEXT:1,TSPAN:1,POLYGON:1,POLYLINE:1,
      ELLIPSE:1,DEFS:1,MARKER:1,TITLE:1 };
    var DROP = { SCRIPT:1,STYLE:1,IFRAME:1,OBJECT:1,EMBED:1,LINK:1,META:1,BASE:1,FORM:1,INPUT:1,TEXTAREA:1,SELECT:1,OPTION:1,VIDEO:1,AUDIO:1,SOURCE:1 };
    var OK_ATTR = { "class":1, id:1, title:1, alt:1, href:1, src:1, target:1, rel:1,
      /* id V2.1.33 放行:消毒层此前剥掉 id,导致题库页运行时注入的 #ibItems/#ibQuiz
         容器查不到(E2E 全站 smoke 抓出,renderItems null 崩溃)。id 无脚本风险 */
      colspan:1, rowspan:1, width:1, height:1, "data-answer":1, open:1,
      viewBox:1, d:1, cx:1, cy:1, r:1, rx:1, ry:1, x:1, y:1, x1:1, y1:1, x2:1, y2:1,
      fill:1, stroke:1, "stroke-width":1, "stroke-linecap":1, "stroke-linejoin":1,
      "stroke-dasharray":1, "fill-opacity":1, "stroke-opacity":1, opacity:1,
      transform:1, "text-anchor":1, "font-size":1, "font-family":1, "font-weight":1,
      points:1, "marker-end":1, "marker-start":1, "dominant-baseline":1, "preserveAspectRatio":1 };
    function okUrl(v){
      var t = String(v).replace(/\s+/g, "");
      if(/^data:image\//i.test(t)) return true;          /* img 内嵌图允许 */
      return /^(https?:|mailto:|\/|\.|\.\.\/|#)/i.test(t) && !/^\s*javascript:/i.test(t);
    }
    function clean(node, out){
      for(var n = node.firstChild; n; n = n.nextSibling){
        if(n.nodeType === 3){ out.appendChild(document.createTextNode(n.nodeValue)); continue; }
        if(n.nodeType !== 1) continue;
        var tagRaw = n.tagName;              /* SVG 命名空间元素为小写,HTML 元素为大写 */
        var tag = tagRaw.toUpperCase();
        if(DROP[tag]) continue;
        if(!KEEP[tag]){
          clean(n, out);                    /* 未许可标签:剥壳保留子内容 */
          continue;
        }
        var copy = document.createElement(tagRaw);
        for(var a = 0; a < n.attributes.length; a++){
          var at = n.attributes[a], an = at.name, av = at.value;
          if(/^on/i.test(an)) continue;
          if(an.indexOf("data-") === 0){ copy.setAttribute(an, av); continue; }
          if(!OK_ATTR[an]) continue;
          if((an === "href" || an === "src") && !okUrl(av)) continue;
          if(an === "style" && /(expression\s*\(|javascript:|behavior\s*:|@import)/i.test(av)) continue;
          copy.setAttribute(an, av);
        }
        if(tag === "A" && copy.getAttribute("target") === "_blank" && !copy.getAttribute("rel"))
          copy.setAttribute("rel", "noopener");
        clean(n, copy);
        out.appendChild(copy);
      }
    }
    return function(html){
      try{
        var tpl = document.createElement("template");
        tpl.innerHTML = String(html == null ? "" : html);
        var out = document.createElement("div");
        clean(tpl.content, out);
        return out.innerHTML;
      }catch(e){ return ""; }               /* 消毒失败宁缺毋滥 */
    };
  })();

  /* 轻提示(V2.1.29 单源):底部居中,自动消失;类名 site- 前缀(注入样式命名空间约定) */
  var _toastEl = null, _toastTimer = 0;
  S.toast = function(msg, ms){
    try{
      if(!_toastEl){
        _toastEl = document.createElement("div");
        _toastEl.className = "site-toast";
        _toastEl.setAttribute("role", "status");
        var st = document.createElement("style");
        st.textContent = '.site-toast{position:fixed;left:50%;bottom:86px;transform:translateX(-50%) translateY(14px);max-width:min(86vw,480px);padding:10px 18px;border-radius:10px;background:rgba(12,17,26,.94);color:#e8eef7;font-size:13px;line-height:1.6;z-index:400;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;box-shadow:0 12px 34px rgba(0,0,0,.4);backdrop-filter:blur(8px)}html:not([data-theme-early="dark"]) .site-toast{background:rgba(255,255,255,.98);color:#0f172a;box-shadow:0 12px 30px rgba(40,70,130,.28);border:1px solid rgba(60,90,140,.18)}.site-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}';
        document.head.appendChild(st);
        document.body.appendChild(_toastEl);   /* 修复:此前元素从未挂载,toast 永不显示 */
      }
      _toastEl.textContent = msg;   /* textContent:消息内容不落 innerHTML */
      _toastEl.classList.add("show");
      if(_toastTimer) clearTimeout(_toastTimer);
      _toastTimer = setTimeout(function(){ _toastEl.classList.remove("show"); }, ms || 3500);
    }catch(e){}
  };
  S.toggleDone = function(){
    var id = page().pageId; if(!id) return;
    var p = getProgress();
    var was = !!p[id];
    p[id] = was ? 0 : Date.now();
    saveProgress(p);
    if(!was) logActivity();
    var btn = document.querySelector(".nav-done");
    if(btn) btn.classList.toggle("on", !!p[id]);
    S.refreshHomeProgress && S.refreshHomeProgress();
  };
  /* 进度导出(下载 JSON,可换设备后导入) */
  S.exportProgress = function(){
    var p = getProgress();
    var blob = new Blob([JSON.stringify(p, null, 2)], { type:"application/json" });
    var a = document.createElement("a");
    var url = URL.createObjectURL(blob);
    a.href = url;
    a.download = "人形机器人学习进度-" + new Date().toISOString().slice(0,10) + ".json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);   /* V2.1.14:用后释放(pagehide 自动导出频繁触发时不再累积) */
  };
  /* 退出自动保存: 本页进度有变化且开关开启时,pagehide 自动导出一次 */
  var AUTO_KEY = "site-autosave-v1";
  var snapAtLoad = null;
  S.autoSaveEnabled = function(){
    try{ return localStorage.getItem(AUTO_KEY) !== "0"; }catch(e){ return true; }
  };
  S.setAutoSave = function(on){
    try{ localStorage.setItem(AUTO_KEY, on ? "1" : "0"); }catch(e){}
  };
  function initAutoSave(){
    snapAtLoad = JSON.stringify(getProgress());
    window.addEventListener("pagehide", function(){
      if(!S.autoSaveEnabled()) return;
      if(JSON.stringify(getProgress()) === snapAtLoad) return;  /* 本页无变化,不重复下载 */
      S.exportProgress();
    });
  }
  /* 进度导入(合并进当前进度) */
  S.importProgress = function(){
    var input = document.createElement("input");
    input.type = "file"; input.accept = ".json,application/json";
    input.onchange = function(){
      var f = input.files[0]; if(!f) return;
      var r = new FileReader();
      r.onload = function(){
        try{
          var data = JSON.parse(r.result);
          var p = getProgress(), n = 0;
          for(var k in data){ if(data[k] && !p[k]){ p[k] = data[k]; n++; } }
          saveProgress(p);
          if(window.renderProgress) window.renderProgress();
          alert("已导入 " + n + " 条进度记录");
        }catch(e){ alert("导入失败:文件格式不正确,请选择导出的 .json 文件"); }
      };
      r.readAsText(f);
    };
    input.click();
  };
  S.getSectionProgress = function(prefix){
    /* prefix 形如 "06" 或 "07-0"; 返回 {done,total} */
    var p = getProgress(), done = 0, total = 0;
    (window.SITE_SECTION_PAGES || []).forEach(function(it){
      if(it.id.indexOf(prefix) === 0){ total++; if(p[it.id]) done++; }
    });
    return { done:done, total:total };
  };

  /* ---------- 文档式目录侧边栏(DeepSeek 官方文档风) ----------
     V2.1.15 升级为两级可折叠目录树:h2=章节(可折叠分组),h3=知识点(子项),
     解决多内容页目录「一平到底堆到死」:
     · 页面没有任何 h3 时自动退化为旧版平铺列表(零回归)
     · 折叠状态按 pageId 记忆于 localStorage「site-toc-expand-v1」(C4 前缀白名单)
     · 滚动高亮自动展开高亮所在分组;标题行提供「展开/收起」一键全开全收 */
  function buildToc(){
    var P = page();
    if(!P.pageId) return;
    /* 仅对使用 site.css 的新页面生效(旧页面布局各异,不注入) */
    if(!document.querySelector('link[href*="site.css"]')) return;
    var hs = document.querySelectorAll('.container h2, .container h3');
    /* 2026-08-17:由 ≥2 放宽为 ≥1——3D 拆解页/实验台/项目清单等页面只有一个 h2 时
       也应显示左侧目录(否则「控件完全空白」),内容页有目录总比没有强 */
    if(hs.length < 1) return;
    /* 收集两级结构:h2 → {id,t,subs:[]},h3 归入其前方最近的 h2;
       控件容器内的 h3(FAQ 答案/自测题/表格/术语卡等)不算章节知识点 */
    function inWidget(el){
      return !!(el.closest && el.closest('details,.box,.quiz,.table-wrap,.term-card,.srs-card,.progress-panel,.giscus-wrap,.prevnext,.search-overlay'));
    }
    var items = [], heads = [], cur = null, n2 = 0, n3 = 0;
    for(var i = 0; i < hs.length; i++){
      var h = hs[i], isH3 = (h.tagName === 'H3');
      if(inWidget(h)) continue;
      var t = h.textContent.replace(/^\d+(\.\d+)*\s*/, '').trim();
      if(!t) continue;
      if(isH3){
        if(!h.id){ h.id = 'sec-' + n2 + '-' + (++n3); }
        heads.push({ el:h, id:h.id });
        if(cur){ cur.subs.push({ id:h.id, t:t }); }
        else { items.push({ id:h.id, t:t, subs:[] }); } /* 无前导 h2 的散置 h3:自己成组 */
        continue;
      }
      n2++; n3 = 0;
      if(!h.id){ h.id = 'sec-' + n2; }
      heads.push({ el:h, id:h.id });
      cur = { id:h.id, t:t, subs:[] };
      items.push(cur);
    }
    if(!items.length) return;
    var nested = false;
    for(var a = 0; a < items.length; a++){ if(items[a].subs.length){ nested = true; break; } }
    var aside = document.createElement('aside');
    aside.className = 'toc-sidebar';
    aside.id = 'tocSidebar';
    var html = '';
    if(!nested){
      /* 旧版平铺(无 h3 页面,零回归) */
      html = '<div class="toc-title">📑 本页目录</div><ul>';
      items.forEach(function(it){
        html += '<li><a href="#' + it.id + '" data-toc="' + it.id + '">' + it.t + '</a></li>';
      });
      html += '</ul>';
    }else{
      html = '<div class="toc-title">📑 本页目录<span class="toc-tools"><button type="button" class="toc-tool" data-act="all">展开</button><button type="button" class="toc-tool" data-act="none">收起</button></span></div><div class="toc-tree">';
      items.forEach(function(it){
        html += '<div class="toc-group" data-grp="' + it.id + '"><div class="toc-head">' +
          (it.subs.length ? '<button type="button" class="toc-caret" aria-label="展开或收起本节"></button>' : '<span class="toc-nocaret"></span>') +
          '<a href="#' + it.id + '" data-toc="' + it.id + '">' + it.t + '</a></div>';
        if(it.subs.length){
          html += '<ul class="toc-sub">';
          it.subs.forEach(function(s){
            html += '<li><a href="#' + s.id + '" data-toc="' + s.id + '">' + s.t + '</a></li>';
          });
          html += '</ul>';
        }
        html += '</div>';
      });
      html += '</div>';
    }
    aside.innerHTML = html;
    document.body.appendChild(aside);
    document.body.classList.add('has-toc');
    var btn = document.createElement('button');
    btn.className = 'toc-toggle';
    btn.textContent = '📑';
    btn.title = '目录';
    btn.onclick = function(){ aside.classList.toggle('open'); };
    document.body.appendChild(btn);
    /* 折叠状态:按 pageId 记忆;首次访问默认首组展开、其余收起 */
    var groups = nested ? aside.querySelectorAll('.toc-group') : [];
    var SKEY = 'site-toc-expand-v1';
    function loadState(){
      try{
        var all = JSON.parse(localStorage.getItem(SKEY) || '{}');
        return all[P.pageId] || null;
      }catch(e){ return null; }
    }
    function saveState(st){
      try{
        var all = {};
        try{ all = JSON.parse(localStorage.getItem(SKEY) || '{}') || {}; }catch(e2){ all = {}; }
        all[P.pageId] = st;
        localStorage.setItem(SKEY, JSON.stringify(all));
      }catch(e3){}
    }
    function applyState(st){
      for(var g = 0; g < groups.length; g++){
        var gid = groups[g].getAttribute('data-grp');
        if(st && typeof st[gid] !== 'undefined'){ groups[g].classList.toggle('collapsed', !st[gid]); }
        else { groups[g].classList.toggle('collapsed', g > 0); }
      }
    }
    if(nested){
      applyState(loadState());
      aside.addEventListener('click', function(ev){
        var t = ev.target;
        if(!t || !t.classList){ return; }
        if(t.classList.contains('toc-tool')){
          /* 一键全开/全收(写入记忆) */
          var expand = (t.getAttribute('data-act') === 'all'), st = {};
          for(var g = 0; g < groups.length; g++){
            groups[g].classList.toggle('collapsed', !expand);
            st[groups[g].getAttribute('data-grp')] = expand ? 1 : 0;
          }
          saveState(st);
          return;
        }
        var caret = (t.tagName === 'BUTTON' && t.classList.contains('toc-caret')) ? t : null;
        var grp = t.closest ? t.closest('.toc-group') : null;
        if(!grp){ return; }
        var collapsedNow = grp.classList.contains('collapsed');
        if(caret || collapsedNow){
          /* 点箭头:纯切换(收起⇄展开;V2.1.15b 修复——原写法 toggle(collapsedNow)
             在已收起时传 true、已展开时传 false,箭头永远不改变状态);
             点已收起的组标题:先展开再跳转 */
          grp.classList.toggle('collapsed', caret ? !collapsedNow : false);
          var st2 = loadState() || {};
          for(var g2 = 0; g2 < groups.length; g2++){ st2[groups[g2].getAttribute('data-grp')] = groups[g2].classList.contains('collapsed') ? 0 : 1; }
          saveState(st2);
        }
      });
    }
    /* 滚动高亮当前章节(h2+h3 统一按文档绝对位置,避免 offsetParent 偏移导致高亮错位) */
    var links = aside.querySelectorAll('a');
    var ownerOf = {};
    for(var g3 = 0; g3 < groups.length; g3++){ ownerOf[groups[g3].getAttribute('data-grp')] = groups[g3]; }
    if(nested){
      for(var a2 = 0; a2 < items.length; a2++){
        for(var b2 = 0; b2 < items[a2].subs.length; b2++){ ownerOf[items[a2].subs[b2].id] = groups[a2]; }
      }
    }
    function highlightToc(){
      var y = window.scrollY + 90, curId = null;
      for(var j = 0; j < heads.length; j++){
        var top = heads[j].el.getBoundingClientRect().top + window.scrollY;
        if(top <= y) curId = heads[j].id;
      }
      /* 滚动到底部时,高亮最后一个章节 */
      var docEnd = (document.documentElement.scrollHeight || document.body.scrollHeight) - window.innerHeight;
      if(y >= docEnd && heads.length){ curId = heads[heads.length - 1].id; }
      for(var k = 0; k < links.length; k++){
        if(links[k].getAttribute('data-toc') === curId){ links[k].classList.add('active'); }
        else { links[k].classList.remove('active'); }
      }
      /* 高亮进入折叠分组时自动展开(不写入记忆,其余分组保持手动收起) */
      if(curId && ownerOf[curId] && ownerOf[curId].classList.contains('collapsed')){
        ownerOf[curId].classList.remove('collapsed');
      }
    }
    /* V2.1.31: scroll 走 rAF 合并——滚动时每帧最多执行一次 highlightToc(内含逐标题
       getBoundingClientRect 布局读取),不再每个 scroll 事件都强制布局;load/初始延时
       仍直接调用,确保首屏高亮正确 */
    var tocTick = false;
    function highlightTocRaf(){
      if(tocTick) return;
      tocTick = true;
      var raf = window.requestAnimationFrame || function(fn){ setTimeout(fn, 16); };
      raf(function(){ tocTick = false; highlightToc(); });
    }
    window.addEventListener('scroll', highlightTocRaf, { passive:true });
    window.addEventListener('load', highlightToc);
    setTimeout(highlightToc, 100);
  }

  /* ---------- 回到顶部按钮 ---------- */
  function initBackTop(){
    var btn = document.createElement('button');
    btn.className = 'backtop';
    btn.innerHTML = '↑';
    btn.title = '回到顶部';
    btn.style.display = 'none';
    btn.onclick = function(){ window.scrollTo({ top:0, behavior:'smooth' }); };
    document.body.appendChild(btn);
    window.addEventListener('scroll', function(){
      /* V2.1.14:rAF 合并 + passive——此前每个滚动事件都同步写 style */
      if(initBackTop._t) return;
      initBackTop._t = true;
      requestAnimationFrame(function(){
        initBackTop._t = false;
        btn.style.display = window.scrollY > 600 ? 'flex' : 'none';
      });
    }, { passive: true });
  }

  /* ---------- 全站 PWA:注册 Service Worker + manifest ---------- */
  function initSW(){
    if(!("serviceWorker" in navigator)) return;
    var root = page().root || "";
    navigator.serviceWorker.register((root ? root + "/" : "") + "sw.js").then(function(reg){
      setTimeout(function(){
        if(navigator.onLine === false || (navigator.connection && navigator.connection.saveData)) return;
        navigator.serviceWorker.ready.then(function(){
          if(reg.active) reg.active.postMessage("warm-offline");
        });
      }, 8000);
    }).catch(function(){});
    var link = document.createElement("link");
    link.rel = "manifest";
    link.href = (root ? root + "/" : "") + "manifest.json";
    document.head.appendChild(link);
  }

  /* ---------- 全站图标链接:内容页 head 未写 favicon,按站点根统一注入 ----------
     顺序 ico→svg:支持 SVG 的现代浏览器取 svg(矢量清晰),老浏览器落回 ico;
     页面已静态声明图标(如首页)则跳过 */
  function initFavicon(){
    if(document.querySelector('link[rel~="icon"]')) return;
    var base = (page().root ? page().root + "/" : "");
    var ico = document.createElement("link");
    ico.rel = "icon"; ico.sizes = "48x48"; ico.href = base + "favicon.ico";
    document.head.appendChild(ico);
    var svg = document.createElement("link");
    svg.rel = "icon"; svg.type = "image/svg+xml"; svg.href = base + "favicon.svg";
    document.head.appendChild(svg);
  }

  /* ---------- 术语悬浮提示(选中术语即出解释,数据来自 _assets/glossary-tip.js) ---------- */
  function ensureGlossary(cb){
    if(window.GLOSSARY_TIPS){ cb(); return; }
    var root = page().root || "";
    var s = document.createElement("script");
    s.src = (root ? root + "/" : "") + "_assets/glossary-tip.js";
    s.onload = function(){ cb(); };
    s.onerror = function(){ cb(); };
    document.head.appendChild(s);
  }
  function initTermTip(){
    var tip = null;
    function hide(){ if(tip){ tip.remove(); tip = null; } }
    document.addEventListener("mouseup", function(e){
      /* V2.1.7:改用事件对象坐标——此前读 window.event,Firefox 无此全局,
         提示位置会退化到屏幕左上角 */
      var cx = e.clientX || 0, cy = e.clientY || 0;
      setTimeout(function(){
        var sel = window.getSelection ? window.getSelection().toString().trim() : "";
        if(!sel || sel.length > 30){ hide(); return; }
        ensureGlossary(function(){
          var G = window.GLOSSARY_TIPS || {};
          var key = null;
          var low = sel.toLowerCase();
          for(var k in G){
            if(k.toLowerCase() === low){ key = k; break; }
            if(sel.indexOf(k) >= 0 && (!key || k.length > key.length)){ key = k; }
          }
          if(!key){ hide(); return; }
          hide();
          tip = document.createElement("div");
          tip.className = "term-tip";
          tip.innerHTML = "<b>" + key + "</b><br>" + G[key];
          document.body.appendChild(tip);
          var x = cx;
          var y = cy;
          tip.style.left = Math.min(x + 14, window.innerWidth - 280) + "px";
          tip.style.top = (y + 16) + "px";
        });
      }, 10);
    });
    document.addEventListener("click", function(e){ if(tip && e.target !== tip) hide(); });
    window.addEventListener("scroll", hide);
    document.addEventListener("keydown", hide);
  }

  /* ---------- 讨论与反馈(V2.1.5 修版):站长邮箱内联单源,不再动态加载配置脚本 ----------
     旧版异步加载 giscus-config.js 再渲染卡片,脚本晚于 DOMContentLoaded 时
     window.COMMENTS_CONFIG 尚不存在,邮箱退化为纯文本"站长邮箱"且时有时无(竞态);
     现邮箱常量直接内联,零网络依赖、所有页面渲染结果一致 */
  var CONTACT_EMAIL = "2061624805@qq.com";
  function initComments(){
    if(!window.PAGE || !window.PAGE.pageId) return;   /* 首页不渲染 */
    function mount(){
      var mailto = '<a class="giscus-mail" href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a>';
      var box = document.createElement("div");
      box.className = "giscus-wrap";
      box.innerHTML = '<h2><span class="h2-num">✉</span> 讨论与反馈</h2>'
        + '<div class="box box-tip" style="margin-top:10px"><b>📮 联系站长:</b>欢迎邮件联系站长: ' + mailto + '。邮件请注明页面链接与问题描述,一般 1~2 天内回复。</div>';
      (document.querySelector(".container") || document.body).appendChild(box);
    }
    if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
    else mount();
  }

  /* ---------- KaTeX 公式渲染(元素 class="formula" 内为 LaTeX) ----------
     V2.1.7:KaTeX 全站唯一加载器,收敛单源。此前 site.js / ai-assistant.js /
     11_保研复试面试题库.html 三处各自实现且已漂移(AI 面板只剩 npmmirror 单源,
     且三处 katex.min.css 全部无回退,npmmirror 不可达时公式结构错乱)。
     KatexLoader.ensure(cb):JS 与 CSS 均按 npmmirror → jsdelivr → unpkg → cdnjs
     四级回退,首次调用才懒加载;四源全挂时 cb 仍会执行,调用方以 window.katex
     是否存在为准,不存在则保持 LaTeX 原文,不报错 */
  var KatexLoader = window.KatexLoader = (function(){
    var KV = "0.16.11";
    var JS_CDNS = [
      "https://registry.npmmirror.com/katex/" + KV + "/files/dist/katex.min.js",
      "https://cdn.jsdelivr.net/npm/katex@" + KV + "/dist/katex.min.js",
      "https://unpkg.com/katex@" + KV + "/dist/katex.min.js",
      "https://cdnjs.cloudflare.com/ajax/libs/katex/" + KV + "/katex.min.js"
    ];
    var CSS_CDNS = [
      "https://registry.npmmirror.com/katex/" + KV + "/files/dist/katex.min.css",
      "https://cdn.jsdelivr.net/npm/katex@" + KV + "/dist/katex.min.css",
      "https://unpkg.com/katex@" + KV + "/dist/katex.min.css",
      "https://cdnjs.cloudflare.com/ajax/libs/katex/" + KV + "/katex.min.css"
    ];
    var state = 0;                       /* 0 未加载 1 加载中 2 已完成(成功或全败) */
    var queue = [];                      /* ensure 的待派发回调 */
    function flush(){
      for(var i = 0; i < queue.length; i++){ try{ queue[i](); }catch(e){} }
      queue = [];
    }
    function loadCss(){
      (function css(i){
        if(i >= CSS_CDNS.length) return;
        var l = document.createElement("link");
        l.rel = "stylesheet";
        l.href = CSS_CDNS[i];
        l.onerror = function(){ css(i + 1); };
        document.head.appendChild(l);
      })(0);
    }
    function loadJs(){
      (function js(i){
        if(i >= JS_CDNS.length){ state = 2; flush(); return; }   /* 全败:由调用方保持原文 */
        var s = document.createElement("script");
        s.src = JS_CDNS[i];
        s.onload = function(){ if(window.katex){ state = 2; flush(); } else js(i + 1); };
        s.onerror = function(){ js(i + 1); };
        document.head.appendChild(s);
      })(0);
    }
    return {
      ensure: function(cb){
        if(state === 2){ cb(); return; }
        queue.push(cb);
        if(state === 0){
          state = 1;
          if(window.katex){ state = 2; flush(); return; }
          loadCss();
          loadJs();
        }
      }
    };
  })();

  function initKaTeX(){
    var els = document.querySelectorAll(".formula");
    if(!els.length) return;
    function renderAll(){
      for(var i = 0; i < els.length; i++){
        var el = els[i];
        try{ katex.render(el.getAttribute("data-src") || el.textContent, el, { throwOnError:false, displayMode:true }); }
        catch(e){ /* 保持原文 */ }
      }
    }
    if(window.katex){ renderAll(); return; }
    KatexLoader.ensure(renderAll);
  }

  /* ---------- 顶部导航 + 面包屑 + 上一篇/下一篇 + 页脚 ---------- */
  function injectChrome(){
    var P = page();
    var root = P.root || "";
    /* 首页自带头部/页脚,不注入第二套导航与页脚(评审 #1/#2) */
    if(!P.pageId) return;
    var nav = document.createElement("nav");
    nav.className = "topnav";
    var html = '<div class="nav-inner">'
      + '<a class="nav-brand" href="' + root + '/index.html"><span class="brand-dot"></span>人形机器人学习站</a>'
      /* V2.1.25:专业英语词卡(左上角「?」)——点击开词卡面板朗读;支持全页点读模式 */
      + '<button class="nav-enq" type="button" onclick="Site.toggleEnPanel()" title="专业英语词卡:点击卡片读音 / 全页点读模式" aria-label="专业英语词卡">?</button>'
      + '<div class="nav-links">';
    /* 顶栏收纳(V2.1.0):仅保留高频直达,其余收进「板块 ▾」玻璃下拉 */
    var quickT = ["首页", "3D解剖", "理论入门", "软件算法", "学习工具"];
    S.NAV.forEach(function(it){
      if(quickT.indexOf(it.t) >= 0) html += '<a href="' + root + "/" + it.u + '">' + it.t + "</a>";
    });
    html += '<div class="nav-dd" id="navDD">'
      + '<button class="nav-dd-btn" type="button">板块 ▾</button>'
      + '<div class="nav-dd-panel">';
    S.NAV.forEach(function(it){
      html += '<a href="' + root + "/" + it.u + '">' + it.t + "</a>";
    });
    /* V2.1.14:去掉 index.html#sec7「大模型」——S.NAV 已含大模型条目,此前下拉里重复出现两次 */
    html += '<a href="' + root + '/06_学习工具/12_闯关学习.html">闯关学习</a>'
      + '<a href="' + root + '/06_学习工具/14_个人作品台.html">个人作品台</a>'
      + '</div></div></div>'
      /* V2.1.11:本页阅读进度环(窄屏隐藏) */
      + '<span class="nav-prog" title="本页阅读进度"><svg viewBox="0 0 36 36" width="22" height="22" aria-hidden="true">'
      + '<circle class="np-t" cx="18" cy="18" r="15.5"/>'
      + '<circle class="np-p" cx="18" cy="18" r="15.5" stroke-dasharray="97.4" stroke-dashoffset="97.4" transform="rotate(-90 18 18)"/>'
      + '</svg><i id="navProgTxt">0%</i></span>'
      + '<a class="nav-ver" href="' + root + '/index.html#version" title="版本与更新历史"><i class="ver-dot"></i>v' + (S.VERSION.split('(')[0] || '').replace('V','') + '</a>'
      /* V2.2.1:串口调试助手顶栏快速入口——全站(100+ 内容页)统一由本函数注入,
         改这一处即全站生效;首页 index.html 的静态 .topnav 另有一份同款入口,格式一致 */
      + '<a class="nav-serial" href="' + root + '/06_学习工具/21_串口调试助手.html" title="串口调试助手:串口监视 · 时域波形 · 协议解析 · AI 调试包" aria-label="串口调试助手">' + ICONS.serial + '<span>串口</span></a>'
      /* V2.1.12c 工具区排序:同类相邻——版本胶囊 | 文字按钮(完成) | 图标三连(主题/搜索/打印) */
      + '<button class="nav-done" onclick="Site.toggleDone()" title="标记本节已完成">✓ 完成</button>'
      + '<button class="nav-theme" onclick="Site.toggleTheme(event)" title="切换亮/暗风格">☀️</button>'
      + '<button class="nav-search" onclick="Site.openSearch()" title="搜索 (Ctrl+K)" aria-label="搜索">' + ICONS.search + '</button>'
      /* 移动端板块入口(V2.1.7):<900px 时 .nav-links 整体隐藏,内容页此前无任何
         板块导航;汉堡按钮桌面端 display:none(site.css),零桌面影响 */
      + '<button class="nav-ham" type="button" aria-label="打开板块导航" aria-expanded="false">☰</button>'
      + '</div>';
    var st = document.createElement('style');
    /* V2.1.8:.nav-ver 样式迁至 site.css(首页静态顶栏共用),此处仅保留下拉与版本外样式 */
    st.textContent = '.nav-dd{position:relative}.nav-dd-btn{background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.14);color:#c9d1d9;font-size:13px;padding:6px 13px;border-radius:8px;cursor:pointer;font-family:inherit;white-space:nowrap;transition:.15s}.nav-dd-btn:hover{background:rgba(255,255,255,.13);border-color:rgba(255,255,255,.3);color:#fff}.nav-dd-panel{display:none;position:fixed;top:0;left:0;min-width:200px;max-height:70vh;overflow:auto;background:rgba(12,17,26,.94);border:1px solid rgba(140,190,255,.32);border-radius:16px;padding:10px;flex-direction:column;gap:3px;box-shadow:0 24px 60px rgba(0,0,0,.55);z-index:300;backdrop-filter:blur(20px) saturate(150%);transform-origin:top left;animation:ddPop .42s cubic-bezier(.34,1.56,.64,1) both}.nav-dd.open .nav-dd-panel{display:flex}.nav-dd.open .nav-dd-panel{left:8px !important;right:8px !important;top:56px !important;min-width:0}@keyframes ddPop{0%{opacity:0;transform:translateY(-10px) scale(.9)}55%{opacity:1;transform:translateY(3px) scale(1.03)}100%{opacity:1;transform:translateY(0) scale(1)}}.nav-dd-btn:active{animation:ddJelly .5s ease}@keyframes ddJelly{0%{transform:scale(1,1)}28%{transform:scale(.9,1.1)}55%{transform:scale(1.08,.92)}75%{transform:scale(.97,1.03)}100%{transform:scale(1,1)}}.nav-dd.open .nav-dd-panel{display:flex}.nav-dd-panel a{color:#aab8c8;font-size:13px;padding:8px 13px;border-radius:9px;text-decoration:none}.nav-dd-panel a:hover{background:rgba(88,166,255,.15);color:#fff}html:not([data-theme-early="dark"]) .nav-dd-panel{background:rgba(255,255,255,.97);border-color:rgba(60,90,140,.2);box-shadow:0 20px 50px rgba(40,70,130,.2)}html:not([data-theme-early="dark"]) .nav-dd-panel a{color:#475569}html:not([data-theme-early="dark"]) .nav-dd-panel a:hover{background:rgba(37,99,235,.08);color:#0f172a}html:not([data-theme-early="dark"]) .nav-dd-btn{background:rgba(37,99,235,.08);border-color:rgba(37,99,235,.25);color:#2563eb}';
    document.head.appendChild(st);
    nav.innerHTML = html;
    document.body.insertBefore(nav, document.body.firstChild);
    /* 移动端板块抽屉(V2.1.7):复用 site.css 的 .drawer 样式(与首页抽屉同款,
       含浅色主题变体),内容与「板块 ▾」下拉一致 */
    var ham = nav.querySelector(".nav-ham");
    if(ham){
      var drawer = document.createElement("div");
      drawer.className = "drawer";
      var dhtml = '<button class="drawer-close" type="button" aria-label="关闭导航">✕</button>';
      S.NAV.forEach(function(it){
        dhtml += '<a href="' + root + "/" + it.u + '">' + it.t + "</a>";
      });
      dhtml += '<a href="' + root + '/06_学习工具/12_闯关学习.html">闯关学习</a>'
        + '<a href="' + root + '/06_学习工具/14_个人作品台.html">个人作品台</a>';
      drawer.innerHTML = dhtml;
      document.body.appendChild(drawer);
      var closeDrawer = function(){
        drawer.classList.remove("open");
        ham.setAttribute("aria-expanded", "false");
      };
      ham.addEventListener("click", function(e){
        e.stopPropagation();
        var open = drawer.classList.toggle("open");
        ham.setAttribute("aria-expanded", open ? "true" : "false");
      });
      drawer.querySelector(".drawer-close").addEventListener("click", closeDrawer);
      drawer.addEventListener("click", function(e){
        if(e.target && e.target.tagName === "A") closeDrawer();
      });
      document.addEventListener("keydown", function(e){ if(e.key === "Escape") closeDrawer(); });
      /* 视口回到桌面宽度时自动收起(手机横屏/旋转平板的残留抽屉) */
      window.addEventListener("resize", function(){ if(window.innerWidth > 900) closeDrawer(); });
    }
    /* 下拉开合 + 点击外部关闭 */
    var dd = nav.querySelector(".nav-dd");
    if(dd){
      dd.querySelector(".nav-dd-btn").addEventListener("click", function(e){
        e.stopPropagation();
        var opening = !dd.classList.contains("open");
        dd.classList.toggle("open");
        if(opening){
          var r = dd.getBoundingClientRect();
          var pn = dd.querySelector(".nav-dd-panel");
          pn.style.top = (r.bottom + 10) + "px";
          pn.style.left = Math.max(10, Math.min(r.left, innerWidth - 220)) + "px";
        }
      });
      document.addEventListener("click", function(e){ if(!dd.contains(e.target)) dd.classList.remove("open"); });
    }

    if(P.pageId){
      var crumb = document.createElement("div");
      crumb.className = "breadcrumb";
      var ch = '<a href="' + root + '/index.html">首页</a>';
      (P.breadcrumb || []).forEach(function(b){
        ch += '<span class="sep">/</span>';
        ch += b.u ? '<a href="' + b.u + '">' + b.t + "</a>" : "<span>" + b.t + "</span>";
      });
      crumb.innerHTML = ch;
      document.body.insertBefore(crumb, document.body.firstChild);
    }

    if(P.prev || P.next){
      var pn = document.createElement("div");
      pn.className = "prevnext";
      var ph = "";
      if(P.prev) ph += '<a class="pn-item" href="' + P.prev.u + '"><span>← 上一篇</span><b>' + P.prev.t + "</b></a>";
      if(P.next) ph += '<a class="pn-item next" href="' + P.next.u + '"><span>下一篇 →</span><b>' + P.next.t + "</b></a>";
      pn.innerHTML = ph;
      document.body.appendChild(pn);
    }

    var ft = document.createElement("footer");
    ft.className = "site-footer";
    ft.innerHTML = "人形机器人学习站 · " + S.VERSION + " · 免费开源教学网站 · 软件 + 硬件 + 前沿知识 · "
      + '<a href="' + root + '/index.html">返回首页</a> · 按 Ctrl+K 全站搜索 · '
      + '<a href="' + root + '/index.html#version">版本历史</a>'
      + ' · 👀 <span id="busuanzi_value_site_pv">--</span> 次访问';
    document.body.appendChild(ft);
    /* 不蒜子访问统计：零后端、懒加载；脚本不可达时移除节点、页脚保持 "--"，不影响页面 */
    /* V2.1.20: 延迟到 window load 之后注入——async 脚本仍会阻塞 load 事件,
       busuanzi 服务不可达时(近年常见)每个子页 load 被拖 ~10s(2026-09-06 实测);
       移到 load 后启动,计数到达后照常回填页脚 "--",永不阻塞页面加载 */
    var startBusuanzi = function(){
      try{
        var bs = document.createElement("script");
        bs.async = true;
        bs.src = "https://busuanzi.ibruce.info/busuanzi/2.3/busuanzi.pure.mini.js";
        bs.onerror = function(){ if(bs.parentNode) bs.parentNode.removeChild(bs); };
        document.body.appendChild(bs);
      }catch(e){}
    };
    if(document.readyState === "complete") startBusuanzi();
    else window.addEventListener("load", function(){ setTimeout(startBusuanzi, 0); });

    if(P.pageId){
      var btn = document.querySelector(".nav-done");
      if(btn) btn.classList.toggle("on", !!getProgress()[P.pageId]);
    }
  }

  /* ---------- 结构化数据 JSON-LD(SEO):BreadcrumbList + FAQPage 富摘要 ---------- */
  function injectJsonLd(){
    var P = page();
    var arr = [];
    if(P.breadcrumb && P.breadcrumb.length){
      var base = location.origin + location.pathname.replace(/[^/]*$/, "") + "index.html";
      var items = [{ "@type":"ListItem", "position":1, "name":"首页", "item":base }];
      P.breadcrumb.forEach(function(b, i){
        items.push({ "@type":"ListItem", "position":i+2, "name":b.t, "item": b.u ? new URL(b.u, location.href).href : location.href });
      });
      arr.push({ "@context":"https://schema.org", "@type":"BreadcrumbList", "itemListElement":items });
    }
    /* FAQPage：扫描页面内 details.faq 折叠问答块(面试专题/FAQ/版本历史等页面自动生效) */
    var faqs = document.querySelectorAll("details.faq");
    if(faqs.length){
      var main = [];
      for(var i=0;i<faqs.length;i++){
        var s = faqs[i].querySelector("summary");
        var a = faqs[i].querySelector(".faq-a");
        if(s && a) main.push({ "@type":"Question", "name":s.textContent.trim().slice(0,300), "acceptedAnswer":{ "@type":"Answer", "text":a.textContent.trim().slice(0,3000) } });
      }
      if(main.length) arr.push({ "@context":"https://schema.org", "@type":"FAQPage", "mainEntity":main });
    }
    for(var j=0;j<arr.length;j++){
      var sc = document.createElement("script");
      sc.type = "application/ld+json";
      sc.textContent = JSON.stringify(arr[j]);
      document.head.appendChild(sc);
    }
  }

  /* ---------- 自测题判分 ---------- */
  /* ---------- V2.1.33 全站错题本收集器(答错自动记录,模块见 _assets/mistakes.js) ---------- */
  var _mkLoading = false, _mkQueue = [];
  function mkFlush(){
    while(_mkQueue.length){ try{ _mkQueue.shift()(); }catch(e){} }
  }
  function recordMistake(q, optsBox, answer, picked){
    try{
      var qEl = q.querySelector(".quiz-q");
      var qt = qEl ? qEl.textContent.trim().replace(/^[0-9]+[.、．]\s*/, "") : "";
      if(!qt) return;
      var texts = [], bs = optsBox.querySelectorAll("button");
      for(var i = 0; i < bs.length; i++) texts.push(bs[i].textContent.trim());
      function go(){
        if(!window.Mistakes) return;
        Mistakes.record({
          page: (page().pageId || ""),
          pageT: (document.title || "").replace(/^人形机器人学习站\s*·\s*/, ""),
          q: qt, opts: texts, ans: answer, picked: picked
        });
        var fb = q.querySelector(".quiz-feedback");
        if(fb && fb.textContent.indexOf("错题本") < 0) fb.textContent += " · 📕 已加入错题本";
      }
      if(window.Mistakes){ go(); return; }
      _mkQueue.push(go);
      if(!_mkLoading){
        _mkLoading = true;
        S.loadScript((page().root || "") + "/_assets/mistakes.js", mkFlush);
      }
    }catch(e){}
  }

  S.initQuiz = function(){
    var qs = document.querySelectorAll(".quiz");
    for(var i = 0; i < qs.length; i++){
      (function(q){
        var opts = q.querySelector(".quiz-options");
        var fb = q.querySelector(".quiz-feedback");
        var ex = q.querySelector(".quiz-explain");
        var answer = (opts && opts.getAttribute("data-answer")) || "";
        var btns = opts ? opts.querySelectorAll("button") : [];
        for(var j = 0; j < btns.length; j++){
          (function(btn){
            btn.addEventListener("click", function(){
              var picked = btn.getAttribute("data-v");
              for(var k = 0; k < btns.length; k++){
                btns[k].classList.remove("correct", "wrong");
              }
              if(picked === answer){
                btn.classList.add("correct");
                if(fb){ fb.className = "quiz-feedback ok"; fb.textContent = "✓ 回答正确!"; }
              }else{
                btn.classList.add("wrong");
                if(fb){ fb.className = "quiz-feedback no"; fb.textContent = "✗ 回答错误,正确答案是 " + answer; }
                /* V2.1.33: 答错自动进全站错题本(懒加载 _assets/mistakes.js,失败静默不影响答题) */
                recordMistake(q, opts, answer, picked);
              }
              if(ex) ex.classList.add("show");
            });
          })(btns[j]);
        }
      })(qs[i]);
    }
  };

  /* ---------- 全站搜索 ---------- */
  function buildIndex(){
    var idx = (window.SITE_SEARCH_INDEX || []).map(function(it){
      return {
        t: it.t || "",
        u: it.u || "",
        s: it.s || "",
        d: it.d || "",
        k: (it.k || "").toLowerCase()
      };
    });
    return idx;
  }
  /* 自动加载搜索索引(页面无需手动引入 _assets/search-index.js) */
  function ensureSearchIndex(cb){
    if(window.SITE_SEARCH_INDEX){ cb(); return; }
    var root = page().root || "";
    /* V2.2.1:改走 S.loadScript 单源(容错语义一致) */
    S.loadScript((root ? root + "/" : "") + "_assets/search-index.js", function(){ cb(); if(S.onSearchIndexReady) S.onSearchIndexReady(); });
  }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }
  function highlight(html, terms){
    if(!terms || !terms.length) return html;
    var re = new RegExp("(" + terms.map(function(t){ return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|") + ")", "gi");
    return html.replace(re, "<mark>$1</mark>");
  }
  /* 拼音/别名扩展:输入 xiebo 也能搜到"谐波",输入 foc 直达 FOC */
  var PINYIN = {
    "xiebo":"谐波","xingxing":"行星","baixian":"摆线","jiansuqi":"减速器","dianji":"电机","mada":"马达",
    "qudong":"驱动","kongzhi":"控制","tongxin":"通信","ruanjian":"软件","yingjian":"硬件",
    "lingqiaoshou":"灵巧手","lingqiao":"灵巧","chuanganqi":"传感器","dianchi":"电池","rengongzhineng":"人工智能",
    "zhineng":"智能","shijie":"世界","moxing":"模型","bufa":"步态","pingheng":"平衡","daolibai":"倒立摆",
    "guanjie":"关节","zhengji":"整机","xiaobo":"谐波","beixi":"背隙","dianliu":"电流","sudu":"速度",
    "weizhi":"位置","youxi":"游戏","can":"CAN","foc":"FOC","pid":"PID","ros2":"ROS2","ros":"ROS2",
    "slam":"SLAM","vla":"VLA","wbc":"全身控制","mpc":"模型预测控制","imu":"IMU","ik":"逆运动学","fk":"正运动学",
    "urdf":"URDF","s2r":"sim2real","stl":"3D模型","dof":"自由度",
    "mianshi":"面试","fushi":"复试","baoyan":"保研","chuangguan":"闯关","freertos":"FreeRTOS","adrc":"ADRC",
    "npu":"NPU","uvm":"UVM","verilog":"Verilog","fifo":"FIFO","apb":"APB","shizhou":"时序","maichongzhenlie":"脉动阵列",
    "dianceng":"电调","biandui":"编队","zikong":"自控","xiankong":"现控","yunsuanfangda":"运放"
  };
  function expandQuery(q){
    var parts = q.split(/\s+/), changed = false, out = [];
    for(var i = 0; i < parts.length; i++){
      var p = parts[i];
      var map = PINYIN[p];
      if(map){ out.push(map); changed = true; } else { out.push(p); }
    }
    return { q: out.join(" "), changed: changed };
  }
  function renderSearch(overlay, q){
    var box = overlay.querySelector(".search-results");
    q = (q || "").trim().toLowerCase();
    if(!q){
      box.innerHTML = '<div class="search-empty">输入关键词开始搜索 —— 支持 标题 / 板块 / 描述 / 术语,多个词用空格分隔<br>例如:FOC、谐波、ROS2、Isaac、VLA、灵巧手、编码器、CAN</div>';
      return;
    }
    var ex = expandQuery(q);
    var idx = buildIndex();
    /* V2.1.33 修复:拼音别名展开会注入大写词形(foc→FOC、pid→PID),而下方匹配全部
       在小写化的 t/s/d/k 上做 indexOf——不统一小写会让 FOC/PID/ROS2/IMU 等所有
       拉丁别名永远零命中(E2E 首轮抓出的真实缺陷) */
    var terms = ex.q.split(/\s+/).filter(function(t){ return t; }).map(function(t){ return t.toLowerCase(); });
    var scored = [];
    for(var i = 0; i < idx.length; i++){
      var it = idx[i];
      var score = 0, ok = true;
      for(var j = 0; j < terms.length; j++){
        var t = terms[j];
        var inTitle = it.t.toLowerCase().indexOf(t) >= 0;
        var inSec   = it.s.toLowerCase().indexOf(t) >= 0;
        var inDesc  = it.d.toLowerCase().indexOf(t) >= 0;
        var inKw    = it.k.indexOf(t) >= 0;
        if(!(inTitle || inSec || inDesc || inKw)){ ok = false; break; }
        if(inTitle) score += 4;
        if(inSec)   score += 2;
        if(inDesc)  score += 1;
        if(inKw)    score += 1;
        if(inTitle && it.t.toLowerCase().indexOf(t) === 0) score += 1; /* 前缀命中加权 */
      }
      if(ok) scored.push({ s: score, h: it });
    }
    if(!scored.length){
      /* V2.1.21 兜底:中文整词零命中时按 2 字滑窗拆词宽松匹配。
         用户常直接输"谐波减速器",而关键词表是"谐波 行星 减速器"分写的,
         单 token 连续子串匹配必然落空;拆成 谐波/波减/减速/速器 后按命中数阈值放行 */
      var grams = [];
      for(var gi = 0; gi < terms.length; gi++){
        var gt = terms[gi];
        if(/[\u4e00-\u9fff]/.test(gt) && gt.length >= 3){
          for(var gp = 0; gp < gt.length - 1; gp++) grams.push(gt.substr(gp, 2));
        } else grams.push(gt);
      }
      if(grams.length > terms.length){
        var need = Math.max(2, grams.length - 1);
        for(var li = 0; li < idx.length; li++){
          var lit = idx[li];
          var hay = (lit.t + " " + lit.s + " " + lit.d + " " + lit.k).toLowerCase();
          var matched = 0;
          for(var lj = 0; lj < grams.length; lj++) if(hay.indexOf(grams[lj]) >= 0) matched++;
          if(matched >= need) scored.push({ s: matched * 2, h: lit });
        }
        if(scored.length){
          scored.sort(function(a, b){ return b.s - a.s; });
          var rootF = page().root || "";
          var baseF = rootF ? rootF + "/" : "";
          var htmlF = '<div class="search-count">共 ' + scored.length + ' 条结果(已自动按词组拆分匹配)</div>';
          for(var lk = 0; lk < scored.length; lk++){
            var lh = scored[lk].h;
            htmlF += '<a class="search-hit" href="' + baseF + lh.u + '">'
              + '<div class="hit-t">' + highlight(esc(lh.t), grams) + '</div>'
              + '<div class="hit-meta">' + highlight(esc(lh.s) + " · " + esc(lh.d), grams) + '</div></a>';
          }
          box.innerHTML = htmlF;
          return;
        }
      }
      var r0 = page().root || "";
      box.innerHTML = '<div class="search-empty">没有找到与「' + esc(q) + '」相关的内容,换个词试试<br>' +
        '<a class="search-ai-link" href="' + (r0 ? r0 + "/" : "") + '06_学习工具/13_AI答疑助手.html?q=' + encodeURIComponent(q) + '">🤖 让 AI 答疑试试 →</a></div>';
      return;
    }
    scored.sort(function(a, b){ return b.s - a.s; });
    var root = page().root || "";
    var base = root ? root + "/" : "";
    var html = '<div class="search-count">共 ' + scored.length + " 条结果(按相关度排序)</div>";
    for(var k = 0; k < scored.length; k++){
      var h = scored[k].h;
      var tt = highlight(esc(h.t), terms);
      var meta = highlight(esc(h.s) + " · " + esc(h.d), terms);
      html += '<a class="search-hit" href="' + base + h.u + '">'
        + '<div class="hit-t">' + tt + "</div>"
        + '<div class="hit-meta">' + meta + "</div></a>";
    }
    box.innerHTML = html;
  }
  function aiPageURL(q){
    var root = page().root || "";
    return (root ? root + "/" : "") + "06_学习工具/13_AI答疑助手.html" + (q ? "?q=" + encodeURIComponent(q) : "");
  }
  S.openSearch = function(initQuery){
    ensureSearchIndex(function(){
      var overlay = document.getElementById("site-search-overlay");
      if(!overlay){
        overlay = document.createElement("div");
        overlay.id = "site-search-overlay";
        overlay.className = "search-overlay";
        overlay.innerHTML = '<div class="search-box">'
          + '<div class="search-head">🔍 全站搜索 · ' + (buildIndex().length || 0) + ' 个页面'
          + '<span class="search-close" onclick="Site.closeSearch()">✕</span></div>'
          + '<input class="search-input" placeholder="输入关键词,回车打开第一条…">'
          + '<div class="search-results"></div>'
          + '<div class="search-ai" title="跳转到 AI 答疑助手,自动带上当前关键词">🤖 没找到?带关键词去问 <b>AI 答疑助手</b> →</div></div>';
        document.body.appendChild(overlay);
      }
      overlay.classList.add("show");
      var input = overlay.querySelector(".search-input");
      input.value = initQuery || "";
      input.focus();
      renderSearch(overlay, input.value);
      input.oninput = function(){ renderSearch(overlay, this.value); };
      input.onkeydown = function(e){
        if(e.key === "Enter"){
          var first = overlay.querySelector(".search-hit");
          if(first){ window.location.href = first.getAttribute("href"); }
        }
      };
      var aiRow = overlay.querySelector(".search-ai");
      if(aiRow) aiRow.onclick = function(){
        var qv = input.value.trim();
        S.closeSearch();
        window.location.href = aiPageURL(qv);
      };
    });
  };
  S.closeSearch = function(){
    var o = document.getElementById("site-search-overlay");
    if(o) o.classList.remove("show");
  };

  /* ---------- 版本号(全站页脚使用,与 CHANGELOG 同步) ---------- */
  S.VERSION = "V2.2.38(2026-12-17)";

  /* ---------- 每页学习目标注入(数据来自 _assets/page-meta.js) ---------- */
  function ensurePageMeta(cb){
    if(window.SITE_PAGE_META){ cb(); return; }
    var root = page().root || "";
    var s = document.createElement("script");
    s.src = (root ? root + "/" : "") + "_assets/page-meta.js";
    s.onload = function(){ cb(); };
    s.onerror = function(){ cb(); };
    document.head.appendChild(s);
  }
  function injectLearningGoals(){
    var P = page();
    if(!P.pageId) return;
    /* 已自带"学习目标"块的页面(模板新页)不重复注入 */
    var exists = document.querySelector(".key-point .kp-title");
    if(exists && /学习目标/.test(exists.textContent || "")) return;
    ensurePageMeta(function(){
      var meta = (window.SITE_PAGE_META || {})[P.pageId];
      if(!meta) return;
      var head = document.querySelector(".page-head");
      if(!head || !head.parentNode) return;
      var div = document.createElement("div");
      div.className = "key-point page-goals";
      var html = '<div class="kp-title">🎯 本页学习目标</div>';
      (meta.goals || []).forEach(function(g, i){ html += (i + 1) + ". " + g + "<br>"; });   /* 2026-09-19:原模板每行硬编码"1.",注入式目标块全显示 1.1.1. */
      if(meta.time)  html += "<b>建议用时:</b>" + meta.time + "　";
      if(meta.prereq) html += "<b>前置知识:</b>" + meta.prereq;
      div.innerHTML = html;
      head.parentNode.insertBefore(div, head.nextSibling);
    });
  }
  /* ---------- 更新日期 + 事实核实状态印章(评审 #14) ---------- */
  function injectPageStamp(){
    var P = page();
    if(!P.pageId) return;
    var head = document.querySelector(".page-head");
    if(!head || !head.parentNode) return;
    ensurePageMeta(function(){
      var meta = (window.SITE_PAGE_META || {})[P.pageId];
      var updated = (meta && meta.updated) ? meta.updated : "2026-08-15";
      var verified = (meta && meta.verified) ? meta.verified : "内容已核对";
      var stamp = document.createElement("div");
      stamp.className = "page-stamp";
      stamp.innerHTML = "📅 内容更新于 " + updated + " · 事实状态:" + verified;
      head.parentNode.insertBefore(stamp, head.nextSibling);
    });
  }

  /* 只保存站内课程的路径与小节。首页从已登记卡片中匹配，不直接使用存储中的链接。 */
  function initResume(){
    var key = "site-resume-v1", resume = document.getElementById("myResume");
    function refresh(){
      resume.hidden = true;
      try{
        var saved = JSON.parse(localStorage.getItem(key));
        if(!saved) return;
        var cards = document.querySelectorAll("a.card[href]");
        for(var i=0;i<cards.length;i++){
          if(cards[i].pathname !== saved.path || cards[i].origin !== location.origin) continue;
          var title = cards[i].querySelector(".t");
          if(!title) return;
          resume.href = cards[i].href.split("#")[0] + (saved.section ? "#" + encodeURIComponent(saved.section) : "");
          resume.textContent = "继续学习 · " + title.textContent.trim() + (saved.heading ? " / " + saved.heading : "") + " →";
          resume.hidden = false;
          return;
        }
      }catch(e){}
    }
    if(resume){
      refresh();
      window.addEventListener("pageshow", refresh);
      window.addEventListener("storage", function(e){ if(e.key===key) refresh(); });
    }else if(page().pageId && document.querySelector(".container h2")){
      function remember(){
        var a = document.querySelector("a.active[data-toc]");
        var section = a && a.getAttribute("data-toc");
        try{
          localStorage.setItem(key,JSON.stringify({path:location.pathname, section:section || "", heading:a ? a.textContent.trim().slice(0,42) : ""}));
        }catch(e){}
      }
      window.addEventListener("pagehide",remember);
      document.addEventListener("visibilitychange",function(){ if(document.hidden) remember(); });
    }
  }

  /* ---------- 锚点落点(自绘实时追靶,V2.2.16 重写 V2.1.27/28 的 initHashReanchor) ----------
     故障现场:首页点版本角标(#version)「连续跳三次」。根因是旧实现「版面高度一变就
     scrollIntoView 重落一次」:每次调用都把浏览器原生平滑滚动从头重启(ease-in 重新起步),
     而首页 .sec 挂了 content-visibility:auto,滚动途中板块逐个渲染、文档总高与目标绝对位置
     持续变化——实测 #version 顶边 8213→6699(漂移 1514px),于是一次跳转被切成 3 段,
     每段都从头加速,肉眼即「跳三次」。同时实测「完全不校正」的原生落点偏 1430px,
     所以校正本身是必需的,不能一删了之。
     方案:①锚点点击改由本站接管(URL 用 pushState 同步,不再让浏览器原生瞬跳);
     ②落点自绘——rAF 逐帧重新量目标位置(目标会移动就跟着移动),位置只进不退(倒走=可见跳变),
     落点误差 <1px;动画期间临时把 html 的 scroll-behavior 置 auto,避免每次 scrollTo 又触发原生缓动;
     ③落定后进入观察期:图片/KaTeX/板块惰性渲染迟到导致目标绝对位置再变时,仍以平滑追靶跟一次
     (旧的「重落」正是跳变来源),用户滚开或超时即收工,绝不常驻定时器;
     ④用户滚轮/触摸/滚动键随时接管;prefers-reduced-motion 与异常路径退回原生 scrollIntoView。
     保留 A-56 的目标(落点准=各页 scroll-margin-top 生效的位置),去掉它的副作用(多次重启的跳变)。 */
  function initAnchorLanding(){
    var DUR_MIN = 320, DUR_MAX = 1100, DRIFT = 4, SESSION_MS = 8000, WATCH_STEP = 150;
    var STEP_MAX = 90;   /* 单帧位移上限:动画是时间轴驱动,遇上惰性板块渲染那样的长帧
                            (实测单帧 360ms)会让位移一口气跳几百像素——按帧封顶,宁可慢一点也不瞬移 */
    var raf = 0, watch = 0, userOut = false, sessionEnd = 0, lastTargetY = 0;

    function num(v){ v = parseFloat(v); return isNaN(v) ? 0 : v; }
    function top(){ return window.pageYOffset || document.documentElement.scrollTop || (document.body ? document.body.scrollTop : 0) || 0; }
    function viewMax(){
      var d = document.documentElement;
      var h = Math.max(d.scrollHeight, document.body ? document.body.scrollHeight : 0);
      return Math.max(0, h - window.innerHeight);
    }
    function elOf(hash){
      var id;
      try{ id = decodeURIComponent(String(hash || "").slice(1)); }catch(e){ id = String(hash || "").slice(1); }
      if(!id) return null;
      try{ return document.getElementById(id); }catch(e2){ return null; }
    }
    /* 目标绝对位置:各页 scroll-margin-top 照常生效(顶栏不遮挡),并夹在可滚动范围内 */
    function targetY(el){
      var m = 0;
      try{ m = num(getComputedStyle(el).scrollMarginTop); }catch(e){}
      var y = el.getBoundingClientRect().top + top() - m;
      var max = viewMax();
      return y < 0 ? 0 : (y > max ? max : y);
    }
    function behavior(on){ try{ document.documentElement.style.scrollBehavior = on ? "auto" : ""; }catch(e){} }
    function moveTo(y){ try{ window.scrollTo(0, y); }catch(e){ document.documentElement.scrollTop = y; } }
    /* 瞬移必须先把 scroll-behavior 置 auto:站内 html{scroll-behavior:smooth} 会把这次
       scrollTo 变成一段新的平滑滚动(旧实现的重落跳变正来自此),落完再还原 */
    function jumpTo(y){ behavior(true); moveTo(Math.round(y)); behavior(false); }
    function stopRaf(){ if(raf){ cancelAnimationFrame(raf); raf = 0; } }
    function stopWatch(){ if(watch){ clearInterval(watch); watch = 0; } }
    function halt(){ stopRaf(); stopWatch(); behavior(false); }
    function nativeJump(el){ try{ el.scrollIntoView(true); }catch(e){ try{ el.scrollIntoView(); }catch(e2){} } }

    /* prefers-reduced-motion:不做动画,直接落定(与浏览器原生锚点一致的手感);
       惰性板块在落点附近渲染后目标位置还会微移,由观察期再补一次(首页实测 ≤240px)。 */

    /* 落定后的观察期:版面还在动(图片/公式/惰性板块)就再跟一次。
       两个信号分开看——目标绝对位置变了=版面动了(该跟);滚动位置自己变了=页面被滚走了
       (用户/回顶按钮/别的脚本,不抢控制权)。旧写法只看"离目标远不远",惰性板块一渲染
       目标就挪走上千像素,会被误判成"用户滚走了"而放弃校正(reduced-motion 路径实测偏 1790px)。 */
    function watchLayout(el){
      stopWatch();
      if(userOut) return;
      lastTargetY = targetY(el);
      var lastY = top();
      watch = setInterval(function(){
        try{
          if(userOut || Date.now() > sessionEnd){ stopWatch(); return; }
          var cur = top();
          if(Math.abs(cur - lastY) > 2){ stopWatch(); return; }   /* 被滚走了:交还控制权 */
          lastY = cur;
          var t = targetY(el);
          if(Math.abs(t - lastTargetY) <= DRIFT) return;
          lastTargetY = t;
          glide(el);
        }catch(err){ stopWatch(); }
      }, WATCH_STEP);
    }

    function glide(el, depth){
      stopRaf(); stopWatch();
      if(userOut || !el) return;
      var lvl = depth || 0;
      var from = top(), to = targetY(el);
      var reduce = false;
      try{ reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }catch(e){}
      if(reduce || Math.abs(to - from) < 1){    /* 少动效 / 已到位:直接落定,不启动动画 */
        jumpTo(to);
        /* 跳过长列表会触发 content-visibility 与浏览器滚动锚定，目标和视口可能同时偏移。
           在布局稳定前校正，不做过渡，用户输入立即终止。 */
        if(reduce){
          var frames=0;
          function settleJump(){
            raf=0;
            if(userOut) return;
            var y=targetY(el);
            if(Math.abs(y-top())>1) jumpTo(y);
            if(++frames<10) raf=requestAnimationFrame(settleJump);
            else watchLayout(el);
          }
          raf=requestAnimationFrame(settleJump);
        }else watchLayout(el);
        return;
      }
      var dur = Math.min(DUR_MAX, Math.max(DUR_MIN, DUR_MIN + Math.abs(to - from) * 0.14));
      behavior(true);
      var t0 = 0, settle = 0;
      function step(ts){
        if(userOut){ halt(); return; }
        if(!t0) t0 = ts;
        var tgt = targetY(el);                          /* 每帧现量:惰性板块渲染会让目标一路移动 */
        var cur = top();
        var p = Math.min(1, (ts - t0) / dur);
        var want;
        if(p < 1){
          settle = 0;
          want = from + (tgt - from) * (1 - Math.pow(1 - p, 3));   /* easeOutCubic */
        }else{
          settle++;
          want = cur + (tgt - cur) * 0.25;              /* 收尾:时间轴跑完改指数逼近 */
        }
        if(tgt > cur ? want < cur : want > cur) want = cur;        /* 只进不退:倒走就是用户看到的跳变 */
        if(want - cur > STEP_MAX) want = cur + STEP_MAX;           /* 长帧不瞬移(见 STEP_MAX 注释) */
        else if(cur - want > STEP_MAX) want = cur - STEP_MAX;
        var y = Math.round(want);
        if(y !== Math.round(cur)) moveTo(y);
        if(p < 1 || (Math.abs(tgt - cur) >= 1 && settle < 90)){
          raf = requestAnimationFrame(frame);
        }else{
          var rest = tgt - cur;
          /* 收尾时版面还在挪(目标又跑远)就再平滑跟一段,绝不瞬移补差;自限 5 层防病态循环 */
          if(Math.abs(rest) > 8 && lvl < 5){ glide(el, lvl + 1); return; }
          if(Math.abs(rest) >= 0.6) moveTo(Math.round(tgt));
          behavior(false);
          watchLayout(el);
        }
      }
      /* 动画里出任何意外都要把 scroll-behavior 还原(否则整站原生平滑滚动被永久关掉) */
      function frame(ts){
        raf = 0;
        try{ step(ts); }catch(err){ halt(); }
      }
      raf = requestAnimationFrame(frame);
    }

    function session(el){
      if(!el) return;
      userOut = false;
      sessionEnd = Date.now() + SESSION_MS;
      glide(el);
    }

    /* ---- 接管页内锚点点击:URL 照旧变(pushState),落点由上面的追靶动画决定 ---- */
    function anchorOf(node){
      while(node && node.nodeType === 1 && node !== document.documentElement){
        if(node.tagName === "A") return node;
        node = node.parentNode;
      }
      return null;
    }
    function localFragment(a){
      if(!a.hash) return false;
      if((a.getAttribute("href") || "").charAt(0) === "#") return true;   /* 纯 #id */
      try{                                                                /* xxx.html#id:同文档才接管 */
        return a.protocol === location.protocol && a.host === location.host
          && a.pathname === location.pathname && a.search === location.search;
      }catch(e){ return false; }
    }
    document.addEventListener("click", function(e){
      if(e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = anchorOf(e.target);
      if(!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      if(!localFragment(a)) return;
      var el = elOf(a.hash);
      if(!el) return;                                    /* 目标不存在:交回浏览器原生行为 */
      e.preventDefault();
      if(location.hash !== a.hash){
        try{ history.pushState(null, "", a.hash); }
        catch(err){ try{ location.hash = a.hash; return; }catch(e2){} }
      }
      session(el);
    }, false);

    /* 未经接管的情况(浏览器前进后退、页面自己改 hash、同文档但路径写法不同)照样接管校正 */
    window.addEventListener("hashchange", function(){ var el = elOf(location.hash); if(el) session(el); });
    if(location.hash && location.hash !== "#"){           /* 带锚点冷加载:原生已落错位,这里平滑落正 */
      var first = elOf(location.hash);
      if(first) session(first);
    }

    /* 用户一动就交还控制权(滚轮/触摸/滚动类按键);随后再点锚点会重新开始一次校正 */
    function takeOver(){ userOut = true; halt(); }
    window.addEventListener("wheel", takeOver, { passive: true });
    window.addEventListener("touchstart", takeOver, { passive: true });
    window.addEventListener("keydown", function(e){
      var k = e.keyCode || e.which || 0;
      /* 32 空格 / 33-40 PageUp·PageDown·Home·End·方向键:用户在滚页面(输入框打字不算) */
      if(k === 32 || (k >= 33 && k <= 40)) takeOver();
    });
    /* 环境异常(无 rAF 等)时退回原生锚点行为,至少不会卡住不动 */
    if(typeof window.requestAnimationFrame !== "function"){ glide = function(el){ nativeJump(el); }; }
  }

  /* ---------- V2.1.11 顶栏阅读进度环(scroll rAF 节流) ---------- */
  function initScrollProgress(){
    var el = document.querySelector(".nav-prog .np-p");
    if(!el) return;
    var txt = document.getElementById("navProgTxt");
    var ticking = false;
    function update(){
      ticking = false;
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var pct = h > 40 ? Math.min(100, Math.max(0, Math.round(window.scrollY / h * 100))) : 100;
      el.style.strokeDashoffset = (97.4 * (1 - pct / 100)).toFixed(1);
      if(txt) txt.textContent = pct + "%";
    }
    window.addEventListener("scroll", function(){
      if(!ticking){ ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* ---------- V2.1.11 卡片滚动错峰入场:只挂初始视口外的 .grid>.card;
     V2.1.12 修正:同一批进入视口的卡片按屏幕位置自上而下排序后依次播放,
     节奏整齐不再随机跳序;JS 不可用时不加 hold、一切如旧 ---------- */
  function initReveal(){
    var els = [];
    try{
      var all = document.querySelectorAll(".grid > .card");
      for(var i = 0; i < all.length; i++){
        if(all[i].getBoundingClientRect().top > window.innerHeight + 40) els.push(all[i]);
      }
    }catch(e){ return; }
    if(!els.length || !("IntersectionObserver" in window)) return;
    var reduce = false;
    try{ reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){}
    if(reduce) return;
    var io = new IntersectionObserver(function(entries){
      var coming = [];
      for(var i = 0; i < entries.length; i++){
        if(entries[i].isIntersecting) coming.push(entries[i].target);
      }
      if(!coming.length) return;
      coming.sort(function(a, b){ return a.getBoundingClientRect().top - b.getBoundingClientRect().top; });
      for(var j = 0; j < coming.length; j++){
        (function(el, idx){
          io.unobserve(el);
          setTimeout(function(){
            el.classList.remove("rv-hold");
            el.style.animation = "fadeUp .4s cubic-bezier(.2,.8,.3,1.05) both";
          }, idx * 40);
        })(coming[j], j);
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach(function(el){ el.classList.add("rv-hold"); io.observe(el); });
  }

  /* ---------- V2.1.12 顶栏按钮磁吸(hover 时按钮向鼠标微移 ≤3px,离开回弹) ---------- */
  function initMagnet(){
    if(!window.matchMedia || !matchMedia("(hover:hover) and (pointer:fine)").matches) return;
    try{ if(matchMedia("(prefers-reduced-motion: reduce)").matches) return; }catch(e){}
    var st = document.createElement("style");
    st.textContent = ".topnav .nav-search,.topnav .nav-theme,.topnav .nav-done,.topnav .nav-print,.topnav .nav-dd-btn,.topnav .nav-sst{transition:transform .2s cubic-bezier(.2,.8,.3,1.15),background-color .15s,border-color .15s,color .15s}";
    document.head.appendChild(st);
    var sel = ".nav-search,.nav-theme,.nav-done,.nav-print,.nav-sst,.nav-dd-btn";
    var btns = document.querySelectorAll(".topnav " + sel);
    for(var i = 0; i < btns.length; i++){
      (function(b){
        if(b.__mag) return;
        b.__mag = true;
        /* V2.1.32: pointermove 走 rAF 合并,每帧最多一次布局读取+写 transform */
        var magTick = false, magX = 0, magY = 0;
        b.addEventListener("pointermove", function(e){
          magX = e.clientX; magY = e.clientY;
          if(magTick) return;
          magTick = true;
          (window.requestAnimationFrame || function(fn){ setTimeout(fn, 16); })(function(){
            magTick = false;
            var r = b.getBoundingClientRect();
            var dx = (magX - r.left - r.width / 2) / (r.width / 2);
            var dy = (magY - r.top - r.height / 2) / (r.height / 2);
            b.style.transform = "translate(" + (dx * 3).toFixed(1) + "px," + (dy * 2.5).toFixed(1) + "px)";
          });
        });
        b.addEventListener("pointerleave", function(){ b.style.transform = ""; });
      })(btns[i]);
    }
  }

  /* ---------- 打印按钮(导航右侧) ---------- */
  function initPrintBtn(){
    var nav = document.querySelector(".topnav .nav-inner");
    if(!nav) return;
    var b = document.createElement("button");
    b.className = "nav-print";
    b.innerHTML = ICONS.print;
    b.title = "打印 / 导出 PDF"; b.setAttribute("aria-label","打印或导出PDF");
    b.onclick = function(){ window.print(); };
    /* V2.1.12c:插到搜索按钮后(图标三连聚在一起,汉堡保持最右) */
    var search = nav.querySelector(".nav-search");
    if(search && search.nextSibling) nav.insertBefore(b, search.nextSibling);
    else nav.appendChild(b);
  }

  /* ---------- AI 内嵌聊天挂件(V2.1.3):面板直接问答,复用 ai-assistant.js 引擎 ---------- */
  function initAiFab(){
    if(page().pageId === "06-13") return;   /* AI 完整页自身不显示 */
    var root = page().root || "";
    [ "_assets/ai-assistant.js", "_assets/ai-fab-chat.js" ].forEach(function(f){
      var sc = document.createElement("script");
      sc.src = (root ? root + "/" : "") + f;
      sc.async = true;
      document.head.appendChild(sc);
    });
  }

  /* ---------- 学习笔记面板加载口(V2.1.29,笔记提案 M1):仅内容页载入,首页/3D 主页不注入 ----------
     notes.js 自挂导航按钮与面板(样式/交互全在模块内);加载失败静默,不影响页面 */
  function initNotes(){
    if(!page().pageId) return;   /* 与打卡同口径:无 pageId 不注入 */
    var root = page().root || "";
    var sc = document.createElement("script");
    sc.src = (root ? root + "/" : "") + "_assets/notes.js";
    sc.async = true;
    sc.onerror = function(){};
    document.head.appendChild(sc);
  }

  /* ---------- PocketBase 集成层加载口(V2.1.29 批次四):笔记云同步 + 教师补充 ----------
     pb.js 自带健康检查,云端不可达整层静默(优雅降级);依赖 notes.js 的 SiteNotes API */
  /* ---------- 阅读模式加载口(V2.1.29 批次三):内容页载 reader.js(沉浸/字号/书签/连读) ---------- */
  function initReader(){
    if(!page().pageId) return;
    var root = page().root || "";
    var sc = document.createElement("script");
    sc.src = (root ? root + "/" : "") + "_assets/reader.js";
    sc.async = true;
    sc.onerror = function(){};
    document.head.appendChild(sc);
  }

  function initPB(){
    if(!page().pageId) return;
    var root = page().root || "";
    var sc = document.createElement("script");
    sc.src = (root ? root + "/" : "") + "_assets/pb.js";
    sc.async = true;
    sc.onerror = function(){};
    document.head.appendChild(sc);
  }

  document.addEventListener("keydown", function(e){
    if((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")){
      e.preventDefault(); S.openSearch();
    }
    if(e.key === "Escape") S.closeSearch();
  });

  /* ---------- 玻璃设计系统:样式引入 + 卡片水波纹(V2.1.0) ---------- */
  function initGlass(){
    var root = page().root || "";
    if(!document.querySelector('link[href*="glass.css"]')){
      var l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = (root ? root + "/" : "") + "_assets/glass.css";
      document.head.appendChild(l);
    }
    /* 自检挂件(缺文件静默,不影响站点)。V2.1.32(A-25)环境开关:仅本地预览
       (file:// 或 localhost/127.0.0.1/::1)或显式 ?selftest=1 时注入,
       线上访客不再常驻运行自检(性能/噪音) */
    var sstHost = location.hostname;
    var sstLocal = location.protocol === "file:" || sstHost === "localhost" || sstHost === "127.0.0.1" || sstHost === "::1";
    if((sstLocal || /[?&]selftest=1/.test(location.search)) && !document.querySelector('script[src*="site-selftest.js"]')){
      var st = document.createElement("script");
      st.src = (root ? root + "/" : "") + "_assets/site-selftest.js";
      st.async = true;
      st.onerror = function(){};
      document.body.appendChild(st);
    }
    document.addEventListener("pointerdown", function(e){
      var t = e.target;
      while(t && t !== document.body && !(t.classList && (t.classList.contains("card") || t.classList.contains("glass-ripple") || t.classList.contains("nav-dd-btn") || t.classList.contains("nav-search") || t.classList.contains("nav-theme")))) t = t.parentNode;
      if(!t || t === document.body || !t.classList) return;
      var r = t.getBoundingClientRect();
      var w = document.createElement("span");
      w.className = "glass-ripple-wave";
      var size = Math.max(r.width, r.height) * 2.6;
      w.style.width = w.style.height = size + "px";
      w.style.left = (e.clientX - r.left - size/2) + "px";
      w.style.top = (e.clientY - r.top - size/2) + "px";
      var w2 = w.cloneNode(true);                       /* 第二圈:延迟跟随,水面荡开感 */
      w2.style.animationDelay = ".13s";
      w2.style.opacity = ".55";
      t.appendChild(w); t.appendChild(w2);
      setTimeout(function(){ if(w.parentNode) w.remove(); if(w2.parentNode) w2.remove(); }, 1150);
    });
  }

  /* ---------- V2.1.25 全站专业英语词卡(点击朗读) ----------
     ① 导航左上角「?」按钮开词卡面板(分类/搜索/点击卡片朗读,美式 en-US 优先本地音色)
     ② 点读模式(localStorage site-en-tap):开启后点击页面任意英文单词即朗读
     ③ 全局 [data-say] 委托:任何带 data-say 的元素点击即朗读(如 07-06 架构图色块)
     数据源:_assets/en-terms.js(懒加载,同时供板块评分.js 做英语维度统计) */
  var EN_VOICE = null;      /* 缓存选中的美式音色 */
  var EN_VOICE_TRIED = false;
  var ENP = null;           /* 面板 DOM */
  var EN_TAB = "all";       /* 当前分类 */
  var EN_Q = "";            /* 搜索词 */
  function enPickVoice(){
    try{
      if(!window.speechSynthesis) return null;
      var vs = window.speechSynthesis.getVoices() || [];
      var en = vs.filter(function(v){ return /^en([-_]|$)/i.test(v.lang || ""); });
      if(!en.length) return null;
      var us = en.filter(function(v){ return /en-US/i.test(v.lang); });
      var usLocal = us.filter(function(v){ return v.localService; });
      /* 单词朗读场景:本地音色零网络延迟最稳(对齐 16_保研英语面试 TTS v4 结论) */
      EN_VOICE = usLocal[0] || us[0] || en[0];
      return EN_VOICE;
    }catch(e){ return null; }
  }
  S.speakEN = function(text){
    try{
      if(!window.speechSynthesis || !window.SpeechSynthesisUtterance) return false;
      var syn = window.speechSynthesis;
      if(!EN_VOICE){ EN_VOICE = enPickVoice(); }
      syn.cancel();
      var u = new window.SpeechSynthesisUtterance(String(text));
      u.lang = (EN_VOICE && EN_VOICE.lang) || "en-US";
      if(EN_VOICE) u.voice = EN_VOICE;
      u.rate = 0.9; u.volume = 1;
      syn.speak(u);
      return true;
    }catch(e){ return false; }
  };
  if(window.speechSynthesis && speechSynthesis.addEventListener){
    speechSynthesis.addEventListener("voiceschanged", function(){ EN_VOICE_TRIED = false; enPickVoice(); });
  }
  function ensureEnTerms(cb){
    if(window.EN_TERMS){ cb(); return; }
    var root = (page().root) || "";
    S.loadScript((root ? root + "/" : "") + "_assets/en-terms.js", function(){ cb(); });
  }
  function enEsc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function buildEnPanel(){
    var cats = (window.EN_TERMS && window.EN_TERMS.cats) || [];
    var tabs = '<button class="enp-tab on" data-cat="all">全部</button>';
    cats.forEach(function(c){ tabs += '<button class="enp-tab" data-cat="' + c.id + '">' + enEsc(c.name) + '</button>'; });
    var p = document.createElement("div");
    p.className = "en-panel";
    p.id = "enPanel";
    p.innerHTML = '<div class="enp-head"><b>🔊 专业英语词卡</b><span class="enp-sub">点击卡片朗读 · 美式发音</span>'
      + '<button class="enp-x" type="button" title="关闭 (Esc)">×</button></div>'
      + '<div class="enp-tools">'
      + '<label class="enp-tap"><input type="checkbox" id="enTapChk"> 点读模式:点击页面上的英文单词即朗读</label>'
      + '<input type="text" class="enp-q" id="enpQ" placeholder="筛选术语(英文/中文)…" />'
      + '</div>'
      + '<div class="enp-tabs">' + tabs + '</div>'
      + '<div class="enp-list" id="enpList"></div>'
      + '<div class="enp-foot">默认美式口音,优先本地音色零延迟 · Esc 关闭 · 词表同时用于全站「专业英语」评分维度</div>';
    document.body.appendChild(p);
    ENP = p;
    p.querySelector(".enp-x").addEventListener("click", function(){ S.toggleEnPanel(); });
    p.querySelector(".enp-q").addEventListener("input", function(){
      EN_Q = this.value.trim().toLowerCase();
      renderEnCards();
    });
    var tabsEl = p.querySelectorAll(".enp-tab");
    for(var i = 0; i < tabsEl.length; i++){
      tabsEl[i].addEventListener("click", function(){
        EN_TAB = this.getAttribute("data-cat");
        var all = p.querySelectorAll(".enp-tab");
        for(var j = 0; j < all.length; j++) all[j].className = "enp-tab" + (all[j] === this ? " on" : "");
        renderEnCards();
      });
    }
    var chk = p.querySelector("#enTapChk");
    try{ chk.checked = localStorage.getItem("site-en-tap") === "1"; }catch(e){}
    chk.addEventListener("change", function(){
      S.enTap = this.checked;
      try{ localStorage.setItem("site-en-tap", this.checked ? "1" : "0"); }catch(e){}
      var b = document.body;
      if(b) b.className = (b.className || "").replace(/\s*en-tap-on/g, "") + (this.checked ? " en-tap-on" : "");
    });
    if(chk.checked){ S.enTap = true; var b2 = document.body; if(b2) b2.className = (b2.className || "") + " en-tap-on"; }
    renderEnCards();
  }
  function renderEnCards(){
    if(!ENP || !window.EN_TERMS) return;
    var list = ENP.querySelector("#enpList");
    var cats = window.EN_TERMS.cats || [];
    var html = "";
    cats.forEach(function(c){
      if(EN_TAB !== "all" && EN_TAB !== c.id) return;
      var shown = [];
      c.terms.forEach(function(t){
        if(EN_Q){
          var en = (t.en || "").toLowerCase(), zh = t.zh || "";
          if(en.indexOf(EN_Q) < 0 && zh.indexOf(EN_Q) < 0) return;
        }
        shown.push(t);
      });
      if(!shown.length) return;
      if(EN_Q){
        shown.forEach(function(t){
          html += '<div class="en-card" data-en="' + enEsc(t.say || t.en) + '"><b>' + enEsc(t.en) + '</b><span>' + enEsc(t.zh) + '</span><i>🔊</i></div>';
        });
      }else{
        html += '<div class="enp-cat">' + enEsc(c.name) + '</div>';
        shown.forEach(function(t){
          html += '<div class="en-card" data-en="' + enEsc(t.say || t.en) + '"><b>' + enEsc(t.en) + '</b><span>' + enEsc(t.zh) + '</span><i>🔊</i></div>';
        });
      }
    });
    list.innerHTML = html || '<div class="enp-empty">没有匹配的术语</div>';
    var cards = list.querySelectorAll(".en-card");
    for(var i = 0; i < cards.length; i++){
      cards[i].addEventListener("click", function(){
        var w = this.getAttribute("data-en");
        if(S.speakEN(w)){
          this.className = "en-card saying";
          var el = this;
          setTimeout(function(){ el.className = "en-card"; }, 900);
        }
      });
    }
  }
  S.toggleEnPanel = function(){
    if(ENP){ ENP.remove(); ENP = null; return; }
    ensureEnTerms(function(){ buildEnPanel(); });
  };
  document.addEventListener("keydown", function(e){
    if(e.keyCode === 27 && ENP){ S.toggleEnPanel(); }
  });
  /* 点读模式:点击页面任意英文单词即朗读(捕获阶段;链接内英文会拦截跳转) */
  function enPickWord(e){
    try{
      if(document.caretRangeFromPoint){
        var range = document.caretRangeFromPoint(e.clientX, e.clientY);
        if(range && range.startContainer && range.startContainer.nodeType === 3){
          var text = range.startContainer.textContent, off = range.startOffset;
          var L = off, R = off;
          while(L > 0 && /[A-Za-z0-9'\-]/.test(text.charAt(L - 1))) L--;
          while(R < text.length && /[A-Za-z0-9'\-]/.test(text.charAt(R))) R++;
          if(R > L) return text.slice(L, R);
        }
      }
    }catch(err){}
    var t = ((e.target && e.target.textContent) || "").trim().slice(0, 100);
    var m = t.match(/[A-Za-z][A-Za-z0-9'\-]*(?:\s+[A-Za-z][A-Za-z0-9'\-]*){0,3}/);
    return m ? m[0] : "";
  }
  var EN_TAP_BOUND = false;
  function initEnTapListener(){
    if(EN_TAP_BOUND) return;
    EN_TAP_BOUND = true;
    document.addEventListener("click", function(e){
      if(!S.enTap) return;
      var t = e.target;
      if(t.closest && (t.closest(".en-panel") || t.closest(".topnav"))) return;
      if(t.closest && t.closest("[data-say]")) return; /* data-say 走专用委托,避免读两次 */
      var word = enPickWord(e);
      if(!word) return;
      if(t.closest && t.closest("a")) e.preventDefault();
      /* 页面自带内置音频引擎(16_保研英语面试 V2.1.28)时委托给它:预生成 MP3 毫秒级起播,
         也免得两套 TTS 调度挤在同一个 speechSynthesis 里互相 cancel(点读卡顿的根源之一) */
      if(window.SITE_EN_WORD){ window.SITE_EN_WORD(word); return; }
      S.speakEN(word);
    }, true);
  }
  /* 全局 [data-say] 委托:架构图色块等,点击朗读 + 高亮(my-saying) */
  function initDataSay(){
    document.addEventListener("click", function(e){
      var t = e.target, found = null;
      while(t && t !== document){
        if(t.getAttribute && t.getAttribute("data-say")){ found = t; break; }
        t = t.parentNode;
      }
      if(!found) return;
      var say = found.getAttribute("data-say");
      if(!say) return;
      if(S.speakEN(say) && found.classList){
        found.classList.add("my-saying");
        setTimeout(function(){ found.classList.remove("my-saying"); }, 1200);
      }
    }, true);
  }
  function initEnModule(){
    try{ S.enTap = localStorage.getItem("site-en-tap") === "1"; }catch(e){ S.enTap = false; }
    if(!EN_VOICE_TRIED){ EN_VOICE_TRIED = true; enPickVoice(); }
    initDataSay();
    initEnTapListener();
    var st = document.createElement("style");
    st.textContent = '.nav-enq{background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.14);color:#c9d1d9;width:30px;height:30px;border-radius:50%;cursor:pointer;font-family:Georgia,serif;font-size:15px;font-weight:bold;line-height:1;transition:.15s;flex-shrink:0}.nav-enq:hover{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.32);color:#fff;transform:scale(1.06)}html:not([data-theme-early="dark"]) .nav-enq{background:rgba(37,99,235,.08);border-color:rgba(37,99,235,.25);color:#2563eb}html:not([data-theme-early="dark"]) .nav-enq:hover{background:rgba(37,99,235,.16);color:#0f172a}'
      + '.en-panel{position:fixed;top:62px;right:12px;width:min(430px,calc(100vw - 24px));max-height:calc(100vh - 90px);display:flex;flex-direction:column;background:rgba(12,17,26,.96);border:1px solid rgba(140,190,255,.32);border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.55);z-index:320;backdrop-filter:blur(20px) saturate(150%);overflow:hidden}html:not([data-theme-early="dark"]) .en-panel{background:rgba(255,255,255,.98);border-color:rgba(60,90,140,.22);box-shadow:0 20px 50px rgba(40,70,130,.22)}'
      + '.enp-head{display:flex;align-items:center;gap:8px;padding:13px 16px 9px;color:#eef4fb;font-size:14.5px}html:not([data-theme-early="dark"]) .enp-head{color:#0f172a}.enp-sub{font-size:11px;color:#8b98a9;font-weight:normal;flex:1}.enp-x{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);color:inherit;width:26px;height:26px;border-radius:50%;cursor:pointer;font-size:14px;line-height:1}html:not([data-theme-early="dark"]) .enp-x{background:rgba(37,99,235,.06);border-color:rgba(37,99,235,.2)}'
      + '.enp-tools{padding:0 14px 9px;display:flex;flex-direction:column;gap:8px}.enp-tap{font-size:12px;color:#aab8c8;display:flex;align-items:center;gap:6px;cursor:pointer}html:not([data-theme-early="dark"]) .enp-tap{color:#475569}.enp-q{width:100%;box-sizing:border-box;font-size:12.5px;padding:7px 10px;border-radius:9px;border:1px solid rgba(140,190,255,.25);background:rgba(255,255,255,.05);color:inherit;outline:none}html:not([data-theme-early="dark"]) .enp-q{background:rgba(37,99,235,.04);border-color:rgba(37,99,235,.25)}.enp-q:focus{border-color:#58a6ff}'
      + '.enp-tabs{padding:0 14px 8px;display:flex;flex-wrap:wrap;gap:5px}.enp-tab{font-size:11.5px;padding:4px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#aab8c8;cursor:pointer;font-family:inherit}html:not([data-theme-early="dark"]) .enp-tab{background:rgba(37,99,235,.05);border-color:rgba(37,99,235,.2);color:#475569}.enp-tab.on{background:rgba(88,166,255,.28);border-color:#58a6ff;color:#fff;font-weight:bold}html:not([data-theme-early="dark"]) .enp-tab.on{background:rgba(37,99,235,.14);border-color:#2563eb;color:#1d4ed8}'
      + '.enp-list{overflow-y:auto;padding:2px 14px 12px;flex:1}.enp-cat{font-size:11px;color:#8b98a9;margin:9px 0 5px;font-weight:bold}'
      + '.en-panel .en-card{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.08);margin:4px 0;cursor:pointer;transition:.13s;background:rgba(255,255,255,.03)}html:not([data-theme-early="dark"]) .en-panel .en-card{border-color:rgba(37,99,235,.14);background:rgba(37,99,235,.03)}.en-panel .en-card:hover{border-color:#58a6ff;background:rgba(88,166,255,.12)}.en-panel .en-card b{font-size:13px;color:#eef4fb;white-space:nowrap}html:not([data-theme-early="dark"]) .en-panel .en-card b{color:#0f172a}.en-panel .en-card span{font-size:11px;color:#8b98a9;flex:1}html:not([data-theme-early="dark"]) .en-panel .en-card span{color:#5a6a85}.en-panel .en-card i{font-style:normal;font-size:12px;opacity:.6}.en-panel .en-card.saying{border-color:#22c55e;background:rgba(34,197,94,.14)}'
      + '.enp-empty{padding:22px;text-align:center;color:#8b98a9;font-size:12.5px}.enp-foot{padding:8px 16px;border-top:1px solid rgba(255,255,255,.08);font-size:10.5px;color:#8b98a9}html:not([data-theme-early="dark"]) .enp-foot{border-color:rgba(37,99,235,.12);color:#7c8aa0}'
      + '[data-say]{cursor:pointer}body.en-tap-on{cursor:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2724%27 height=%2724%27%3E%3Ctext y=%2718%27 font-size=%2716%27%3E%F0%9F%94%8A%3C/text%3E%3C/svg%3E") 4 4, auto}';
    document.head.appendChild(st);
  }

  /* ---------- 代码块增强:复制按钮 + 轻量语法高亮(2026-12-09) ----------
     现状:全站 365 个 <pre>,0 个标了 language class,其中约 259 个【不是代码】
     (ASCII 结构图 / 公式推导 / 算例)。所以:
       - 复制按钮:全部 pre 都加(公式和 ASCII 图也常要复制)
       - 语法高亮:只对「内容特征判定为代码」的块生效,绝不染示意图
     零依赖:不引 highlight.js(站点约定零构建、离线可用,也不想为 100 个代码块
     多背 100KB+ 库),自己写单遍扫描器。
     跳过:pre.mermaid(会被渲染成图)、已带 .sl-pre 的(幂等)。 */
  /* 否决特征:命中任一就整块不高亮,宁可漏判也不染花示意图。
     实测样例:目录树(dev_ws/ ├── src/)、DH 矩阵、ASCII 手臂姿态图。
     box-drawing 改为「按占比」而不是「出现即否决」:实测 Verilog 的状态机代码块里
     混有少量 ─ │ 装饰字符(注释里画的状态转移图),整块否决会把 16/16 的正确判定
     压到 13/16。占比 > 2% 才认为是示意图。 */
  var SL_VETO = [
    /[θψφλτωΔΩπΣ]/,              /* 希腊字母:公式推导 */
    /[⁻¹²³ᵀ⁺]/,                  /* 上下标:矩阵转置 / 伪逆 */
    /^\s*[A-Za-z]\s*=\s*[\[\(]/m /* 形如 "T = [" 的矩阵赋值 */
  ];
  var SL_BOX_RE = /[├└│┌┐┘┬┴┼─━]/g;
  function slIsDiagram(text){
    if(!text) return false;
    var m = text.match(SL_BOX_RE);
    if(!m) return false;
    return (m.length / text.length) > 0.02;   /* 占比阈值 */
  }
  var SL_LANG_RULES = [
    /* 顺序即优先级:先匹配特征最强的 */
    { id:"xml",    re:/(^|\n)\s*(<\?xml|<!DOCTYPE|<!--[\s\S]*?-->\s*\n\s*<[a-zA-Z_][\w:.-]*[\s>])/ },
    { id:"c",      re:/(^|\n)\s*(#include\s*[<"]|#define\s+\w+|typedef\s+\w|static\s+(inline\s+)?\w+\s+\w+\s*\(|void\s+\w+\s*\(|int\s+main\s*\()/ },
    { id:"verilog",re:/(^|\n)\s*(module\s+\w+|always\s*@|assign\s+\w+|reg\s*\[|wire\s*\[|endmodule)/ },
    { id:"py",     re:/(^|\n)\s*(import\s+\w+|from\s+\w+\s+import|def\s+\w+\s*\(|class\s+\w+\s*[\(:]|if\s+__name__|self\.\w+\s*[\(=]|\w+\.\w+\s*=\s*\w+\.\w+\()/ },
    { id:"cmake",  re:/cmake_minimum_required|add_executable\s*\(|find_package\s*\(/ },
    { id:"yaml",   re:/(^|\n)[a-zA-Z_][\w.-]*:\s*\S+(\n\s+-\s|\n\s+[a-zA-Z_][\w.-]*:)/ },
    { id:"sh",     re:/(^|\n)\s*(\$\s+\w|sudo\s+\w|npm\s+(install|run)|pip\s+install|git\s+(clone|add|commit|push)|ros2\s+\w|colcon\s+\w|mkdir\s+-|cd\s+[\w~])/ },
    { id:"js",     re:/(^|\n)\s*(function\s+\w+\s*\(|const\s+\w+\s*=|let\s+\w+\s*=|var\s+\w+\s*=|=>\s*\{)/ }
  ];
  var SL_KEYWORDS = {
    c:"if else for while do switch case break continue return goto sizeof typedef struct union enum static const volatile extern inline void int long short char float double unsigned signed NULL true false",
    verilog:"module endmodule always assign reg wire input output inout begin end if else case endcase default for while function endfunction parameter localparam posedge negedge or and not xor",
    py:"import from as def class return if elif else for while in not and or is None True False pass break continue with try except finally raise lambda yield global nonlocal assert del self",
    cmake:"project add_executable add_library find_package target_link_libraries include_directories set if else endif foreach endforeach function endfunction cmake_minimum_required VERSION REQUIRED",
    sh:"if then else elif fi for do done while case esac function return exit export local source echo cd sudo",
    js:"function var let const if else for while do switch case break continue return new typeof instanceof null undefined true false async await try catch finally throw class extends import export default"
  };
  /* XML / YAML 没有关键字表,走专用着色:标签名 / 属性名 / 键名。
     若不单独处理,slHighlight 会因关键字表为空直接返回 null,
     识别对了也不高亮(2026-12-09 实测漏判)。 */
  function slHighlightXml(text){
    var esc = function(s){ return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); };
    return esc(text)
      .replace(/&lt;!--[\s\S]*?--&gt;/g, function(m){ return '<span class="sl-hl-com">' + m + "</span>"; })
      .replace(/(&lt;\/?)([\w:.-]+)/g, function(_, a, b){ return a + '<span class="sl-hl-kw">' + b + "</span>"; })
      .replace(/([\w:.-]+)=(&quot;|")/g, function(_, a, q){ return '<span class="sl-hl-fn">' + a + "</span>=" + q; });
  }
  function slHighlightYaml(text){
    var esc = function(s){ return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); };
    return esc(text)
      .replace(/(^|\n)(\s*)(#.*)$/gm, function(_, a, b, c){ return a + b + '<span class="sl-hl-com">' + c + "</span>"; })
      .replace(/(^|\n)(\s*)([\w.-]+)(:)/g, function(_, a, b, c, d){ return a + b + '<span class="sl-hl-fn">' + c + "</span>" + d; });
  }
  /* 单遍扫描:把源码切成 注释 / 字符串 / 预处理 / 数字 / 标识符 / 其他,
     标识符再查关键字表。之所以不用「逐个正则 replace」,是因为后一个正则
     会匹配到前一个已生成的 <span class="..."> 里,把标签吃坏。 */
  function slHighlight(text, lang){
    var kw = SL_KEYWORDS[lang] || "";
    if(!kw) return null;
    var kwMap = {};
    kw.split(/\s+/).forEach(function(w){ if(w) kwMap[w] = 1; });
    var isC = (lang === "c" || lang === "verilog");
    var out = "", i = 0, n = text.length;
    function esc(s){
      return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    }
    while(i < n){
      var ch = text.charAt(i), nx = text.charAt(i+1);
      /* 注释 */
      if(isC && ch === "/" && nx === "/"){
        var e = text.indexOf("\n", i); if(e < 0) e = n;
        out += '<span class="sl-hl-com">' + esc(text.slice(i, e)) + "</span>"; i = e; continue;
      }
      if(isC && ch === "/" && nx === "*"){
        var e2 = text.indexOf("*/", i + 2); e2 = (e2 < 0) ? n : e2 + 2;
        out += '<span class="sl-hl-com">' + esc(text.slice(i, e2)) + "</span>"; i = e2; continue;
      }
      if(lang === "py" || lang === "sh" || lang === "yaml"){
        if(ch === "#"){
          var e3 = text.indexOf("\n", i); if(e3 < 0) e3 = n;
          out += '<span class="sl-hl-com">' + esc(text.slice(i, e3)) + "</span>"; i = e3; continue;
        }
      }
      /* 字符串 */
      if(ch === '"' || ch === "'" || (ch === "`" && lang === "js")){
        var q = ch, j = i + 1;
        while(j < n){
          if(text.charAt(j) === "\\"){ j += 2; continue; }
          if(text.charAt(j) === q) break;
          if(q !== "`" && text.charAt(j) === "\n") break;   /* 不跨行 */
          j++;
        }
        var end = (j < n && text.charAt(j) === q) ? j + 1 : j;
        out += '<span class="sl-hl-str">' + esc(text.slice(i, end)) + "</span>"; i = end; continue;
      }
      /* C 预处理 */
      if(isC && ch === "#" && /[a-zA-Z]/.test(text.charAt(i+1) || "")){
        var e4 = text.indexOf("\n", i); if(e4 < 0) e4 = n;
        out += '<span class="sl-hl-pre">' + esc(text.slice(i, e4)) + "</span>"; i = e4; continue;
      }
      /* 数字 */
      if(/[0-9]/.test(ch) && !/[A-Za-z_]/.test(text.charAt(i-1) || "")){
        var k = i; while(k < n && /[0-9a-fA-FxX._]/.test(text.charAt(k))) k++;
        out += '<span class="sl-hl-num">' + esc(text.slice(i, k)) + "</span>"; i = k; continue;
      }
      /* 标识符 / 关键字 */
      if(/[A-Za-z_]/.test(ch)){
        var m = i; while(m < n && /[A-Za-z0-9_]/.test(text.charAt(m))) m++;
        var word = text.slice(i, m);
        if(kwMap[word]){
          out += '<span class="sl-hl-kw">' + esc(word) + "</span>";
        } else if(text.charAt(m) === "("){
          out += '<span class="sl-hl-fn">' + esc(word) + "</span>";
        } else { out += esc(word); }
        i = m; continue;
      }
      out += esc(ch); i++;
    }
    return out;
  }
  function slDetectLang(text){
    /* 先过否决:示意图 / 公式一律不高亮 */
    if(slIsDiagram(text)) return "";
    for(var v = 0; v < SL_VETO.length; v++){
      if(SL_VETO[v].test(text)) return "";
    }
    for(var i = 0; i < SL_LANG_RULES.length; i++){
      if(SL_LANG_RULES[i].re.test(text)) return SL_LANG_RULES[i].id;
    }
    return "";
  }
  function slCopyText(pre){
    /* 克隆后摘掉复制按钮再取文本 —— 直接读 pre.textContent 会把按钮上的
       「复制」两个字一起带走(2026-12-09 实测:剪贴板里出现 "…demo.launch.py复制复制")。 */
    var clone = pre.cloneNode(true);
    var btns = clone.querySelectorAll(".sl-copy");
    for(var i = 0; i < btns.length; i++){ btns[i].parentNode.removeChild(btns[i]); }
    return (clone.textContent || "").replace(/ /g, " ");
  }
  function slCopy(pre, btn){
    var text = slCopyText(pre);
    function ok(){ btn.textContent = "已复制"; btn.classList.add("ok");
      setTimeout(function(){ btn.textContent = "复制"; btn.classList.remove("ok"); }, 1400); }
    function fallback(){
      /* 老内核 / 非安全上下文(clipboard API 需要 https 或 localhost) */
      try{
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.top = "-9999px";
        document.body.appendChild(ta); ta.select();
        var done = document.execCommand("copy");
        document.body.removeChild(ta);
        if(done){ ok(); } else { btn.textContent = "复制失败"; }
      }catch(e){ btn.textContent = "复制失败"; }
    }
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else { fallback(); }
  }
  function initCodeBlocks(){
    var pres = document.querySelectorAll("pre");
    for(var i = 0; i < pres.length; i++){
      var pre = pres[i];
      if(pre.classList.contains("mermaid")) continue;          /* 会被渲染成图,别碰 */
      if(pre.classList.contains("sl-pre")) continue;           /* 幂等 */
      if(pre.closest && pre.closest(".sl-copy-host")) continue;
      pre.classList.add("sl-pre");

      /* 高亮:只对判定为代码的块做。
         注意必须写进原有的 <code> 而不是 pre.innerHTML —— 直接覆盖 pre 会把
         <code> 包裹整个丢掉,连带丢掉 `pre code{...}` 的样式继承(2026-12-09 实测发现)。
         先取纯文本再重新注入,避免「实体被二次转义」。 */
      var lang = slDetectLang(pre.textContent || "");
      if(lang){
        var raw = pre.textContent || "";
        var html = (lang === "xml") ? slHighlightXml(raw)
                 : (lang === "yaml") ? slHighlightYaml(raw)
                 : slHighlight(raw, lang);
        var host = pre.querySelector("code") || pre;
        if(html){ host.innerHTML = html; }
      }

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sl-copy";
      btn.textContent = "复制";
      btn.setAttribute("aria-label", "复制代码块内容");
      /* 闭包绑定当前 pre */
      (function(p, b){ b.addEventListener("click", function(){ slCopy(p, b); }); })(pre, btn);
      pre.appendChild(btn);
    }
  }

  /* ---------- 跳到主内容(skip link,2026-12-09) ----------
     全站此前没有 skip link,键盘用户每翻一页都要先 Tab 穿过整条顶栏(8~12 个链接)
     才能到正文。这里用 JS 注入而不是改 105 个页面的 HTML:
     - 目标容器各页不同(内页是 .container / .page-head,首页是导航之后的第一个内容块),
       静态写死 id 容易漏页,动态找更稳
     - 样式(.sl-skip / .sl-main)在 site.css,没引 site.css 的页面自然不生效,不会裸奔
     - 找不到合适容器就什么都不做(重定向页/独立页),不报错 */
  function initSkipLink(){
    if(document.querySelector(".sl-skip")) return;                 /* 幂等 */
    var target = document.querySelector("main")
              || document.querySelector(".container")
              || document.querySelector(".page-head")
              || document.querySelector(".hero");
    if(!target) return;
    if(!target.id){ target.id = "slMain"; }
    if(!target.classList.contains("sl-main")){ target.classList.add("sl-main"); }
    /* tabindex=-1:让容器可被编程式聚焦,但不进入 Tab 序列 */
    if(!target.hasAttribute("tabindex")){ target.setAttribute("tabindex", "-1"); }
    var a = document.createElement("a");
    a.className = "sl-skip";
    a.href = "#" + target.id;
    a.textContent = "跳到主内容";
    a.addEventListener("click", function(){
      /* 聚焦到容器,让后续 Tab 从正文开始;preventDefault 避免地址栏出现 # 造成历史污染 */
      try{ target.focus(); }catch(e){}
    });
    document.body.insertBefore(a, document.body.firstChild);
  }

  /* ---------- 首页版本历史「收起/展开」按钮(V2.2.37) ----------
     修一个既有缺陷:该按钮的 onclick="toggleVersionHist()" 自上线起**只有调用没有定义**
     (全仓 grep 只有那一处 onclick),点下去必抛 ReferenceError、按钮完全无效。
     实现要点:
       - 片段未注入时点击:先触发加载,加载完再执行折叠(否则用户点了没反应)
       - 首次点击时把「用户已选收起」记在按钮上,避免懒加载把状态覆盖回去
     幂等:重复绑定前先查 data-bound。 */
  function initVerToggleBtn(){
    var btn = document.getElementById("verToggleBtn");
    if(!btn || btn.getAttribute("data-bound") === "1") return;
    btn.setAttribute("data-bound", "1");
    var box = document.getElementById("verHistLazy");
    function details(){
      return box ? [].slice.call(box.querySelectorAll("details")) : [];
    }
    function apply(collapse){
      var ds = details();
      for(var i = 0; i < ds.length; i++){ ds[i].open = !collapse; }
      btn.textContent = collapse ? "▼ 展开历史" : "▲ 收起历史";
      btn.setAttribute("data-collapsed", collapse ? "1" : "0");
    }
    btn.addEventListener("click", function(){
      var collapse = btn.getAttribute("data-collapsed") !== "1";
      var ds = details();
      if(ds.length){
        apply(collapse);
        return;
      }
      /* 片段还没注入:先记下用户意图,等注入完成后兑现 */
      btn.setAttribute("data-collapsed", collapse ? "1" : "0");
      btn.textContent = collapse ? "▼ 展开历史" : "▲ 收起历史";
      if(box) box.setAttribute("data-pending-collapse", collapse ? "1" : "0");
    });
    /* 供懒加载完成后调用:兑现挂起的折叠意图 */
    window.__applyVerCollapse = function(){
      if(!box) return;
      var p = box.getAttribute("data-pending-collapse");
      if(p === "1"){ apply(true); box.removeAttribute("data-pending-collapse"); }
      else if(p === "0"){ apply(false); box.removeAttribute("data-pending-collapse"); }
    };
  }

  /* ---------- 首页版本日志按需加载(V2.2.37,第二轮性能) ----------
     背景:93 条 <details class="faq"> 共 70KB,占首页 HTML 42.8%,而它们在首屏之下
     很远,首屏根本用不到。改为:首页只留 #verHistLazy 占位,滚动到附近才 fetch 片段。
     为什么不用 IntersectionObserver 的 rootMargin 放大:宁可早一点触发,也不要出现
     「滚到了还是加载中」。用 rootMargin 400px 提前量即可。
     失败兜底:fetch 失败(离线/file://)时把占位换成 CHANGELOG.md 链接,不留死文案。 */
  function initLazyChangelog(){
    var box = document.getElementById("verHistLazy");
    if(!box || box.getAttribute("data-loaded") === "1") return;   /* 幂等 */
    var src = box.getAttribute("data-src");
    if(!src) return;
    var done = false;
    function fail(){
      if(done) return; done = true;
      box.setAttribute("data-loaded", "fail");
      box.innerHTML = '<div style="font-size:12.5px;color:#6b7280;padding:10px 0">'
        + '版本历史未能加载(离线或直接打开文件)。完整历史见 '
        + '<a href="CHANGELOG.md">CHANGELOG.md</a>。</div>';
    }
    function load(){
      if(done) return; done = true;
      fetch(src).then(function(r){
        if(!r.ok) throw new Error("http " + r.status);
        return r.text();
      }).then(function(html){
        box.innerHTML = html;
        box.setAttribute("data-loaded", "1");
        /* 兑现用户在加载前就点过的「收起/展开」意图 */
        try{ if(typeof window.__applyVerCollapse === "function") window.__applyVerCollapse(); }catch(e){}
      }).catch(fail);
    }
    if(!("IntersectionObserver" in window)){ load(); return; }
    var io = new IntersectionObserver(function(es){
      for(var i = 0; i < es.length; i++){
        if(es[i].isIntersecting){ io.disconnect(); load(); return; }
      }
    }, { rootMargin: "400px 0px" });
    io.observe(box);
  }

  /* ---------- 键盘可达性:role=button 元素的 Enter/Space 委托(V2.2.37) ----------
     背景:全站 22 处「div/span + onclick」原本键盘完全不可用(无法聚焦、无法触发)。
     已给它们补 role="button" tabindex="0",这里补最后一环——按键触发。
     为什么用委托而不是逐个内联 onkeydown:22 处内联会重复同一段代码,且动态生成的
     元素(3D 页零件树)拿不到绑定。委托在 document 上,一次覆盖全部静态与动态元素。
     细节:
       - 只处理 role="button" 且**不是原生可交互元素**(button/a/input/select/textarea
         已有原生键盘行为,再触发一次会双触发)
       - preventDefault:Space 默认会滚页,Enter 在某些场景会触发外层 form
       - 触发的是 click 事件,所以原有的 onclick 逻辑一字不用改 */
  function initRoleButtonKeys(){
    if(document.__slRoleBtnBound) return;                 /* 幂等 */
    document.__slRoleBtnBound = true;
    document.addEventListener("keydown", function(e){
      if(e.key !== "Enter" && e.key !== " " && e.code !== "Space") return;
      var t = e.target;
      if(!t || !t.getAttribute) return;
      if(t.getAttribute("role") !== "button") return;
      var tag = (t.tagName || "").toLowerCase();
      if(tag === "button" || tag === "a" || tag === "input" ||
         tag === "select" || tag === "textarea") return;  /* 原生已支持,不重复触发 */
      e.preventDefault();
      try{ t.click(); }catch(err){}
    }, true);
  }

  /* 折叠面板同步 aria-expanded:toggleMyBranch 是各页自己的内联函数,
     这里用捕获阶段监听 click,不管谁改的 class 都把 aria 状态对齐。 */
  function initAriaExpandedSync(){
    if(document.__slAriaSyncBound) return;
    document.__slAriaSyncBound = true;
    document.addEventListener("click", function(e){
      var t = e.target;
      while(t && t !== document.body){
        if(t.getAttribute && t.getAttribute("role") === "button" &&
           t.hasAttribute("aria-expanded")){
          /* 延迟一拍:等页面自己的 toggleMyBranch 改完 class 再读 */
          setTimeout(function(){
            try{
              var collapsed = t.classList.contains("my-collapsed") ||
                              (t.parentNode && t.parentNode.classList.contains("my-collapsed"));
              t.setAttribute("aria-expanded", collapsed ? "false" : "true");
            }catch(err){}
          }, 0);
          return;
        }
        t = t.parentNode;
      }
    }, true);
  }

  /* V2.1.14:初始化链逐项 try-catch 隔离——此前串行裸调用,任一上游抛错
     (第三方脚本污染/未来改动引入)会连带丢失 SW 注册/自动保存/自检挂件等全部下游 */
  /* 2026-12-09:initSkipLink 必须放链尾。injectChrome 也会
     insertBefore(crumb, body.firstChild) 插面包屑,若 skip-link 先插就被挤到第二位,
     Tab 首次焦点落在面包屑而非 skip-link(实测内页 firstChild=breadcrumb)。
     放最后执行才保证它是 DOM 里第一个可聚焦元素。 */
  var INIT_CHAIN = [
    initFavicon, applyTheme, injectChrome, buildToc, initBackTop, S.initQuiz,
    injectLearningGoals, injectPageStamp, initPrintBtn, initGlass, initAiFab, initNotes, initReader, initPB,
    initResume, initSW, initAutoSave, initTermTip, initComments,
    initKaTeX, injectJsonLd, initScrollProgress, initReveal, initMagnet, initEnModule,
    initAnchorLanding,
    initCodeBlocks,
    initRoleButtonKeys,
    initAriaExpandedSync,
    initVerToggleBtn,
    initLazyChangelog,
    initSkipLink
  ];
  function bootSite(){
    for(var i = 0; i < INIT_CHAIN.length; i++){
      try{ INIT_CHAIN[i](); }
      catch(err){ try{ console.warn("[site] 初始化项失败(已隔离,不影响其余功能):", (INIT_CHAIN[i].name || "anonymous"), err); }catch(e2){} }
    }
  }
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", bootSite);
  }else{
    bootSite();
  }
})();
