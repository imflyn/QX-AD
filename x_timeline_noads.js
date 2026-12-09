/*
 * X (Twitter) 时间线去广告 — Quantumult X script-response-body（诊断增强版）
 *
 * 调试开关：DEBUG 为 true 时，命中时间线接口会弹通知，显示命中/解析/删除情况。
 * 确认生效后把 DEBUG 改成 false 即可（改完需更新订阅资源或重新拉取脚本）。
 *
 * 判据来源：gist x-adblock.js / Greasy Fork #603911 #608615 / esunmo.com
 */

var DEBUG = true;

var OP_RE = /(HomeTimeline|HomeLatestTimeline|ListLatestTweetsTimeline|SearchTimeline|UserTweets|TweetDetail|BookmarksTimeline|LikesTimeline)/;
var AD_ID_RE = /^(promoted|ad[-_]|sponsored)/i;
var AD_META_RE = /^(promoted_metadata|promotedMetadata|ad_metadata|adMetadata|advertising_metadata)$/i;
var AD_SOCIAL_RE = /^(已推广|推广|广告|Promoted|Sponsored|Anzeige|プロモーション|홍보)/i;
var AD_COMP_RE = /^(promoted|ad[-_]|sponsored)/i;
var removed = 0;

function notify(title, msg) {
  if (DEBUG && typeof $notify === 'function') {
    try { $notify(title, '', String(msg).slice(0, 140)); } catch (e) {}
  }
}

function isPromotedId(id) {
  return typeof id === 'string' && AD_ID_RE.test(id);
}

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

  // 只处理 GraphQL 时间线接口
  if (!OP_RE.test(url)) return $done({});

  notify('X去广告·命中接口', url.slice(0, 130));
  notify('body 长度/开头', 'len=' + body.length + ' | ' + body.slice(0, 60));

  // 子串预检：没有广告标记就不解析，避免掉帧
  if (!/promoted|promotion|ad_metadata|adMetadata|advertising_metadata|sponsored|已推广|广告|PromotedTweet/i.test(body)) {
    notify('X去广告·未检出标记', '响应里没有 promoted 等关键词');
    return $done({});
  }

  var obj;
  try {
    obj = JSON.parse(body);
  } catch (e) {
    notify('X去广告·JSON解析失败', String(e) + ' | 可能响应被压缩');
    return $done({});
  }

  var before = removed;
  try { walk(obj, 0); } catch (e) {}
  var delta = removed - before;

  if (delta === 0) {
    notify('X去广告·未删条目', '有标记但没匹配到条目结构');
    return $done({});
  }
  notify('X去广告·已过滤', '删除 ' + delta + ' 条推广');
  $done({ body: JSON.stringify(obj) });
})();
