/*
 * X (Twitter) 时间线去广告 — Quantumult X script-response-body
 *
 * 来源整合（均为网上现成方案）:
 *  - gist kevinsun2017/x-adblock.js      Shadowrocket http-response 版
 *  - Greasy Fork #603911 "X Ads Cleaner" 判据最全
 *  - Greasy Fork #608615 "X Clean Feed"  uBO JSONPath 移植版
 *  - esunmo.com 数据层拦截实战（XHR responseText hook）
 *
 * 原理: 推广推文与正常推文走同一套 GraphQL 接口，域名拦截无效；
 *       在响应 JSON 交给客户端前按 promoted 特征摘除条目，不进 DOM，
 *       因此不闪屏、不留空白、不破坏虚拟滚动。
 *
 * 用法: 配到 rewrite_local 的 script-response-body，见 x_timeline_rewrite.conf
 * 注意: 需 QX 成功解密 HTTPS（X 有证书绑定），否则脚本拿不到时间线响应。
 */

var OP_RE = /(HomeTimeline|HomeLatestTimeline|ListLatestTweetsTimeline|SearchTimeline|UserTweets|TweetDetail|BookmarksTimeline|LikesTimeline)/;

// entryId 前缀: promoted-tweet- / ad-tweet- / sponsored-
var AD_ID_RE = /^(promoted|ad[-_]|sponsored)/i;
// 推广元数据字段名
var AD_META_RE = /^(promoted_metadata|promotedMetadata|ad_metadata|adMetadata|advertising_metadata)$/i;
// socialContext 文案标签（前缀匹配，避免误伤“XX 转推了”）
var AD_SOCIAL_RE = /^(已推广|推广|广告|Promoted|Sponsored|Anzeige|プロモーション|홍보)/i;
// clientEventInfo.component 前缀
var AD_COMP_RE = /^(promoted|ad[-_]|sponsored)/i;

var removed = 0;

function isPromotedId(id) {
  return typeof id === 'string' && AD_ID_RE.test(id);
}

// 递归查找推广标记；深度与节点数设上限，避免大 JSON 卡顿
function hasPromotedMarker(root) {
  var seen = 0;
  function walk(node, depth) {
    if (node === null || node === undefined) return false;
    if (depth > 8 || seen > 8000) return false;
    if (typeof node !== 'object') return false;
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) {
        seen++;
        if (walk(node[i], depth + 1)) return true;
      }
      return false;
    }
    if (node.__typename === 'PromotedTweet') return true;
    var sc = node.socialContext;
    if (sc && typeof sc === 'object' && AD_SOCIAL_RE.test(sc.text || '')) return true;
    var cei = node.clientEventInfo;
    if (cei && typeof cei === 'object' && AD_COMP_RE.test(cei.component || '')) return true;
    for (var k in node) {
      if (!Object.prototype.hasOwnProperty.call(node, k)) continue;
      seen++;
      if (/^promoted/i.test(k) || AD_META_RE.test(k)) return true;
      if (walk(node[k], depth + 1)) return true;
    }
    return false;
  }
  return walk(root, 0);
}

// 会话串 / 合集内的 items 同样过滤
function filterItems(items) {
  if (!Array.isArray(items)) return items;
  return items.filter(function (it) {
    if (!it || typeof it !== 'object') return false;
    var ic = it.item && it.item.itemContent ? it.item.itemContent : (it.itemContent || it);
    if (isPromotedId(it.entryId)) { removed++; return false; }
    if (hasPromotedMarker(ic)) { removed++; return false; }
    return true;
  });
}

function filterEntries(entries) {
  if (!Array.isArray(entries)) return entries;
  var out = [];
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    if (!e || typeof e !== 'object') continue;
    if (isPromotedId(e.entryId || e.entry_id)) { removed++; continue; }
    if (hasPromotedMarker(e)) { removed++; continue; }
    if (e.content && Array.isArray(e.content.items)) {
      e.content.items = filterItems(e.content.items);
    }
    out.push(e);
  }
  return out;
}

// 通用遍历:找到所有 entries 数组并过滤，不硬编码完整路径
function walk(node, depth) {
  if (node === null || node === undefined) return;
  if (depth > 12 || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (var i = 0; i < node.length; i++) walk(node[i], depth + 1);
    return;
  }
  for (var k in node) {
    if (!Object.prototype.hasOwnProperty.call(node, k)) continue;
    if (k === 'entries' && Array.isArray(node[k])) {
      node[k] = filterEntries(node[k]);
    } else {
      walk(node[k], depth + 1);
    }
  }
}

(function main() {
  var url = ($request && $request.url) || '';
  var body = ($response && $response.body) || '';
  // 非时间线接口直接放行
  if (!OP_RE.test(url)) return $done({});
  // 子串预检:没有广告标记的响应不做 JSON.parse，避免掉帧
  if (!/promoted|promotion|ad_metadata|adMetadata|advertising_metadata|sponsored|已推广|广告|PromotedTweet/i.test(body)) {
    return $done({});
  }
  var obj;
  try { obj = JSON.parse(body); } catch (e) { return $done({}); }
  var before = removed;
  try { walk(obj, 0); } catch (e) {}
  // 一条都没删就原样放行，不重新序列化（保住 cursor / 正常推文字段）
  if (removed === before) return $done({});
  // console.log('[X去广告] 已过滤推广条目: ' + (removed - before));
  $done({ body: JSON.stringify(obj) });
})();
