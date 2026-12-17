/* ============================================================
   人形机器人学习站 · 全站 Service Worker(离线缓存)
   - 版本: V2.2.38 · 2026-12-17
   - 首装只取首页、样式、搜索和复习。页面就绪后再请求后台预存其他工具。
   - 3D 整机与模型由独立 SW 管理。普通页面访问的电机实验与引擎也按需缓存。
   - 根缓存归 hrl-site- 所有，不能清空 robot-3d- 缓存。
   ============================================================ */
var CACHE = "hrl-site-v2.2.38";
/* 首装只预存首页、搜索与复习。其他工具在激活后分批补齐。 */
var PRECACHE = [
  "./index.html",
  "./404.html",
  "./_assets/site.css",
  "./_assets/glass.css",
  "./_assets/site.js",
  "./_assets/site-sections.js",
  "./_assets/quiz-bank.js",
  "./_assets/srs.js",
  "./_assets/search-index.js"
];

var LAZY_PRECACHE = [
  "./_assets/robo-q.webp",
  "./_assets/notes.js",
  "./_assets/reader.js",
  "./_assets/pb.js",
  "./_assets/page-meta.js",
  "./_assets/path-data.js",
  "./_assets/en-terms.js",
  "./_assets/quest-data.js",
  "./_assets/ai-assistant.js",
  "./_assets/mistakes.js",
  "./_assets/en-interview-data.js",
  "./_assets/en-dict.js",
  "./_assets/en-notes.js",
  "./_assets/en-audio-map.js",
  "./06_学习工具/19_学习笔记.html",
  "./06_学习工具/20_笔记排版器.html",
  "./06_学习工具/11_保研复试面试题库.html",
  "./06_学习工具/16_保研英语面试.html",
  "./06_学习工具/12_闯关学习.html",
  "./06_学习工具/13_AI答疑助手.html",
  "./06_学习工具/14_个人作品台.html",
  "./06_学习工具/17_AI_Agent介绍.html",
  "./06_学习工具/18_学习路径规划.html",
  "./06_学习工具/21_串口调试助手.html",
  "./_assets/ib-data-a.js",
  "./_assets/ib-data-b.js",
  "./_assets/ib-data-c.js",
  "./_assets/ib-data-d.js",
  "./06_学习工具/_串口调试助手/index.html",
  "./06_学习工具/_串口调试助手/app.css",
  "./06_学习工具/_串口调试助手/js/util.js",
  "./06_学习工具/_串口调试助手/js/core.js",
  "./06_学习工具/_串口调试助手/js/codec.js",
  "./06_学习工具/_串口调试助手/js/protocol.js",
  "./06_学习工具/_串口调试助手/js/expr.js",
  "./06_学习工具/_串口调试助手/js/parser.js",
  "./06_学习工具/_串口调试助手/js/fft.js",
  "./06_学习工具/_串口调试助手/js/datastore.js",
  "./06_学习工具/_串口调试助手/js/transport.js",
  "./06_学习工具/_串口调试助手/js/plugins.js",
  "./06_学习工具/_串口调试助手/js/views.js",
  "./06_学习工具/_串口调试助手/js/timeline.js",
  "./06_学习工具/_串口调试助手/js/exporters.js",
  "./06_学习工具/_串口调试助手/js/aichan.js",
  "./06_学习工具/_串口调试助手/js/ui.js",
  "./06_学习工具/_串口调试助手/js/app.js"
];

self.addEventListener("install", function(e){
  e.waitUntil(
    /* 容错预缓存:逐项 cache:"reload" 强制网络获取(防上一版本旧资源固化);
       单项失败仅跳过并告警,不让 install 整体 reject——否则部署期一个 404
       就会把所有用户锁死在旧版本缓存里,页面"新旧混杂、时好时坏" */
    caches.open(CACHE).then(function(c){
      return Promise.all(PRECACHE.map(function(u){
        return fetch(u, { cache:"no-cache" }).then(function(r){
          if(!r.ok){ console.warn("[SW] 预缓存跳过(非200):", u, r.status); return; }
          return c.put(u, r);
        }).catch(function(err){ console.warn("[SW] 预缓存失败(网络):", u, err); });
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function(e){
  e.waitUntil(
    /* V2.1.28(A-57): 只清理本站 hrl-site- 域的旧版本缓存。此前删所有非当前 CACHE 名的
       缓存,会把 3D 专用 SW 的 robot-3d-models-v1(模型缓存,models 目录实测约 85MB)与 robot-3d-vXX-* 代码
       缓存一并清空——每次站点发版后 3D 页被迫全量重下,弱网下引擎 25s 超时/模型挂起,
       即"人形机器人又显示不出来"。缓存所有权约定:根 SW 只管 hrl-site-*,3D SW 只管 robot-3d-* */
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){ return k.indexOf("hrl-site-") === 0 && k !== CACHE; }).map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

/* activate 的 waitUntil 会阻塞后续 fetch。由已就绪的页面发消息触发串行补装。
   各次打开均可续传缺项，多个标签共享同一任务。 */
var warming = null;
self.addEventListener("message", function(e){
  if(e.data !== "warm-offline") return;
  if(!warming){
    warming = caches.open(CACHE).then(function(c){
      return LAZY_PRECACHE.reduce(function(chain,u){
        return chain.then(function(){
          return c.match(u).then(function(hit){
            if(hit) return;
            return fetch(u,{cache:"no-cache",priority:"low"}).then(function(r){
              if(r.ok) return c.put(u,r);
            });
          }).catch(function(){});
        });
      },Promise.resolve());
    }).then(function(){ warming = null; },function(){ warming = null; });
  }
  e.waitUntil(warming);
});

self.addEventListener("fetch", function(e){
  if(e.request.method !== "GET") return;
  var url;
  try{ url = new URL(e.request.url); }catch(err){ return; }
  /* V2.1.32(A-28): KaTeX CDN 特例——四源版本钉死(KV 固定),cache-first 入本 CACHE,
     首次联网后公式离线可渲染。仅匹配路径含 katex 的四家 CDN,不放大到整站 CDN;
     字体文件位于 katex 路径下同样命中 */
  var KATEX_HOSTS = "registry.npmmirror.com|cdn.jsdelivr.net|unpkg.com|cdnjs.cloudflare.com";
  if(KATEX_HOSTS.indexOf(url.hostname) >= 0 && url.pathname.toLowerCase().indexOf("katex") >= 0){
    e.respondWith(
      caches.match(e.request).then(function(hit){
        if(hit) return hit;
        return fetch(e.request).then(function(res){
          if(res && (res.ok || res.type === "opaque")){
            var cpk = res.clone();
            caches.open(CACHE).then(function(c){ c.put(e.request, cpk); });
          }
          return res;
        }).catch(function(){ return hit; });
      })
    );
    return;
  }
  if(url.origin !== location.origin) return;          /* 跨域不缓存 */
  if(url.pathname.indexOf("/00_3D") >= 0 &&
     !url.pathname.endsWith("/three.module.min.js") &&
     !url.pathname.endsWith(encodeURIComponent("关节执行器内部原理3D实验室.html"))) return;     /* 3D 目录交给 3D 专用 sw */

  if(url.pathname.indexOf("/_assets/") >= 0){
    /* 静态资源: stale-while-revalidate(V2.1.4)——
       先回缓存(秒开,离线可用),同时后台拉最新更新缓存;
       在线时最多晚一次访问看到新资源,改代码无需再 bump CACHE
       V2.1.8: 后台更新加 cache:"reload" 绕过 HTTP 缓存——此前不在 PRECACHE
       清单的文件(如 site-selftest.js/ai-fab-chat.js/glass.css)的后台 revalidate
       会被 HTTP 缓存(max-age 3600)污染,部署后 1 小时内拿不到新版。
       V2.1.28: _assets/en-audio/ 例外——MP3 按内容 md5 寻址、永不改版,命中直接回、
       不做后台 revalidate(此前每播一段就悄悄回源一次,664 段音频在弱网下互相抢带宽,
       也会拖慢尚未缓存的新文件首播);未命中才走网络并顺手落缓存 */
    var isAudio = url.pathname.indexOf("/_assets/en-audio/") >= 0;
    e.respondWith(
      caches.match(e.request).then(function(hit){
        if(isAudio){
          if(hit) return hit;
          return fetch(e.request).then(function(res){
            if(res && res.ok){
              var cp0 = res.clone();
              caches.open(CACHE).then(function(c){ c.put(e.request, cp0); });
            }
            return res;
          });
        }
        var fetchP = fetch(e.request, { cache:"reload" }).then(function(res){
          if(res && res.ok){
            var cp = res.clone();
            caches.open(CACHE).then(function(c){ c.put(e.request, cp); });
          }
          return res;
        }).catch(function(){ return hit; });
        return hit || fetchP;
      })
    );
    return;
  }
  /* 根地址与 index.html 共用首页缓存，首次从域名根路径进入也能离线重开。 */
  var pageKey = url.href === self.registration.scope ? new URL("index.html", self.registration.scope).href : e.request;
  var refresh = fetch(e.request, { cache:"no-cache" }).catch(function(){return null;});
  e.waitUntil(refresh.then(function(res){
    if(res && res.ok){
      var cp = res.clone();
      return caches.open(CACHE).then(function(c){return c.put(pageKey,cp);}).catch(function(){});
    }
  }));
  e.respondWith(caches.match(pageKey).then(function(hit){
    return hit || refresh.then(function(res){return res || Response.error();});
  }));
});
