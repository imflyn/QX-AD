/**
 * 虎扑 App QX 重写脚本 (com.hupu.games / v8.2.70)
 * 基于抓包 api.5th.zone / games.mobileapi.hupu.com 实际响应结构编写
 *
 * 功能：
 *  1. 首页顶部导航：只保留「赛事/NBA」，去掉「热榜」「推荐」
 *  2. 底部导航：去掉「专区」「深聊」（保留 首页 / 发帖 / 我的）
 *  3. 我的页：只显示昵称，移除等级、资产、VIP、消息、订阅、浏览、游戏等所有卡片
 *
 * 用法：在 QX 配置文件 [rewrite_local] 中引用本脚本（见 hupu.conf）
 */

var body = $response.body;
var url = $request.url;

try {

  // ------------------------------------------------------------------
  // 1) 初始化接口 —— 首页顶部 tab（热榜 / 推荐 / 赛事）
  //    GET .../bplapi/device/v1/init
  //    字段：result.clientLevelOneNavV2[]
  //    每个 tab: { name, en, schema, ... }  en = hotRank | recommend | match
  // ------------------------------------------------------------------
  if (url.indexOf('/bplapi/device/v1/init') !== -1) {
    var obj = JSON.parse(body);
    var r = obj.result || {};

    // 首页顶部 tab 只保留「赛事」
    if (Array.isArray(r.clientLevelOneNavV2)) {
      r.clientLevelOneNavV2 = r.clientLevelOneNavV2.filter(function (t) {
        return (t.en || t.name) === 'match' || (t.name === '赛事' || t.name === 'NBA');
      });
    }

    body = JSON.stringify(obj);

  // ------------------------------------------------------------------
  // 2) 底部导航栏
  //    GET .../bplapi/device/v1/nav/getBottomNav
  //    字段：result.normals.navItems[]  每个: { code, name, ... }
  //    code: home(首页) / bbs(专区) / post(发帖) / deeptalk(深聊) / more(我的)
  // ------------------------------------------------------------------
  } else if (url.indexOf('/bplapi/device/v1/nav/getBottomNav') !== -1) {
    var obj = JSON.parse(body);
    var r = obj.result || {};

    // 去掉专区(bbs)与深聊(deeptalk)
    ['normals', 'teens'].forEach(function (k) {
      if (r[k] && Array.isArray(r[k].navItems)) {
        r[k].navItems = r[k].navItems.filter(function (item) {
          var c = item.code;
          return c !== 'bbs' && c !== 'deeptalk';
        });
      }
    });

    body = JSON.stringify(obj);

  // ------------------------------------------------------------------
  // 3) 我的页 —— 用户信息接口
  //    GET .../bplapi/user/v1/more
  //    只保留昵称，其余字段全部置空 / 隐藏
  // ------------------------------------------------------------------
  } else if (/\/bplapi\/user\/v1\/more/.test(url)) {
    var obj = JSON.parse(body);
    var r = obj.result || {};
    var nickname = r.nickname || '';

    // 只保留昵称与最基本的登录态，其他全部隐藏
    var minimal = {
      nickname: nickname,
      isLogin: r.isLogin || 0,
      euid: r.euid || '',
      balance: 0,
      hupuDollorBalance: 0,
      hdollarBalance: 0,
      noBalance: 0,
      hideBalance: true,
      hideHupuDollorBalance: true,
      hideHDollarBalance: true,
      ornament: null,
      userLevel: null,
      regTimeStr: '',
      fameInfo: null,
      inviteInfo: null,
      vipInfo: { hasVip: false, textInfo: '', schema: '', iconText: '', vipCode: null },
      redVipInfo: { hasVip: false, textInfo: '', schema: '', iconText: '' },
      nftInfo: null,
      bbsMsgCount: 0,
      bbsMsgCountStr: '',
      followCount: 0,
      beFollowCount: 0,
      replyCount: 0,
      replyCountStr: '',
      recommendCount: 0,
      scoreCount: 0,
      scoreCountStr: '',
      scoreRatingCount: 0,
      userSelfScoreCount: 0,
      scoreCommentCount: 0,
      userCertInfo: {},
      headBackgroundPicUrl: '',
      is_pubg: null,
      ad_page_id: r.ad_page_id || 'user.more'
    };
    // 头像置空（可选：注释下面这行以保留头像）
    minimal.header = '';

    obj.result = minimal;
    body = JSON.stringify(obj);

  // ------------------------------------------------------------------
  // 4) 我的页 —— 乐高卡片布局（消息/关注/浏览/点亮/收藏/最近玩过/我的应用）
  //    GET .../bbsallapi/lego/data?bizScene=mine_tab
  //    字段：data.cards[] —— 清空即可
  // ------------------------------------------------------------------
  } else if (url.indexOf('/bbsallapi/lego/data') !== -1 &&
             url.indexOf('mine_tab') !== -1) {
    var obj = JSON.parse(body);
    if (obj.data) {
      obj.data.cards = [];
    }
    body = JSON.stringify(obj);

  // ------------------------------------------------------------------
  // 5) 我的页 —— 播客订阅 / 评分插眼
  //    GET .../bplcommentapi/.../score/v2/detail
  //    字段：data.subscribeModuleList[] —— 清空即可
  // ------------------------------------------------------------------
  } else if (url.indexOf('/bplcommentapi/') !== -1 &&
             url.indexOf('/score/v2/detail') !== -1) {
    var obj = JSON.parse(body);
    if (obj.data) {
      obj.data.subscribeModuleList = [];
    }
    body = JSON.stringify(obj);

  // ------------------------------------------------------------------
  // 6) 我的页 —— 最近爱玩 / 游戏中心
  //    GET ...fairy.mobileapi.hupu.com/gallery/getmod2
  //    字段：data.game_mod / data.mang_mod —— 清空
  // ------------------------------------------------------------------
  } else if (url.indexOf('/gallery/getmod2') !== -1) {
    var obj = JSON.parse(body);
    if (obj.data) {
      if (obj.data.game_mod) {
        obj.data.game_mod.game_list = [];
      }
      if (obj.data.mang_mod) {
        obj.data.mang_mod.expert_list = [];
      }
    }
    body = JSON.stringify(obj);
  }

} catch (e) {
  // 解析失败时原样返回，避免 App 崩溃
}

$done({ body: body });
