// Quantumult X script-response-body
// 作用于 googleads.g.doubleclick(-cn).net/getconfig/pubsetting
// 抓包解码后的原始响应（44249）:
// {"status":1,"app_id":"ca-app-pub-9820889911543502~4092151694",
//  "initializer_settings":{"config":{}},"exp_param":{"loeid":[44766145]},
//  "publisher_permissions":[{"platform":"AD_MANAGER","eoid_enabled":true,
//  "same_app_key_opt_out":false,"same_app_key_p13n_disabled":false}],
//  "odf_settings":[{"platform":"ADMOB","odf_restricted":false},
//  {"platform":"AD_MANAGER","odf_restricted":true}]}

let body = $response.body;
try {
  let obj = JSON.parse(body);

  // 关闭个性化/定向广告开关
  if (Array.isArray(obj.publisher_permissions)) {
    obj.publisher_permissions.forEach(function (p) {
      p.eoid_enabled = false;
      p.same_app_key_p13n_disabled = true;
      p.same_app_key_opt_out = true;
    });
  }
  // 强制 odf（限制个性化广告）
  if (Array.isArray(obj.odf_settings)) {
    obj.odf_settings.forEach(function (o) { o.odf_restricted = true; });
  }

  $done({ body: JSON.stringify(obj) });
} catch (e) {
  $done({});
}
