/* Texts that stand only in the manual: the words on the screen, and what each chapter is about. [English word on the screen, English meaning, Hindi meaning] */
export const WORDS = [
  ['TBD', 'The value is not known yet. It is never counted as 0. HF-010 and HF-079 are examples in the Store.', 'मान अभी पता नहीं है। इसे कभी 0 नहीं गिना जाता। Store में HF-010 और HF-079 इसके उदाहरण हैं।'],
  ['Online / Offline', 'The device has a connection, or it has none. Work goes on in both cases.', 'डिवाइस जुड़ा है, या नहीं जुड़ा है। काम दोनों हालत में चलता है।'],
  ['Waiting to send', 'The entry is safe on this device and goes out when the internet is back.', 'प्रविष्टि इस डिवाइस पर सुरक्षित है और इंटरनेट लौटने पर चली जाएगी।'],
  ['Is being sent', 'The connection is slow. The entry is safe on this device, and you can go on working.', 'संपर्क धीमा है। प्रविष्टि इस डिवाइस पर सुरक्षित है, आप काम जारी रख सकते हैं।'],
  ['Not accepted', 'The server refused the entry. The reason stands beside it. Enter it again correctly.', 'सर्वर ने प्रविष्टि नहीं मानी। कारण साथ में लिखा है। उसे ठीक करके दोबारा भरें।'],
  ['Challan', 'The paper that goes with material. Returnable: it must come back. Non-Returnable: it stays outside.', 'सामान के साथ जाने वाला कागज़। Returnable: सामान वापस आना है। Non-Returnable: सामान वापस नहीं आएगा।'],
  ['Partially Returned', 'A part of the material is back. The pending quantity is shown.', 'सामान का एक हिस्सा वापस आया है। बाकी मात्रा दिखती है।'],
  ['Inward / Outward', 'Material that comes in at the gate, or goes out.', 'गेट से अंदर आने वाला या बाहर जाने वाला सामान।'],
  ['Tool pass', 'A Store item that goes to an outside party. The Gate sends it out on a returnable challan.', 'Store का सामान जो बाहर की पार्टी के पास जाता है। गेट उसे Returnable चालान पर भेजता है।'],
  ['Overdue', 'The return date has passed.', 'वापसी की तारीख निकल चुकी है।'],
  ['Soon / Blocked', 'A paper ends within 30 days, or it has ended. With an ended certificate a tool cannot be issued.', 'कागज़ 30 दिन में खत्म होगा, या खत्म हो चुका है। खत्म हो चुके प्रमाणपत्र वाला औज़ार जारी नहीं हो सकता।'],
  ['Muster', 'The attendance list: P present, A absent, HD half day, WO weekly off, PH paid holiday, L leave.', 'हाज़िरी की सूची: P उपस्थित, A अनुपस्थित, HD आधा दिन, WO साप्ताहिक अवकाश, PH सवेतन छुट्टी, L छुट्टी।'],
  ['Man-day', 'One day of work of one contract worker. A half day counts 0.5.', 'एक ठेका कर्मचारी का एक दिन का काम। आधा दिन 0.5 गिना जाता है।'],
  ['Held', 'This worker is not paid with this month. The reason stands below the word.', 'इस महीने के साथ इस कर्मचारी का भुगतान नहीं होगा। कारण उसी शब्द के नीचे लिखा है।'],
  ['Hold Exit', 'The worker still has tools of the Store. They must come back before the worker leaves.', 'कर्मचारी के पास अभी Store के औज़ार हैं। उसके जाने से पहले वे लौटने चाहिए।'],
  ['Submitted / Checked', 'The payroll month or the contractor bill waits for Admin.', 'वेतन का महीना या ठेकेदार का बिल Admin के पास रुका है।'],
  ['Retention', 'The part of a contractor bill that is kept back.', 'ठेकेदार के बिल का वह हिस्सा जो रोक कर रखा जाता है।'],
  ['Vault', 'The private folder of a department in Google Drive for photos and papers.', 'फ़ोटो और कागज़ों के लिए Google Drive में विभाग का निजी फ़ोल्डर।'],
  ['Dossier', 'Everything that is known about one worker, tool or challan in one window.', 'एक कर्मचारी, औज़ार या चालान की पूरी जानकारी एक ही विंडो में।']
];
export const ABOUT = {
  common: ['For everybody. Read this chapter first.', 'सबके लिए। पहले यह अध्याय पढ़ें।'],
  admin: ['For the owner and the site office. Admin sees all departments, approves payroll and bills, and manages the four seats.', 'मालिक और साइट ऑफ़िस के लिए। Admin सभी विभाग देखता है, वेतन और बिल स्वीकृत करता है और चारों सीटें सँभालता है।'],
  hr: ['For the HR desk: workers, papers, attendance, payroll and contractors.', 'HR डेस्क के लिए: कर्मचारी, कागज़, हाज़िरी, वेतन और ठेकेदार।'],
  gate: ['For the main gate: material, challans, workers, visitors and vehicles. The pictures show a phone.', 'मेन गेट के लिए: सामान, चालान, कर्मचारी, आगंतुक और वाहन। तस्वीरें फ़ोन की हैं।'],
  store: ['For the store: stock, issue and return, certificates, stock count and buying.', 'स्टोर के लिए: स्टॉक, जारी करना और वापसी, प्रमाणपत्र, स्टॉक की गिनती और खरीद।']
};
