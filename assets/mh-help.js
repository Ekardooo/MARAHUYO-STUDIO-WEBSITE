/* Help page search. Reads English, Tagalog and Taglish questions, texting shortcuts included, and points to the answer.
   Made by build-help-page.cjs from the same list the chat replies use. Nothing typed here is sent anywhere. */
(function () {
  'use strict';
  var KEYS = {"pay":[["\\b(gcash|maya|paymaya|qr ?ph|visa|mastercard|credit card|debit|bank|gotyme|paypal|paymongo)\\b",10],["(how|paano|pano|saan).*(pay|bayad|magbayad)",9],["\\b(payment|bayad|magbayad)\\b",5]],"cancel":[["\\b(cancel|kansela|ikansela|icancel|refund|return|isauli|ibalik)\\b",9]],"track":[["\\b(track|tracking|nasaan|asan|status|update)\\b",8],["(where|nasan|saan|san) (is|na|ang|yung).*(order|parcel|lamp)",12]],"order":[["how (do|can|to) (i |we )?(place an? )?(order|buy|avail)",9],["(paano|pano) (po )?(ba )?(ako )?(umorder|mag ?order|bumili|mag ?avail|order)",9],["\\b(gusto|want|like) (ko |kong |to |po )*(umorder|mag ?order|order|buy|bumili)",8],["\\b(pa ?order|order (po )?ako|i ll order|mag ?order|umorder|oorder|avail ko)\\b",6],["\\border\\b",2],["^silahis$|^gunita$|^pahina$",8]],"price":[["how much",9],["\\bmagkano\\b",9],["\\b(price|prices|presyo|pricelist|rates?|cost)\\b",7],["\\bhm\\b",9]],"editions":[["\\b(difference|pinagkaiba|pagkakaiba|kaibahan|compare)\\b",6],["\\b(diwa|tala|hiraya)\\b",3],["\\beditions?\\b",5],["(which|alin|ano) .*(better|maganda|recommend)",4],["ano (po )?(ang )?(kasama|laman|inclusions?)",7],["\\binclusions?\\b|what s inside|what is included|what s included",7]],"giftsend":[["(send|ship|ipadala|deliver|diretso|direct).*(sa kanya|to (her|him|them|my)|recipient|girlfriend|boyfriend|gf|bf|asawa|wife|husband|nanay|mama|mom|kaibigan|friend)",8],["\\b(surprise|gift wrap|gift note|personal note|dedication card|naka ?wrap)\\b",7]],"cod":[["\\b(cod|cash on delivery|bayad pagdating|pay (up)?on delivery|kaliwaan)\\b",12]],"installment":[["\\b(down ?payment|dp|installment|hulugan|hulog|half|kalahati|partial|deposit|gives|reserve)\\b",9]],"photo":[["\\b(group (photo|pic|picture)|ilan(g)? tao|\\d+ (tao|people|persons?|faces))\\b",7],["(what|which|anong?|alin|klase).*\\b(photo|picture|pic|pics|litrato|larawan|image)s?\\b",7],["\\b(photo|picture|pic|litrato|larawan)s?\\b.*(send|isend|pwede|ok|need|kailangan|dapat)",6],["(send|isend|upload).*(photo|picture|pic|litrato)",6],["how many (photos|people|faces)|ilang (tao|litrato|picture|mukha)",6]],"oldphoto":[["\\b(blurry|blur|blurred|malabo(?:ng)?|luma|lumang|old|punit|black and white|low quality|pixelated)\\b",6],["\\b(malabo(?:ng)?|luma|lumang|old|blurry|blurred|punit|sira)\\b.*\\b(photo|picture|pic|litrato|larawan)s?\\b",8],["\\b(photo|picture|pic|litrato|larawan)\\b.*\\b(blurry|blur|malabo|luma|old|punit|sira|faded)\\b",8]],"proof":[["\\b(proof|draft|preview|mockup|sample design|layout)\\b",8],["(see|makita|makikita|show|ipakita|pakita).*(drawing|design|first|muna|bago)",9],["\\b(revision|revise|baguhin ang drawing)\\b",7]],"privacy":[["\\b(privacy|private|safe|secure|confidential)\\b.*(photo|picture|video|litrato|info)?",5],["(photo|picture|video|litrato).*(safe|private|post|ipo ?post|share)",8],["(ipo ?post|post) (nyo|mo|ba)",7]],"silahis":[["\\b(what|ano) (is|po|ang|yung|ba|s)*.*\\b(silahis|lamp|lampara)\\b",6],["(tell me|more|info|details|detalye).*\\b(silahis|lamp)\\b",7],["how does the lamp",7],["\\b(silahis|lamp|lampara)\\b",1]],"engrave":[["\\b(engrave|engraving|ukit|iukit|isulat|ilagay|lagyan|text|quote|dedication|message on|names?)\\b",4],["\\b(pwede|can)\\b.*(pangalan|names?|date|quote|message|lyrics)",7],["\\bspotify\\b",9],["\\bcustom(ized?)? (text|name|message)\\b",6]],"baybayin":[["\\b(baybayin|alibata)\\b",10]],"base":[["(magkano|how much|add|dagdag).*\\bbamboo\\b",12],["\\b(bamboo|kawayan|hardwood|wooden base|wood base|base|kahoy|shapes?|hugis)\\b",6]],"light":[["\\b(light|ilaw) (colou?rs?|kulay)",9],["(kulay|colou?rs?).*(ilaw|light|lamp)",9],["\\b(warm|white|amber|blue|rgb)\\b.*(light|ilaw)?",4],["(ano|what).*\\b(kulay|colou?rs?)\\b",5]],"size":[["\\b(size|sizes|sukat|dimensions?|gaano kalaki|how big|how tall|laki|cm|inches)\\b",7]],"power":[["\\b(usb|battery|batteries|charger|adapter|saksak|sinasaksak|plug|rechargeable|kuryente|powered|wire|charge)\\b",8]],"care":[["\\b(clean|cleaning|linis|linisin|care|punas|alaga)\\b",7]],"gunita":[["\\b(what|ano) (is|po|ang|yung|ba|s)*.*\\bgunita\\b",7],["(how|paano|pano).*(scan|video|webar|gunita)",8],["\\b(webar|living photo|qr)\\b",5],["(app|download).*(need|kailangan)|(need|kailangan).*\\b(app|download)\\b|\\bmay app\\b",8],["\\bgunita\\b",1],["(works?|gumagana|pwede) .*(iphone|android)|\\b(iphone|android)\\b",7]],"video":[["\\b(video|clip)s?\\b.*(long|haba|gaano|length|size|mb|seconds|limit|minutes)",9],["(gaano|how).*(video|clip)",6],["\\bvideo\\b.*(isend|send|upload|drive)",7]],"pahina":[["\\b(what|ano) (is|po|ang|yung|ba|s)*.*\\b(pahina|booklet)\\b",7],["(tell me|more|info|details).*\\b(pahina|booklet)\\b",7],["\\b(pahina|booklet|album)\\b",2]],"time":[["how (long|many days)|how fast|lead time|turnaround|processing time",9],["(gaano|gano) (po )?(ba )?(ka ?tagal|katagal)|ilang (araw|days|weeks)",9],["\\b(eta|kailan|kelan|when)\\b.*(dating|darating|matapos|arrive|ready|makukuha|receive|marereceive|deliver)",7],["\\b(matagal|katagal)\\b",6]],"shipping":[["\\b(shipping|sf|ship|shipped|deliver|delivery|courier|padala|nagpapadala|lbc|j ?t|jnt)\\b",6],["(shipping|delivery) (fee|free|cost)|free shipping|\\bsf\\b",11],["(nationwide|province|probinsya|cebu|davao|manila|mindanao|visayas|luzon|bicol|iloilo|baguio|laguna|cavite|bulacan|palawan)",5]],"abroad":[["\\b(abroad|international|overseas|ofw|usa|canada|dubai|saudi|singapore|japan|hong ?kong|australia|uk|qatar|ibang bansa|outside (the )?(ph|philippines))\\b",10]],"location":[["\\b(location|loc|located|address nyo|shop nyo|store nyo|physical store|branch|walk ?in|pick ?up|pickup|meet ?up|taga ?saan)\\b",9],["(where|saan|san) (are you|po kayo|kayo|po ang (shop|store)|ang (shop|store)|located|banda)",9]],"damaged":[["\\b(broken|basag|nabasag|sira|nasira|damaged|cracked|crack|defective|may gasgas|gasgas|not working|ayaw umilaw|hindi umiilaw|di umiilaw|doesn t (work|light)|kulang|missing)\\b",10],["(wrong|mali|maling) (item|spelling|pangalan|name|photo|order).*(dumating|received|natanggap|arrived)|(dumating|received|natanggap|arrived).*(wrong|mali|sira|basag|broken)",13]]};
  var FIX = [
    [/\b(mag kano|mgkano|magkanu|mgkanu|mgkno|magkno|mkano|magkanoo?|pila|hm po|h m)\b/g, 'magkano'],
    [/\bmagka ?no\b/g, 'magkano'], [/\bhow ?mu?ch\b|\bhw much\b|\bhowmuch\b/g, 'how much'],
    [/\b(pano|panu|paanu|pnu|pno)\b/g, 'paano'], [/\b(san|saan|asan)\b/g, 'saan'],
    [/\b(kelan|kailan|kaylan|kylan)\b/g, 'kailan'], [/\b(pwd|pede|puede|pwde|pde|puwede)\b/g, 'pwede'],
    [/\b(niyo|ninyo|nio)\b/g, 'nyo'], [/\b(poh|pu|puh)\b/g, 'po'], [/\b(ung|yng|iyong)\b/g, 'yung'],
    [/\b(pic|pics|pix|picture|pictures|photos|litrato|larawan|image|images)\b/g, function (m) { return m; }],
    [/\bgano\b/g, 'gaano'], [/\bdi po\b/g, 'hindi'], [/\border(s|ed)\b/g, 'order'], [/\b(u|ur)\b/g, 'you'],
    [/\bthankyou\b|\bthnx\b|\btnx\b|\bthx\b|\bslmat\b|\bslamat\b/g, 'thank you'], [/\bg ?cash\b/g, 'gcash'],
    [/\b(lampshade|lamps|light lamp|night light|nightlight)\b/g, 'lamp'], [/\bmagnets?\b/g, 'gunita'],
    [/\b(photo ?book|photobook|book)\b/g, 'booklet']
  ];
  function clean(s) {
    s = String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    s = s.replace(/[’'`]/g, ' ').replace(/[^a-z0-9₱ ]+/g, ' ').replace(/([a-z])\1{2,}/g, '$1').replace(/\s+/g, ' ').trim();
    FIX.forEach(function (f) { s = s.replace(f[0], f[1]); });
    return s.replace(/\s+/g, ' ').trim();
  }
  var box = document.querySelector('[data-help-ask]');
  if (!box) return;
  var input = box.querySelector('input'), said = box.querySelector('[data-help-said]'), found = box.querySelector('[data-help-found]'), timer;
  box.hidden = false;
  function look() {
    var s = clean(input.value), hits = [];
    found.textContent = '';
    if (s.length < 2) { said.textContent = ''; return; }
    Object.keys(KEYS).forEach(function (id) {
      var score = 0, d = document.getElementById('help-' + id);
      if (!d) return;
      KEYS[id].forEach(function (k) { if (new RegExp(k[0]).test(s)) score += k[1]; });
      if (!score && s.length > 3 && clean(d.textContent).indexOf(s) > -1) score = 5;
      if (score > 4) hits.push([score, d]);
    });
    hits.sort(function (a, b) { return b[0] - a[0]; });
    said.textContent = hits.length ? 'This may answer it:' : 'We don’t have that answer here yet. Please message us below.';
    hits.slice(0, 3).forEach(function (h) {
      var a = document.createElement('a');
      a.href = '#' + h[1].id;
      a.textContent = h[1].querySelector('summary').textContent;
      a.addEventListener('click', function () { h[1].open = true; });
      found.appendChild(a);
    });
  }
  input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(look, 200); });
  var first = /^#help-[\w-]+$/.test(location.hash) && document.querySelector(location.hash);
  if (first) first.open = true;
})();
