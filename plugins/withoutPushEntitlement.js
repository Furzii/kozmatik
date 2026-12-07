// Yalnızca yerel (telefonda zamanlanan) bildirimler kullanılıyor; uzaktan bildirim (push)
// yetkisi henüz Apple hesabında tanımlı değil. Bu eklenti iOS yetki dosyasından
// "aps-environment" anahtarını çıkarır ki imzalama, push yetkisi istemesin.
// Push bildirimleri eklendiğinde bu eklenti app.json'dan kaldırılacak.
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = function withoutPushEntitlement(config) {
  return withEntitlementsPlist(config, (c) => {
    delete c.modResults['aps-environment'];
    return c;
  });
};
